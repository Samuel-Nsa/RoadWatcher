import type { RegionId } from '../data/regions';
import type { Incident, IncidentType } from '../types/incident';
import { INCIDENT_TYPE_LABELS, SEVERITY_LABELS } from './incidents';

export type EmergencyServiceCategory = 'police' | 'fire' | 'ems' | 'highway';

export interface EmergencyAgency {
  id: string;
  category: EmergencyServiceCategory;
  shortLabel: string;
  agencyName: string;
  phoneDisplay: string;
  telHref: string;
  unitPrefix: string;
}

export interface RegionalEmergencyDirectory {
  regionId: RegionId;
  networkLabel: string;
  primaryNumber: string;
  primaryTelHref: string;
  primaryAgencyLabel: string;
  agencies: EmergencyAgency[];
}

const REGION_DIRECTORIES: Record<RegionId, RegionalEmergencyDirectory> = {
  london: {
    regionId: 'london',
    networkLabel: 'UK 999 · TfL CAD',
    primaryNumber: '999',
    primaryTelHref: 'tel:999',
    primaryAgencyLabel: 'UK Emergency (999)',
    agencies: [
      {
        id: 'uk-police',
        category: 'police',
        shortLabel: 'Police',
        agencyName: 'Met Police Roads',
        phoneDisplay: '999',
        telHref: 'tel:999',
        unitPrefix: 'MPS Roads Unit',
      },
      {
        id: 'uk-fire',
        category: 'fire',
        shortLabel: 'Fire & Rescue',
        agencyName: 'London Fire Brigade',
        phoneDisplay: '999',
        telHref: 'tel:999',
        unitPrefix: 'LFB Fire Appliance',
      },
      {
        id: 'uk-ems',
        category: 'ems',
        shortLabel: 'Ambulance',
        agencyName: 'London Ambulance Service',
        phoneDisplay: '999',
        telHref: 'tel:999',
        unitPrefix: 'LAS Paramedic Unit',
      },
      {
        id: 'uk-highway',
        category: 'highway',
        shortLabel: 'Road Control',
        agencyName: 'TfL & National Highways',
        phoneDisplay: '0300 123 5000',
        telHref: 'tel:+443001235000',
        unitPrefix: 'TfL Traffic Officer',
      },
    ],
  },
  tokyo: {
    regionId: 'tokyo',
    networkLabel: 'JP 110 · 119 · #9910',
    primaryNumber: '110',
    primaryTelHref: 'tel:110',
    primaryAgencyLabel: 'Tokyo Police (110)',
    agencies: [
      {
        id: 'jp-police',
        category: 'police',
        shortLabel: 'Police',
        agencyName: 'TMPD Traffic Control',
        phoneDisplay: '110',
        telHref: 'tel:110',
        unitPrefix: 'TMPD Traffic Unit',
      },
      {
        id: 'jp-fire',
        category: 'fire',
        shortLabel: 'Fire & Rescue',
        agencyName: 'Tokyo Fire Dept.',
        phoneDisplay: '119',
        telHref: 'tel:119',
        unitPrefix: 'TFD Rescue Engine',
      },
      {
        id: 'jp-ems',
        category: 'ems',
        shortLabel: 'Ambulance',
        agencyName: 'TFD Emergency EMS',
        phoneDisplay: '119',
        telHref: 'tel:119',
        unitPrefix: 'TFD EMS Ambulance',
      },
      {
        id: 'jp-highway',
        category: 'highway',
        shortLabel: 'Road Control',
        agencyName: 'MLIT / Shuto Road Emergency',
        phoneDisplay: '#9910',
        telHref: 'tel:%239910',
        unitPrefix: 'Shuto Expressway Patrol',
      },
    ],
  },
  paris: {
    regionId: 'paris',
    networkLabel: 'FR 112 · SAMU 15',
    primaryNumber: '112',
    primaryTelHref: 'tel:112',
    primaryAgencyLabel: 'EU Emergency (112)',
    agencies: [
      {
        id: 'fr-police',
        category: 'police',
        shortLabel: 'Police',
        agencyName: 'Police Secours',
        phoneDisplay: '17',
        telHref: 'tel:17',
        unitPrefix: 'Préfecture Traffic Unit',
      },
      {
        id: 'fr-fire',
        category: 'fire',
        shortLabel: 'Fire & Rescue',
        agencyName: 'Sapeurs-Pompiers',
        phoneDisplay: '18',
        telHref: 'tel:18',
        unitPrefix: 'BSPP Rescue Unit',
      },
      {
        id: 'fr-ems',
        category: 'ems',
        shortLabel: 'SAMU / EMS',
        agencyName: 'SAMU Paris',
        phoneDisplay: '15',
        telHref: 'tel:15',
        unitPrefix: 'SAMU Mobile ICU',
      },
      {
        id: 'fr-highway',
        category: 'highway',
        shortLabel: 'Road Control',
        agencyName: 'DIRIF Trafic Control',
        phoneDisplay: '112',
        telHref: 'tel:112',
        unitPrefix: 'DIRIF Intervention Patrol',
      },
    ],
  },
  lagos: {
    regionId: 'lagos',
    networkLabel: 'NG 112 · LASEMA 767',
    primaryNumber: '112',
    primaryTelHref: 'tel:112',
    primaryAgencyLabel: 'Nigeria Emergency (112)',
    agencies: [
      {
        id: 'ng-police',
        category: 'police',
        shortLabel: 'Police',
        agencyName: 'NPF Lagos Command',
        phoneDisplay: '112',
        telHref: 'tel:112',
        unitPrefix: 'Lagos Traffic Police',
      },
      {
        id: 'ng-fire',
        category: 'fire',
        shortLabel: 'Rescue / Fire',
        agencyName: 'LASEMA Emergency',
        phoneDisplay: '767',
        telHref: 'tel:767',
        unitPrefix: 'LASEMA Tiger Squad',
      },
      {
        id: 'ng-ems',
        category: 'ems',
        shortLabel: 'Ambulance',
        agencyName: 'LASAMBUS Medical',
        phoneDisplay: '767',
        telHref: 'tel:767',
        unitPrefix: 'LASAMBUS Trauma Unit',
      },
      {
        id: 'ng-highway',
        category: 'highway',
        shortLabel: 'Road Safety',
        agencyName: 'FRSC & LASTMA Control',
        phoneDisplay: '122',
        telHref: 'tel:122',
        unitPrefix: 'LASTMA / FRSC Patrol',
      },
    ],
  },
  'bay-area': {
    regionId: 'bay-area',
    networkLabel: 'US 911 · Caltrans 511',
    primaryNumber: '911',
    primaryTelHref: 'tel:911',
    primaryAgencyLabel: 'US Emergency (911)',
    agencies: [
      {
        id: 'us-police',
        category: 'police',
        shortLabel: 'Police / CHP',
        agencyName: 'CHP Golden Gate Div.',
        phoneDisplay: '911',
        telHref: 'tel:911',
        unitPrefix: 'CHP Unit',
      },
      {
        id: 'us-fire',
        category: 'fire',
        shortLabel: 'Fire & Rescue',
        agencyName: 'Bay Area Fire Dispatch',
        phoneDisplay: '911',
        telHref: 'tel:911',
        unitPrefix: 'Battalion Rescue',
      },
      {
        id: 'us-ems',
        category: 'ems',
        shortLabel: 'Ambulance',
        agencyName: 'SF / Alameda EMS',
        phoneDisplay: '911',
        telHref: 'tel:911',
        unitPrefix: 'Medic Ambulance',
      },
      {
        id: 'us-highway',
        category: 'highway',
        shortLabel: 'Road Control',
        agencyName: 'Caltrans District 4 TMC',
        phoneDisplay: '511',
        telHref: 'tel:511',
        unitPrefix: 'Caltrans FSP Tow',
      },
    ],
  },
};

