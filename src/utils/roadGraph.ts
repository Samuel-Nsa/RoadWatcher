import {
  DEFAULT_REGION_ID,
  getRegionConfig,
  GLOBAL_REGIONS,
  type RegionEdgeSpec,
  type RegionId,
  type RegionNode,
  type RegionRoutePreset,
} from '../data/regions';
import type { Incident } from '../types/incident';

export type RoadNode = RegionNode;

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  corridor: string;
  label: string;
  distanceKm: number;
  baseMinutes: number;
  waypoints: [number, number][]; // Intermediate polyline coordinates from -> to
}

export type EdgeCondition = 'clear' | 'delayed' | 'congested' | 'blocked';

export interface EvaluatedGraphEdge extends RoadEdge {
  condition: EdgeCondition;
  effectiveMinutes: number;
  passable: boolean;
  affectingIncidents: Incident[];
}

export interface RouteStepSummary {
  edgeId: string;
  fromName: string;
  toName: string;
  corridor: string;
  minutes: number;
  distanceKm: number;
  condition: EdgeCondition;
}

export interface EvasionRouteResult {
  regionId: RegionId;
  origin: RoadNode;
  destination: RoadNode;
  accessible: boolean;
  usedFallbackOverBlocked: boolean;
  detourActive: boolean;
  routeCoordinates: [number, number][];
  baselineCoordinates: [number, number][];
  routeNodeIds: string[];
  routeEdgeIds: string[];
  steps: RouteStepSummary[];
  totalMinutes: number;
  totalDistanceKm: number;
  baselineMinutes: number;
  baselineDistanceKm: number;
  evadedIncidents: Incident[];
  encounteredIncidentsOnRoute: Incident[];
  impactedEdges: EvaluatedGraphEdge[];
  summary: string;
}

export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function polylineDistanceKm(points: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    sum += haversineKm(points[i], points[i + 1]);
  }
  return Number(sum.toFixed(2));
}

function pointToSegmentDistanceKm(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const midLatRad = (((a[1] + b[1]) / 2) * Math.PI) / 180;
  const scaleLng = Math.cos(midLatRad);
  const ax = a[0] * scaleLng;
  const ay = a[1];
  const bx = b[0] * scaleLng;
  const by = b[1];
  const px = p[0] * scaleLng;
  const py = p[1];

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projLng = (ax + t * dx) / (scaleLng || 1);
  const projLat = ay + t * dy;
  return haversineKm(p, [projLng, projLat]);
}

