import type { RegionId } from '../data/regions';

export type IncidentSeverity = 'critical' | 'major' | 'minor';

export type IncidentStatus = 'active' | 'responding' | 'cleared';

export type IncidentType =
  | 'collision'
  | 'hazard'
  | 'closure'
  | 'vehicle_fire'
  | 'medical';

export interface IncidentTimelineEntry {
  timestamp: string;
  message: string;
  actor: string;
}

export interface Incident {
  id: string;
  title: string;
  type: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  corridor: string;
  locationName: string;
  coordinates: [number, number]; // [lng, lat]
  lanesAffected: number;
  totalLanes: number;
  reportedAt: string;
  updatedAt: string;
  estimatedClearanceMinutes: number | null;
  responderUnit: string | null;
  description: string;
  verifiedReports: number;
  timeline: IncidentTimelineEntry[];
}

export type IncidentSortBy = 'newest' | 'severity' | 'impact';

export interface IncidentFilterState {
  search: string;
  severities: IncidentSeverity[];
  statuses: IncidentStatus[];
  types: IncidentType[];
  corridor: string;
  timeWindowMinutes: number | null;
  sortBy: IncidentSortBy;
}

export interface NewIncidentInput {
  title: string;
  type: IncidentType;
  severity: IncidentSeverity;
  corridor: string;
  locationName: string;
  coordinates: [number, number];
  lanesAffected: number;
  totalLanes?: number;
  description?: string;
}

export interface IncidentMetrics {
  total: number;
  activeCount: number;
  respondingCount: number;
  clearedCount: number;
  criticalCount: number;
  majorCount: number;
  minorCount: number;
  totalLanesBlocked: number;
  avgClearanceMinutes: number;
  topCorridors: { corridor: string; count: number }[];
}

export type WSServerMessage =
  | {
      type: 'sync:init';
      regionId?: RegionId;
      incidents: Incident[];
      liveStreamEnabled: boolean;
      connectedClients: number;
    }
  | {
      type: 'incident:created';
      incident: Incident;
      connectedClients: number;
    }
  | {
      type: 'incident:updated';
      incident: Incident;
      connectedClients: number;
    }
  | {
      type: 'incident:deleted';
      id: string;
      connectedClients: number;
    }
  | {
      type: 'stream:status';
      liveStreamEnabled: boolean;
      connectedClients: number;
    }
  | {
      type: 'presence:count';
      connectedClients: number;
    };
