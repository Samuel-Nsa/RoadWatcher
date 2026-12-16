import type {
  Incident,
  IncidentFilterState,
  IncidentMetrics,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  NewIncidentInput,
} from '../types/incident';

const SEVERITY_WEIGHT: Record<IncidentSeverity, number> = {
  critical: 3,
  major: 2,
  minor: 1,
};

const STATUS_WEIGHT: Record<IncidentStatus, number> = {
  active: 3,
  responding: 2,
  cleared: 1,
};

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  collision: 'Collision',
  hazard: 'Road Hazard',
  closure: 'Lane Closure',
  vehicle_fire: 'Vehicle Fire',
  medical: 'Medical Emergency',
};

export const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  critical: 'Critical',
  major: 'Major',
  minor: 'Minor',
};

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  active: 'Active',
  responding: 'Responding',
  cleared: 'Cleared',
};

export const DEFAULT_FILTER_STATE: IncidentFilterState = {
  search: '',
  severities: [],
  statuses: [],
  types: [],
  corridor: 'all',
  timeWindowMinutes: null,
  sortBy: 'newest',
};

export function filterIncidents(
  incidents: Incident[],
  filters: IncidentFilterState,
  nowMs: number = Date.now(),
): Incident[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = incidents.filter((incident) => {
    if (filters.severities.length > 0 && !filters.severities.includes(incident.severity)) {
      return false;
    }
    if (filters.statuses.length > 0 && !filters.statuses.includes(incident.status)) {
      return false;
    }
    if (filters.types.length > 0 && !filters.types.includes(incident.type)) {
      return false;
    }
    if (filters.corridor !== 'all' && incident.corridor !== filters.corridor) {
      return false;
    }
    if (filters.timeWindowMinutes !== null) {
      const reportedMs = new Date(incident.reportedAt).getTime();
      const cutoffMs = nowMs - filters.timeWindowMinutes * 60 * 1000;
      if (Number.isFinite(reportedMs) && reportedMs < cutoffMs) {
        return false;
      }
    }
    if (query.length > 0) {
      const haystack = [
        incident.id,
        incident.title,
        incident.corridor,
        incident.locationName,
        incident.description,
        INCIDENT_TYPE_LABELS[incident.type],
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'severity') {
      const sevDiff = SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
      if (sevDiff !== 0) return sevDiff;
      const statusDiff = STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status];
      if (statusDiff !== 0) return statusDiff;
    } else if (filters.sortBy === 'impact') {
      const laneDiff = b.lanesAffected - a.lanesAffected;
      if (laneDiff !== 0) return laneDiff;
      const sevDiff = SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
      if (sevDiff !== 0) return sevDiff;
    }
    return new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime();
  });
}