function pointToPolylineDistanceKm(
  p: [number, number],
  polyline: [number, number][],
): number {
  let minDist = Infinity;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const d = pointToSegmentDistanceKm(p, polyline[i], polyline[i + 1]);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

interface BuiltRegionGraph {
  regionId: RegionId;
  nodes: RoadNode[];
  nodeMap: Map<string, RoadNode>;
  edges: RoadEdge[];
}

function buildDirectedEdges(
  segments: RegionEdgeSpec[],
  nodeMap: Map<string, RoadNode>,
): RoadEdge[] {
  return segments.flatMap((seg) => {
    const nodeA = nodeMap.get(seg.a);
    const nodeB = nodeMap.get(seg.b);
    if (!nodeA || !nodeB) return [];

    const forwardPts: [number, number][] = [
      nodeA.coordinates,
      ...(seg.midpoints ?? []),
      nodeB.coordinates,
    ];
    const reversePts: [number, number][] = [...forwardPts].reverse();
    const distanceKm = polylineDistanceKm(forwardPts);

    return [
      {
        id: `${seg.id}:FWD`,
        from: seg.a,
        to: seg.b,
        corridor: seg.corridor,
        label: seg.label,
        distanceKm,
        baseMinutes: seg.baseMinutes,
        waypoints: forwardPts,
      },
      {
        id: `${seg.id}:REV`,
        from: seg.b,
        to: seg.a,
        corridor: seg.corridor,
        label: seg.label,
        distanceKm,
        baseMinutes: seg.baseMinutes,
        waypoints: reversePts,
      },
    ];
  });
}

const REGION_GRAPHS = new Map<RegionId, BuiltRegionGraph>(
  GLOBAL_REGIONS.map((region) => {
    const nodeMap = new Map<string, RoadNode>(region.nodes.map((n) => [n.id, n]));
    const edges = buildDirectedEdges(region.edges, nodeMap);
    return [
      region.id,
      {
        regionId: region.id,
        nodes: region.nodes,
        nodeMap,
        edges,
      },
    ];
  }),
);

function getGraphForRegion(regionId?: RegionId | null): BuiltRegionGraph {
  const cfg = getRegionConfig(regionId ?? DEFAULT_REGION_ID);
  return REGION_GRAPHS.get(cfg.id)!;
}

export function getRegionNodes(regionId?: RegionId | null): RoadNode[] {
  return getGraphForRegion(regionId).nodes;
}

export function getRegionRoutePresets(regionId?: RegionId | null): RegionRoutePreset[] {
  return getRegionConfig(regionId ?? DEFAULT_REGION_ID).routePresets;
}

// Preserved Bay Area named exports for backward compatibility
export const BAY_AREA_ROAD_NODES: RoadNode[] = getGraphForRegion('bay-area').nodes;
export const BAY_AREA_ROAD_EDGES: RoadEdge[] = getGraphForRegion('bay-area').edges;
export const ROUTE_PRESETS: RegionRoutePreset[] = getRegionConfig('bay-area').routePresets;

/**
 * Evaluates every edge in the directed road graph against live incidents.
 * Active/responding incidents near an edge increase traversal weight or mark the edge blocked.
 */
export function evaluateRoadGraphEdges(
  incidents: Incident[],
  regionId: RegionId = 'bay-area',
): EvaluatedGraphEdge[] {
  const graph = getGraphForRegion(regionId);
  const activeIncidents = incidents.filter((inc) => inc.status !== 'cleared');

  // Map each active incident to all segments within 0.6 km (interchange impact) or closest within 2.5 km
  const edgeIncidentMap = new Map<string, Incident[]>();
  for (const inc of activeIncidents) {
    const closeKeys: string[] = [];
    let bestEdgeKey: string | null = null;
    let bestDist = Infinity;

    for (const edge of graph.edges) {
      if (!edge.id.endsWith(':FWD')) continue;
      const dist = pointToPolylineDistanceKm(inc.coordinates, edge.waypoints);
      const baseKey = edge.id.replace(/:FWD$/, '');
      if (dist <= 0.6) {
        closeKeys.push(baseKey);
      }
      if (dist < bestDist) {
        bestDist = dist;
        bestEdgeKey = baseKey;
      }
    }

    const matchedKeys =
      closeKeys.length > 0 ? closeKeys : bestEdgeKey && bestDist <= 2.5 ? [bestEdgeKey] : [];

    for (const key of matchedKeys) {
      const existingList = edgeIncidentMap.get(key) ?? [];
      existingList.push(inc);
      edgeIncidentMap.set(key, existingList);
    }
  }

  return graph.edges.map((edge) => {
    const baseKey = edge.id.replace(/:(FWD|REV)$/, '');
    const affectingIncidents = edgeIncidentMap.get(baseKey) ?? [];

    if (affectingIncidents.length === 0) {
      return {
        ...edge,
        condition: 'clear' as EdgeCondition,
        effectiveMinutes: edge.baseMinutes,
        passable: true,
        affectingIncidents: [],
      };
    }

    let condition: EdgeCondition = 'delayed';
    let multiplier = 1;
    let extraDelayMinutes = 0;

    for (const inc of affectingIncidents) {
      const fullBlockage = inc.lanesAffected >= inc.totalLanes;
      if (inc.severity === 'critical' || fullBlockage) {
        condition = 'blocked';
        extraDelayMinutes += 35 + inc.lanesAffected * 5;
        multiplier = Math.max(multiplier, 2.5);
      } else if (inc.severity === 'major') {
        if (condition !== 'blocked') condition = 'congested';
        extraDelayMinutes += 3 + inc.lanesAffected;
        multiplier = Math.max(multiplier, 1.3);
      } else {
        if (condition !== 'blocked' && condition !== 'congested' && inc.type === 'closure') {
          condition = 'delayed';
        }
        extraDelayMinutes += 1 + inc.lanesAffected;
        multiplier = Math.max(multiplier, 1.12);
      }
    }

    const cappedExtra =
      condition === 'blocked' ? extraDelayMinutes : Math.min(extraDelayMinutes, 12);
    const effectiveMinutes = Math.round(edge.baseMinutes * multiplier + cappedExtra);
    return {
      ...edge,
      condition,
      effectiveMinutes,
      passable: condition !== 'blocked',
      affectingIncidents,
    };
  });
}

interface DijkstraState {
  found: boolean;
  nodeIds: string[];
  edges: EvaluatedGraphEdge[];
  totalMinutes: number;
  totalDistanceKm: number;
}

function runDijkstra(
  originId: string,
  destinationId: string,
  nodes: RoadNode[],
  edges: EvaluatedGraphEdge[],
  options: { avoidBlocked: boolean; useBaseWeights: boolean },
): DijkstraState {
  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, EvaluatedGraphEdge>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(originId, 0);

  const adjacency = new Map<string, EvaluatedGraphEdge[]>();
  for (const edge of edges) {
    if (options.avoidBlocked && !edge.passable) continue;
    const list = adjacency.get(edge.from) ?? [];
    list.push(edge);
    adjacency.set(edge.from, list);
  }

  while (visited.size < nodes.length) {
    let currentId: string | null = null;
    let smallest = Infinity;
    for (const [nodeId, d] of dist.entries()) {
      if (!visited.has(nodeId) && d < smallest) {
        smallest = d;
        currentId = nodeId;
      }
    }

    if (currentId === null || smallest === Infinity) break;
    if (currentId === destinationId) break;
    visited.add(currentId);

    const neighbors = adjacency.get(currentId) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const weight = options.useBaseWeights ? edge.baseMinutes : edge.effectiveMinutes;
      const candidate = smallest + weight;
      if (candidate < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, candidate);
        prevNode.set(edge.to, currentId);
        prevEdge.set(edge.to, edge);
      }
    }
  }

  const finalCost = dist.get(destinationId) ?? Infinity;
  if (!Number.isFinite(finalCost)) {
    return {
      found: false,
      nodeIds: [],
      edges: [],
      totalMinutes: Infinity,
      totalDistanceKm: 0,
    };
  }

  const nodeIds: string[] = [];
  const pathEdges: EvaluatedGraphEdge[] = [];
  let cursor: string | undefined = destinationId;
  while (cursor) {
    nodeIds.unshift(cursor);
    const edgeUsed = prevEdge.get(cursor);
    if (edgeUsed) pathEdges.unshift(edgeUsed);
    cursor = prevNode.get(cursor);
  }

  const totalDistanceKm = Number(
    pathEdges.reduce((acc, e) => acc + e.distanceKm, 0).toFixed(1),
  );

  return {
    found: true,
    nodeIds,
    edges: pathEdges,
    totalMinutes: Math.round(finalCost),
    totalDistanceKm,
  };
}

