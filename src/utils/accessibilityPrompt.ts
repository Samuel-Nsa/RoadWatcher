import {
  DEFAULT_REGION_ID,
  getRegionConfig,
  isValidRegionId,
  type RegionAccessPromptPreset,
  type RegionId,
} from '../data/regions';
import type {
  AccessibilityRating,
  CorridorAccessAssessment,
  RoadAccessibilityAnalysis,
  VehicleAccessProfile,
} from '../types/ai';
import type { Incident } from '../types/incident';
import {
  getRegionNodes,
  type EvaluatedGraphEdge,
  type EvasionRouteResult,
} from './roadGraph';

export const VEHICLE_PROFILE_LABELS: Record<VehicleAccessProfile, string> = {
  passenger: 'Passenger Vehicle',
  emergency: 'Emergency / Fire & EMS',
  freight: 'Commercial Freight / Truck',
  paratransit: 'Paratransit / ADA Shuttle',
};

export function getAccessibilityPresets(
  regionId?: RegionId | null,
): RegionAccessPromptPreset[] {
  return getRegionConfig(regionId ?? DEFAULT_REGION_ID).accessibilityPresets;
}

export const ACCESSIBILITY_PROMPT_PRESETS = getAccessibilityPresets(DEFAULT_REGION_ID);

const VALID_PROFILES = new Set<VehicleAccessProfile>([
  'passenger',
  'emergency',
  'freight',
  'paratransit',
]);

export interface ValidatedAccessibilityRequest {
  prompt: string;
  vehicleProfile: VehicleAccessProfile;
  regionId: RegionId;
  originId?: string;
  destinationId?: string;
  history: { role: 'user' | 'assistant'; text: string }[];
}

export function validateAccessibilityPromptPayload(
  rawBody: unknown,
  fallbackRegionId: RegionId = DEFAULT_REGION_ID,
): { valid: true; data: ValidatedAccessibilityRequest } | { valid: false; error: string } {
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
  if (prompt.length < 3) {
    return {
      valid: false,
      error: 'Enter a road accessibility question (at least 3 characters).',
    };
  }

  const regionId: RegionId = isValidRegionId(body.regionId)
    ? body.regionId
    : fallbackRegionId;

  const rawProfile = typeof body.vehicleProfile === 'string' ? body.vehicleProfile.trim() : '';
  const vehicleProfile: VehicleAccessProfile = VALID_PROFILES.has(
    rawProfile as VehicleAccessProfile,
  )
    ? (rawProfile as VehicleAccessProfile)
    : 'passenger';

  const nodeIds = new Set(getRegionNodes(regionId).map((n) => n.id));
  const originId =
    typeof body.originId === 'string' && nodeIds.has(body.originId.trim())
      ? body.originId.trim()
      : undefined;
  const destinationId =
    typeof body.destinationId === 'string' && nodeIds.has(body.destinationId.trim())
      ? body.destinationId.trim()
      : undefined;

  const history: { role: 'user' | 'assistant'; text: string }[] = [];
  if (Array.isArray(body.history)) {
    for (const entry of body.history.slice(-6)) {
      if (
        entry &&
        typeof entry === 'object' &&
        'role' in entry &&
        'text' in entry &&
        (entry.role === 'user' || entry.role === 'assistant') &&
        typeof entry.text === 'string' &&
        entry.text.trim().length > 0
      ) {
        history.push({
          role: entry.role,
          text: entry.text.trim().slice(0, 800),
        });
      }
    }
  }

  return {
    valid: true,
    data: {
      prompt,
      vehicleProfile,
      regionId,
      originId,
      destinationId,
      history,
    },
  };
}