export function computeIncidentMetrics(incidents: Incident[]): IncidentMetrics {
  let activeCount = 0;
  let respondingCount = 0;
  let clearedCount = 0;
  let criticalCount = 0;
  let majorCount = 0;
  let minorCount = 0;
  let totalLanesBlocked = 0;
  let clearanceSum = 0;
  let clearanceSamples = 0;
  const corridorCounts = new Map<string, number>();

  for (const incident of incidents) {
    if (incident.status === 'active') activeCount += 1;
    else if (incident.status === 'responding') respondingCount += 1;
    else clearedCount += 1;

    if (incident.severity === 'critical') criticalCount += 1;
    else if (incident.severity === 'major') majorCount += 1;
    else minorCount += 1;

    if (incident.status !== 'cleared') {
      totalLanesBlocked += incident.lanesAffected;
    }

    if (
      typeof incident.estimatedClearanceMinutes === 'number' &&
      incident.estimatedClearanceMinutes > 0 &&
      incident.status !== 'cleared'
    ) {
      clearanceSum += incident.estimatedClearanceMinutes;
      clearanceSamples += 1;
    }

    corridorCounts.set(incident.corridor, (corridorCounts.get(incident.corridor) ?? 0) + 1);
  }

  const topCorridors = Array.from(corridorCounts.entries())
    .map(([corridor, count]) => ({ corridor, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    total: incidents.length,
    activeCount,
    respondingCount,
    clearedCount,
    criticalCount,
    majorCount,
    minorCount,
    totalLanesBlocked,
    avgClearanceMinutes:
      clearanceSamples > 0 ? Math.round(clearanceSum / clearanceSamples) : 0,
    topCorridors,
  };
}

export function incidentsToGeoJSON(incidents: Incident[]) {
  return {
    type: 'FeatureCollection' as const,
    features: incidents.map((incident) => ({
      type: 'Feature' as const,
      id: incident.id,
      geometry: {
        type: 'Point' as const,
        coordinates: incident.coordinates,
      },
      properties: {
        id: incident.id,
        title: incident.title,
        type: incident.type,
        severity: incident.severity,
        status: incident.status,
        corridor: incident.corridor,
        locationName: incident.locationName,
        lanesAffected: incident.lanesAffected,
        severityRank: SEVERITY_WEIGHT[incident.severity],
        isCleared: incident.status === 'cleared' ? 1 : 0,
      },
    })),
  };
}

export function upsertIncidentList(list: Incident[], incoming: Incident): Incident[] {
  const existingIndex = list.findIndex((item) => item.id === incoming.id);
  if (existingIndex === -1) {
    return [incoming, ...list];
  }
  const next = [...list];
  next[existingIndex] = incoming;
  return next;
}

export function validateNewIncidentPayload(
  payload: unknown,
):
  | { valid: true; data: NewIncidentInput }
  | { valid: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: { form: 'Request body must be a JSON object.' } };
  }

  const raw = payload as Record<string, unknown>;

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (title.length < 4) {
    errors.title = 'Enter a descriptive title (at least 4 characters).';
  }

  const locationName =
    typeof raw.locationName === 'string' ? raw.locationName.trim() : '';
  if (locationName.length < 3) {
    errors.locationName = 'Enter the intersection, milepost, or landmark.';
  }

  const corridor = typeof raw.corridor === 'string' ? raw.corridor.trim() : '';
  if (corridor.length < 2) {
    errors.corridor = 'Select or enter a highway/street corridor.';
  }

  const validTypes: IncidentType[] = [
    'collision',
    'hazard',
    'closure',
    'vehicle_fire',
    'medical',
  ];
  const type = raw.type as IncidentType;
  if (!validTypes.includes(type)) {
    errors.type = 'Select a valid incident type.';
  }

  const validSeverities: IncidentSeverity[] = ['critical', 'major', 'minor'];
  const severity = raw.severity as IncidentSeverity;
  if (!validSeverities.includes(severity)) {
    errors.severity = 'Select a valid severity level.';
  }

  let coordinates: [number, number] = [0, 0];
  if (
    !Array.isArray(raw.coordinates) ||
    raw.coordinates.length !== 2 ||
    typeof raw.coordinates[0] !== 'number' ||
    typeof raw.coordinates[1] !== 'number' ||
    !Number.isFinite(raw.coordinates[0]) ||
    !Number.isFinite(raw.coordinates[1]) ||
    raw.coordinates[0] < -180 ||
    raw.coordinates[0] > 180 ||
    raw.coordinates[1] < -90 ||
    raw.coordinates[1] > 90
  ) {
    errors.coordinates = 'Provide valid [longitude, latitude] coordinates.';
  } else {
    coordinates = [raw.coordinates[0], raw.coordinates[1]];
  }

  const lanesAffected = Number(raw.lanesAffected);
  if (!Number.isInteger(lanesAffected) || lanesAffected < 0 || lanesAffected > 12) {
    errors.lanesAffected = 'Lanes affected must be an integer between 0 and 12.';
  }

  const totalLanes = raw.totalLanes !== undefined ? Number(raw.totalLanes) : 4;

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      title,
      type,
      severity,
      corridor,
      locationName,
      coordinates,
      lanesAffected,
      totalLanes:
        Number.isInteger(totalLanes) && totalLanes >= lanesAffected
          ? totalLanes
          : Math.max(lanesAffected, 4),
      description:
        typeof raw.description === 'string' ? raw.description.trim() : '',
    },
  };
}

export function formatRelativeTime(isoString: string, nowMs: number = Date.now()): string {
  const targetMs = new Date(isoString).getTime();
  if (!Number.isFinite(targetMs)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function formatClockTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function exportIncidentsToCSV(incidents: Incident[]): string {
  const escape = (val: string | number | null) => {
    const str = val === null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headers = [
    'ID',
    'Title',
    'Type',
    'Severity',
    'Status',
    'Corridor',
    'Location',
    'Lanes Affected',
    'Longitude',
    'Latitude',
    'Reported At',
    'Responder Unit',
  ];
  const rows = incidents.map((inc) =>
    [
      inc.id,
      inc.title,
      INCIDENT_TYPE_LABELS[inc.type],
      SEVERITY_LABELS[inc.severity],
      STATUS_LABELS[inc.status],
      inc.corridor,
      inc.locationName,
      inc.lanesAffected,
      inc.coordinates[0].toFixed(5),
      inc.coordinates[1].toFixed(5),
      inc.reportedAt,
      inc.responderUnit ?? '',
    ]
      .map(escape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}