function stitchPolyline(edges: EvaluatedGraphEdge[]): [number, number][] {
  const coords: [number, number][] = [];
  for (const edge of edges) {
    for (let i = 0; i < edge.waypoints.length; i += 1) {
      const pt = edge.waypoints[i];
      const last = coords[coords.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
        coords.push(pt);
      }
    }
  }
  return coords;
}

export function computeEvasionRoute(
  originId: string,
  destinationId: string,
  incidents: Incident[],
  options: { avoidBlocked?: boolean; regionId?: RegionId } = {},
): EvasionRouteResult | null {
  const regionId = options.regionId ?? 'bay-area';
  const graph = getGraphForRegion(regionId);
  const origin = graph.nodeMap.get(originId);
  const destination = graph.nodeMap.get(destinationId);
  if (!origin || !destination || originId === destinationId) return null;

  const avoidBlocked = options.avoidBlocked ?? true;
  const evaluatedEdges = evaluateRoadGraphEdges(incidents, regionId);

  // 1. Baseline free-flow path ignoring incidents
  const baseline = runDijkstra(originId, destinationId, graph.nodes, evaluatedEdges, {
    avoidBlocked: false,
    useBaseWeights: true,
  });

  // 2. Strict incident-evading path avoiding all blocked edges
  let evasion = runDijkstra(originId, destinationId, graph.nodes, evaluatedEdges, {
    avoidBlocked,
    useBaseWeights: false,
  });

  let usedFallbackOverBlocked = false;
  if (!evasion.found && avoidBlocked) {
    evasion = runDijkstra(originId, destinationId, graph.nodes, evaluatedEdges, {
      avoidBlocked: false,
      useBaseWeights: false,
    });
    usedFallbackOverBlocked = evasion.found;
  }

  const baselineIncidents = new Map<string, Incident>();
  for (const edge of baseline.edges) {
    for (const inc of edge.affectingIncidents) {
      baselineIncidents.set(inc.id, inc);
    }
  }

  const routeIncidents = new Map<string, Incident>();
  for (const edge of evasion.edges) {
    for (const inc of edge.affectingIncidents) {
      routeIncidents.set(inc.id, inc);
    }
  }

  const evadedIncidents = Array.from(baselineIncidents.values()).filter(
    (inc) => !routeIncidents.has(inc.id),
  );

  const baselineEdgeIds = baseline.edges.map((e) => e.id);
  const routeEdgeIds = evasion.edges.map((e) => e.id);
  const detourActive =
    evasion.found &&
    (baselineEdgeIds.join('|') !== routeEdgeIds.join('|') || evadedIncidents.length > 0);

  const steps: RouteStepSummary[] = evasion.edges.map((e) => ({
    edgeId: e.id,
    fromName: graph.nodeMap.get(e.from)?.shortLabel ?? e.from,
    toName: graph.nodeMap.get(e.to)?.shortLabel ?? e.to,
    corridor: e.corridor,
    minutes: e.effectiveMinutes,
    distanceKm: e.distanceKm,
    condition: e.condition,
  }));

  let summary = '';
  if (!evasion.found) {
    summary = `No accessible path found between ${origin.shortLabel} and ${destination.shortLabel}.`;
  } else if (usedFallbackOverBlocked) {
    summary = `All bypass corridors severed; minimum-penalty route crosses ${routeIncidents.size} impacted segment(s).`;
  } else if (evadedIncidents.length > 0) {
    summary = `Bypassed ${evadedIncidents.length} active incident${evadedIncidents.length > 1 ? 's' : ''} (${evadedIncidents.map((i) => i.corridor).join(', ')}) in ${evasion.totalMinutes} min.`;
  } else if (detourActive) {
    summary = `Rerouted around congestion along ${evasion.edges.map((e) => e.corridor).slice(0, 2).join(' -> ')} (${evasion.totalMinutes} min).`;
  } else {
    summary = `Direct route clear: ${evasion.totalMinutes} min (${evasion.totalDistanceKm} km).`;
  }

  return {
    regionId: graph.regionId,
    origin,
    destination,
    accessible: evasion.found && !usedFallbackOverBlocked,
    usedFallbackOverBlocked,
    detourActive,
    routeCoordinates: stitchPolyline(evasion.edges),
    baselineCoordinates: stitchPolyline(baseline.edges),
    routeNodeIds: evasion.nodeIds,
    routeEdgeIds,
    steps,
    totalMinutes: evasion.totalMinutes,
    totalDistanceKm: evasion.totalDistanceKm,
    baselineMinutes: baseline.totalMinutes,
    baselineDistanceKm: baseline.totalDistanceKm,
    evadedIncidents,
    encounteredIncidentsOnRoute: Array.from(routeIncidents.values()),
    impactedEdges: evaluatedEdges.filter(
      (e) => e.id.endsWith(':FWD') && e.condition !== 'clear',
    ),
    summary,
  };
}

