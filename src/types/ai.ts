import type { IncidentSeverity, IncidentType } from './incident';

export type DispatchPriority =
  | 'immediate_ems'
  | 'highway_patrol'
  | 'caltrans_maintenance'
  | 'monitor_only';

export type TriageInputMode = 'text' | 'image' | 'audio' | 'multimodal';

export interface TriageEvaluationResult {
  summary: string;
  inputMode: TriageInputMode;
  isTrafficHazard: boolean;
  hazardProbability: number;
  hazardConfidence: number;
  incidentCategory: IncidentType;
  categoryConfidence: number;
  categoryProbabilities: Record<string, number>;
  dispatchPriority: DispatchPriority;
  dispatchConfidence: number;
  dispatchProbabilities: Record<string, number>;
  severity: IncidentSeverity;
  severityScore: number; // 0..3 normalized rubric scale
  severityRawScore: number; // 0..2 rubric expected index
  severityConfidence: number;
  severityProbabilities: Record<string, number>;
  evaluatedAt: string;
}

export interface SavedTriageRecord {
  id: string;
  ownerId: string;
  summary: string;
  inputMode: TriageInputMode;
  isTrafficHazard: boolean;
  hazardProbability: number;
  incidentCategory: IncidentType;
  categoryConfidence: number;
  dispatchPriority: DispatchPriority;
  severity: IncidentSeverity;
  severityScore: number;
  createdAt: string;
}

export interface ResearchProgressStep {
  id: string;
  kind: 'thought' | 'search' | 'url' | 'code' | 'output';
  label: string;
  detail: string;
}

export interface ResearchStatusResponse {
  interactionId: string;
  status: string;
  steps: ResearchProgressStep[];
  reportMarkdown: string;
  error?: string;
}

export interface SavedResearchRecord {
  id: string;
  ownerId: string;
  interactionId: string;
  prompt: string;
  corridor: string;
  reportMarkdown: string;
  stepCount: number;
  createdAt: string;
}

export type VehicleAccessProfile =
  | 'passenger'
  | 'emergency'
  | 'freight'
  | 'paratransit';

export type AccessibilityRating =
  | 'accessible'
  | 'caution'
  | 'restricted'
  | 'severed';

export interface CorridorAccessAssessment {
  corridor: string;
  status: 'open' | 'delayed' | 'congested' | 'blocked';
  note: string;
}

export interface RoadAccessibilityAnalysis {
  prompt: string;
  vehicleProfile: VehicleAccessProfile;
  overallRating: AccessibilityRating;
  accessibilityScore: number; // 0..100
  headline: string;
  analysis: string;
  recommendedDetour: string;
  corridorAssessments: CorridorAccessAssessment[];
  precautions: string[];
  applyOriginId?: string;
  applyDestinationId?: string;
  analyzedAt: string;
}