export function buildRoadNetworkSnapshot(
  incidents: Incident[],
  evaluatedEdges: EvaluatedGraphEdge[],
  activeRoute: EvasionRouteResult | null,
  regionId: RegionId = DEFAULT_REGION_ID,
) {
  const region = getRegionConfig(regionId);
  const activeIncidents = incidents
    .filter((i) => i.status !== 'cleared')
    .slice(0, 15)
    .map((i) => ({
      id: i.id,
      corridor: i.corridor,
      locationName: i.locationName,
      type: i.type,
      severity: i.severity,
      status: i.status,
      lanesBlocked: `${i.lanesAffected}/${i.totalLanes}`,
      title: i.title,
      estimatedClearanceMinutes: i.estimatedClearanceMinutes,
    }));

  const uniqueForward = evaluatedEdges
    .filter((e) => e.id.endsWith(':FWD'))
    .map((e) => ({
      from: e.from,
      to: e.to,
      corridor: e.corridor,
      condition: e.condition,
      passable: e.passable,
      baseMinutes: e.baseMinutes,
      effectiveMinutes: e.effectiveMinutes,
      incidentIds: e.affectingIncidents.map((inc) => inc.id),
    }));

  return {
    region: {
      id: region.id,
      name: region.name,
      country: region.country,
    },
    nodes: region.nodes.map((n) => ({
      id: n.id,
      label: n.shortLabel,
      corridorTag: n.corridorTag,
    })),
    corridorSegments: uniqueForward,
    activeIncidents,
    selectedGraphRoute: activeRoute
      ? {
          originId: activeRoute.origin.id,
          originLabel: activeRoute.origin.shortLabel,
          destinationId: activeRoute.destination.id,
          destinationLabel: activeRoute.destination.shortLabel,
          accessible: activeRoute.accessible,
          detourActive: activeRoute.detourActive,
          totalMinutes: activeRoute.totalMinutes,
          totalDistanceKm: activeRoute.totalDistanceKm,
          evadedIncidentIds: activeRoute.evadedIncidents.map((i) => i.id),
          steps: activeRoute.steps.map(
            (s) => `${s.fromName} -> ${s.toName} (${s.corridor}, ${s.condition}, ${s.minutes}m)`,
          ),
        }
      : null,
  };
}

const VALID_RATINGS = new Set<AccessibilityRating>([
  'accessible',
  'caution',
  'restricted',
  'severed',
]);

const VALID_CORRIDOR_STATUSES = new Set<CorridorAccessAssessment['status']>([
  'open',
  'delayed',
  'congested',
  'blocked',
]);

export function normalizeAccessibilityAnalysis(
  rawJson: unknown,
  meta: {
    prompt: string;
    vehicleProfile: VehicleAccessProfile;
    regionId?: RegionId;
    analyzedAt?: string;
  },
): RoadAccessibilityAnalysis {
  const data = (rawJson ?? {}) as Record<string, unknown>;
  const regionNodes = getRegionNodes(meta.regionId ?? DEFAULT_REGION_ID);
  const nodeIds = new Set(regionNodes.map((n) => n.id));

  const rawRating = typeof data.overallRating === 'string' ? data.overallRating.toLowerCase() : '';
  const overallRating: AccessibilityRating = VALID_RATINGS.has(rawRating as AccessibilityRating)
    ? (rawRating as AccessibilityRating)
    : 'caution';

  const rawScore = Number(data.accessibilityScore);
  const accessibilityScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 50;

  const headline =
    typeof data.headline === 'string' && data.headline.trim()
      ? data.headline.trim().slice(0, 180)
      : 'Road accessibility assessment';

  const analysis =
    typeof data.analysis === 'string' && data.analysis.trim()
      ? data.analysis.trim().slice(0, 2400)
      : 'No detailed corridor summary returned.';

  const recommendedDetour =
    typeof data.recommendedDetour === 'string' && data.recommendedDetour.trim()
      ? data.recommendedDetour.trim().slice(0, 500)
      : 'Use the Graph Evasion router to inspect active detours.';

  const corridorAssessments: CorridorAccessAssessment[] = Array.isArray(data.corridorAssessments)
    ? data.corridorAssessments
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 8)
        .map((item) => {
          const st = typeof item.status === 'string' ? item.status.toLowerCase() : 'delayed';
          return {
            corridor:
              typeof item.corridor === 'string' && item.corridor.trim()
                ? item.corridor.trim().slice(0, 80)
                : 'Regional Corridor',
            status: VALID_CORRIDOR_STATUSES.has(st as CorridorAccessAssessment['status'])
              ? (st as CorridorAccessAssessment['status'])
              : 'delayed',
            note: typeof item.note === 'string' ? item.note.trim().slice(0, 220) : '',
          };
        })
    : [];

  const precautions: string[] = Array.isArray(data.precautions)
    ? data.precautions
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .slice(0, 6)
        .map((p) => p.trim().slice(0, 220))
    : [];

  const candidateOrigin =
    typeof data.applyOriginId === 'string' ? data.applyOriginId.trim() : '';
  const candidateDest =
    typeof data.applyDestinationId === 'string' ? data.applyDestinationId.trim() : '';
  const validPair =
    nodeIds.has(candidateOrigin) &&
    nodeIds.has(candidateDest) &&
    candidateOrigin !== candidateDest;

  return {
    prompt: meta.prompt,
    vehicleProfile: meta.vehicleProfile,
    overallRating,
    accessibilityScore,
    headline,
    analysis,
    recommendedDetour,
    corridorAssessments,
    precautions,
    applyOriginId: validPair ? candidateOrigin : undefined,
    applyDestinationId: validPair ? candidateDest : undefined,
    analyzedAt: meta.analyzedAt ?? new Date().toISOString(),
  };
}