export function roadGraphToGeoJSON(
  evaluatedEdges: EvaluatedGraphEdge[],
  route: EvasionRouteResult | null,
) {
  const uniqueForward = evaluatedEdges.filter((e) => e.id.endsWith(':FWD'));

  const networkFeatures = uniqueForward.map((edge) => ({
    type: 'Feature' as const,
    geometry: {
      type: 'LineString' as const,
      coordinates: edge.waypoints,
    },
    properties: {
      id: edge.id,
      corridor: edge.corridor,
      condition: edge.condition,
      effectiveMinutes: edge.effectiveMinutes,
    },
  }));

  const routeFeatures = [];
  if (route && route.baselineCoordinates.length >= 2 && route.detourActive) {
    routeFeatures.push({
      type: 'Feature' as const,
      geometry: {
        type: 'LineString' as const,
        coordinates: route.baselineCoordinates,
      },
      properties: {
        kind: 'baseline',
      },
    });
  }
  if (route && route.routeCoordinates.length >= 2) {
    routeFeatures.push({
      type: 'Feature' as const,
      geometry: {
        type: 'LineString' as const,
        coordinates: route.routeCoordinates,
      },
      properties: {
        kind: route.accessible ? 'optimal' : 'penalized',
      },
    });
  }

  const endpointFeatures = [];
  if (route) {
    endpointFeatures.push(
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: route.origin.coordinates,
        },
        properties: { role: 'origin', label: route.origin.shortLabel },
      },
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: route.destination.coordinates,
        },
        properties: { role: 'destination', label: route.destination.shortLabel },
      },
    );
  }

  return {
    network: {
      type: 'FeatureCollection' as const,
      features: networkFeatures,
    },
    routes: {
      type: 'FeatureCollection' as const,
      features: routeFeatures,
    },
    endpoints: {
      type: 'FeatureCollection' as const,
      features: endpointFeatures,
    },
  };
}