export function inferRegionFromIncidentId(incidentId: string): RegionId {
  const upper = incidentId.toUpperCase();
  if (upper.startsWith('INC-LON')) return 'london';
  if (upper.startsWith('INC-TOK')) return 'tokyo';
  if (upper.startsWith('INC-PAR')) return 'paris';
  if (upper.startsWith('INC-LAG')) return 'lagos';
  if (upper.startsWith('INC-SF')) return 'bay-area';
  return 'london';
}

export function getEmergencyDirectory(
  regionId: RegionId | undefined,
  incidentId?: string,
): RegionalEmergencyDirectory {
  const resolvedRegion = regionId ?? (incidentId ? inferRegionFromIncidentId(incidentId) : 'london');
  return REGION_DIRECTORIES[resolvedRegion] ?? REGION_DIRECTORIES.london;
}

export function getRecommendedServiceCategory(
  type: IncidentType,
): EmergencyServiceCategory {
  switch (type) {
    case 'vehicle_fire':
      return 'fire';
    case 'medical':
      return 'ems';
    case 'collision':
      return 'police';
    case 'closure':
    case 'hazard':
    default:
      return 'highway';
  }
}

export function buildDispatchPayload(
  incident: Incident,
  agency: EmergencyAgency,
): {
  responderUnit: string;
  status?: 'responding';
  note: string;
} {
  const responderUnit = `${agency.unitPrefix} · ${agency.phoneDisplay}`;
  const note = `Emergency dispatch coordinated with ${agency.agencyName} (${agency.phoneDisplay}) for ${incident.corridor} at ${incident.locationName}.`;

  return {
    responderUnit,
    ...(incident.status === 'active' ? { status: 'responding' as const } : {}),
    note,
  };
}

export function formatDispatchBrief(
  incident: Incident,
  directory: RegionalEmergencyDirectory,
): string {
  const [lng, lat] = incident.coordinates;
  return [
    `[${incident.id}] ${SEVERITY_LABELS[incident.severity].toUpperCase()} · ${INCIDENT_TYPE_LABELS[incident.type]}`,
    `Location: ${incident.corridor} — ${incident.locationName}`,
    `Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    `Impact: ${incident.lanesAffected}/${incident.totalLanes} lanes blocked · Status: ${incident.status.toUpperCase()}`,
    `Network: ${directory.networkLabel}`,
    `Summary: ${incident.title}`,
  ].join('\n');
}
