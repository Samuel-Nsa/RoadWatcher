import type { VehicleAccessProfile } from '../types/ai';
import type { Incident } from '../types/incident';

export type RegionId = 'london' | 'tokyo' | 'paris' | 'lagos' | 'bay-area';

export interface RegionNode {
  id: string;
  name: string;
  shortLabel: string;
  corridorTag: string;
  coordinates: [number, number]; // [lng, lat]
}

export interface RegionEdgeSpec {
  id: string;
  a: string;
  b: string;
  corridor: string;
  label: string;
  baseMinutes: number;
  midpoints?: [number, number][];
}

export interface RegionRoutePreset {
  id: string;
  label: string;
  originId: string;
  destinationId: string;
}

export interface RegionAccessPromptPreset {
  label: string;
  profile: VehicleAccessProfile;
  prompt: string;
}

export interface RegionDispatchTemplate {
  title: string;
  type: Incident['type'];
  severity: Incident['severity'];
  corridor: string;
  locationName: string;
  coordinates: [number, number];
  lanesAffected: number;
  totalLanes: number;
  responderUnit: string;
  estimatedClearanceMinutes: number;
  description: string;
}

export interface RegionDefinition {
  id: RegionId;
  name: string;
  shortName: string;
  country: string;
  center: [number, number];
  zoom: number;
  defaultOriginId: string;
  defaultDestinationId: string;
  nodes: RegionNode[];
  edges: RegionEdgeSpec[];
  routePresets: RegionRoutePreset[];
  corridorPresets: { corridor: string; coordinates: [number, number] }[];
  accessibilityPresets: RegionAccessPromptPreset[];
  examplePromptPlaceholder: string;
  dispatchTemplates: RegionDispatchTemplate[];
  createIncidents: (nowMs?: number) => Incident[];
}

export const DEFAULT_REGION_ID: RegionId = 'london';

const minsAgo = (nowMs: number, m: number) =>
  new Date(nowMs - m * 60 * 1000).toISOString();

const LONDON_REGION: RegionDefinition = {
  id: 'london',
  name: 'London & M25 Orbital',
  shortName: 'London, UK',
  country: 'United Kingdom',
  center: [-0.075, 51.505],
  zoom: 10.3,
  defaultOriginId: 'lon-city',
  defaultDestinationId: 'lon-canary',
  nodes: [
    {
      id: 'lon-city',
      name: 'Central London (Blackfriars / A3211)',
      shortLabel: 'Central London',
      corridorTag: 'A3211 / Thames',
      coordinates: [-0.1045, 51.5112],
    },
    {
      id: 'lon-tower',
      name: 'Tower Bridge & A100 Approach',
      shortLabel: 'Tower Bridge',
      corridorTag: 'A100 / Ring Road',
      coordinates: [-0.0754, 51.5055],
    },
    {
      id: 'lon-canary',
      name: 'Canary Wharf / Limehouse Link (A1261)',
      shortLabel: 'Canary Wharf',
      corridorTag: 'A13 / A1261',
      coordinates: [-0.0235, 51.5054],
    },
    {
      id: 'lon-blackwall',
      name: 'Blackwall Tunnel Portal (A102)',
      shortLabel: 'Blackwall Tunnel',
      corridorTag: 'A102 Crossing',
      coordinates: [0.0025, 51.5008],
    },
    {
      id: 'lon-stratford',
      name: 'Stratford / A12 Lea Interchange',
      shortLabel: 'Stratford A12',
      corridorTag: 'A12 / A11',
      coordinates: [-0.0064, 51.5432],
    },
    {
      id: 'lon-dartford',
      name: 'Dartford Crossing (M25 J30/J1A)',
      shortLabel: 'Dartford M25',
      corridorTag: 'M25 East',
      coordinates: [0.2582, 51.4648],
    },
    {
      id: 'lon-elephant',
      name: 'Elephant & Castle / A2 Old Kent Rd',
      shortLabel: 'Elephant & Castle',
      corridorTag: 'A2 / A3',
      coordinates: [-0.1005, 51.4945],
    },
    {
      id: 'lon-hammersmith',
      name: 'Hammersmith Flyover (A4 West)',
      shortLabel: 'Hammersmith A4',
      corridorTag: 'A4 / M4',
      coordinates: [-0.2237, 51.4914],
    },
    {
      id: 'lon-heathrow',
      name: 'Heathrow Airport Spur (M4 J4 / M25 J15)',
      shortLabel: 'Heathrow M4',
      corridorTag: 'M4 / M25 West',
      coordinates: [-0.4543, 51.4775],
    },
    {
      id: 'lon-brent',
      name: 'Brent Cross (A406 North Circular / M1)',
      shortLabel: 'Brent Cross A406',
      corridorTag: 'A406 / M1',
      coordinates: [-0.2145, 51.5764],
    },
  ],
  edges: [
    {
      id: 'E-LON-THAMES',
      a: 'lon-city',
      b: 'lon-tower',
      corridor: 'A3211 Victoria Embankment',
      label: 'Embankment to Tower Hill',
      baseMinutes: 7,
    },
    {
      id: 'E-LON-LIMEHOUSE',
      a: 'lon-tower',
      b: 'lon-canary',
      corridor: 'A1203 Limehouse Link',
      label: 'Highway / Limehouse Tunnel',
      baseMinutes: 8,
    },
    {
      id: 'E-LON-BLACKWALL',
      a: 'lon-canary',
      b: 'lon-blackwall',
      corridor: 'A102 Blackwall Tunnel',
      label: 'A102 Blackwall Tunnel Approach',
      baseMinutes: 6,
    },
    {
      id: 'E-LON-A13-EAST',
      a: 'lon-blackwall',
      b: 'lon-dartford',
      corridor: 'A13 Thames Gateway',
      label: 'A13 Eastbound / M25 J30 Connector',
      baseMinutes: 22,
      midpoints: [[0.132, 51.522]],
    },
    {
      id: 'E-LON-A12',
      a: 'lon-canary',
      b: 'lon-stratford',
      corridor: 'A12 Blackwall Northern',
      label: 'A12 East Cross Route',
      baseMinutes: 9,
    },
    {
      id: 'E-LON-A11-TOWER',
      a: 'lon-tower',
      b: 'lon-stratford',
      corridor: 'A11 Mile End Rd',
      label: 'A11 Aldgate to Stratford',
      baseMinutes: 13,
    },
    {
      id: 'E-LON-A406-N',
      a: 'lon-stratford',
      b: 'lon-brent',
      corridor: 'A406 North Circular',
      label: 'A406 Walthamstow to Brent Cross',
      baseMinutes: 21,
      midpoints: [[-0.088, 51.609]],
    },
    {
      id: 'E-LON-TOWER-S',
      a: 'lon-tower',
      b: 'lon-elephant',
      corridor: 'A100 Tower Bridge Rd',
      label: 'Tower Bridge Southbound',
      baseMinutes: 8,
    },
    {
      id: 'E-LON-A2',
      a: 'lon-elephant',
      b: 'lon-blackwall',
      corridor: 'A2 / A102 Greenwich',
      label: 'A2 New Cross & Sun in the Sands',
      baseMinutes: 14,
    },
    {
      id: 'E-LON-A2-DART',
      a: 'lon-blackwall',
      b: 'lon-dartford',
      corridor: 'A2 Eastbound',
      label: 'A2 Kidbrooke to M25 J2',
      baseMinutes: 20,
      midpoints: [[0.135, 51.454]],
    },
    {
      id: 'E-LON-A4-W',
      a: 'lon-city',
      b: 'lon-hammersmith',
      corridor: 'A4 Cromwell Rd / Westway',
      label: 'A4 Knightsbridge & Hammersmith Flyover',
      baseMinutes: 16,
    },
    {
      id: 'E-LON-M4',
      a: 'lon-hammersmith',
      b: 'lon-heathrow',
      corridor: 'M4 Westbound',
      label: 'M4 Elevated Section to Heathrow J4',
      baseMinutes: 19,
    },
    {
      id: 'E-LON-A406-W',
      a: 'lon-hammersmith',
      b: 'lon-brent',
      corridor: 'A406 West / Hanger Lane',
      label: 'A406 Gunnerbury to Brent Cross',
      baseMinutes: 17,
    },
    {
      id: 'E-LON-A41',
      a: 'lon-city',
      b: 'lon-brent',
      corridor: 'A41 Finchley Rd',
      label: 'A41 Baker St to Brent Cross',
      baseMinutes: 18,
    },
  ],
  routePresets: [
    {
      id: 'lon-canary',
      label: 'Central London -> Canary Wharf',
      originId: 'lon-city',
      destinationId: 'lon-canary',
    },
    {
      id: 'lon-dartford',
      label: 'Canary Wharf -> Dartford M25',
      originId: 'lon-canary',
      destinationId: 'lon-dartford',
    },
    {
      id: 'lon-heathrow',
      label: 'Central London -> Heathrow M4',
      originId: 'lon-city',
      destinationId: 'lon-heathrow',
    },
    {
      id: 'lon-stratford-h',
      label: 'Stratford A12 -> Heathrow M4',
      originId: 'lon-stratford',
      destinationId: 'lon-heathrow',
    },
  ],
  corridorPresets: [
    { corridor: 'A1203 Limehouse Link', coordinates: [-0.048, 51.508] },
    { corridor: 'A102 Blackwall Tunnel', coordinates: [0.0025, 51.5008] },
    { corridor: 'M4 Westbound', coordinates: [-0.34, 51.484] },
    { corridor: 'A406 North Circular', coordinates: [-0.095, 51.608] },
    { corridor: 'A13 Thames Gateway', coordinates: [0.132, 51.522] },
    { corridor: 'M25 Dartford Crossing', coordinates: [0.2582, 51.4648] },
    { corridor: 'A4 Cromwell Rd', coordinates: [-0.175, 51.495] },
  ],
  accessibilityPresets: [
    {
      label: 'East London Tunnel Access',
      profile: 'passenger',
      prompt:
        'Analyze road access from Central London to Canary Wharf and Blackwall Tunnel right now, highlighting closures and best detours.',
    },
    {
      label: 'EMS Route to Heathrow',
      profile: 'emergency',
      prompt:
        'Can an emergency ambulance reach Heathrow Airport from Central London quickly right now? Check M4 and A406 bottlenecks.',
    },
    {
      label: 'HGV Freight to Dartford M25',
      profile: 'freight',
      prompt:
        'Evaluate heavy goods freight accessibility from Canary Wharf to Dartford Crossing M25 avoiding height-restricted tunnels and closures.',
    },
    {
      label: 'ADA / Step-Free Shuttle Access',
      profile: 'paratransit',
      prompt:
        'Assess accessible bus and paratransit corridor impact around Central London, Tower Bridge, and Elephant & Castle.',
    },
  ],
  examplePromptPlaceholder:
    "Ask e.g. 'Is Blackwall Tunnel or Tower Bridge accessible for an ambulance or freight truck right now?'",
  dispatchTemplates: [
    {
      title: 'Broken-down HGV obstructing westbound flyover ramp',
      type: 'hazard',
      severity: 'major',
      corridor: 'A4 Cromwell Rd',
      locationName: 'Hammersmith Flyover Eastbound',
      coordinates: [-0.2237, 51.4914],
      lanesAffected: 1,
      totalLanes: 2,
      responderUnit: 'TfL Traffic Control · Recovery 4',
      estimatedClearanceMinutes: 30,
      description: 'Articulated lorry stalled with air-brake lock across inside lane.',
    },
    {
      title: 'Multi-vehicle shunt on orbital toll bridge exit',
      type: 'collision',
      severity: 'critical',
      corridor: 'M25 Dartford Crossing',
      locationName: 'QEII Bridge South Approach',
      coordinates: [0.2582, 51.4648],
      lanesAffected: 3,
      totalLanes: 4,
      responderUnit: 'National Highways Traffic Officer 12',
      estimatedClearanceMinutes: 50,
      description: 'Three cars involved just south of main span; heavy tailbacks.',
    },
  ],
  createIncidents: (nowMs = Date.now()): Incident[] => [
    {
      id: 'INC-LON-901',
      title: 'Multi-vehicle collision inside Limehouse Link eastbound bore',
      type: 'collision',
      severity: 'critical',
      status: 'active',
      corridor: 'A1203 Limehouse Link',
      locationName: 'Limehouse Link Tunnel · Westferry Approach',
      coordinates: [-0.048, 51.508],
      lanesAffected: 2,
      totalLanes: 2,
      reportedAt: minsAgo(nowMs, 6),
      updatedAt: minsAgo(nowMs, 2),
      estimatedClearanceMinutes: 50,
      responderUnit: 'Met Police Roads Unit 9 · LFB Shadwell',
      description:
        'Both eastbound lanes closed inside Limehouse Link following multi-car shunt; traffic diverted via A11 Mile End and A12.',
      verifiedReports: 16,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 6),
          message: 'Tunnel loop detectors & CCTV confirmed full bore obstruction',
          actor: 'TfL Surface Transport Control',
        },
        {
          timestamp: minsAgo(nowMs, 2),
          message: 'Fire crew & recovery truck deployed; barriers lowered',
          actor: 'Met Police Dispatch',
        },
      ],
    },
    {
      id: 'INC-LON-902',
      title: 'Overheight box van struck gantry sensor at Blackwall portal',
      type: 'closure',
      severity: 'critical',
      status: 'responding',
      corridor: 'A102 Blackwall Tunnel',
      locationName: 'Blackwall Tunnel North Portal · A102',
      coordinates: [0.0025, 51.5008],
      lanesAffected: 2,
      totalLanes: 2,
      reportedAt: minsAgo(nowMs, 14),
      updatedAt: minsAgo(nowMs, 5),
      estimatedClearanceMinutes: 40,
      responderUnit: 'TfL Tunnel Recovery Team 2',
      description:
        'Overheight vehicle triggered automatic red signals; northbound bore temporarily held pending reverse escort.',
      verifiedReports: 11,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 14),
          message: 'Overheight beam triggered at A102 approach',
          actor: 'TfL Tunnel Ops',
        },
      ],
    },
    {
      id: 'INC-LON-903',
      title: 'Surface water flooding & drain surge on M4 elevated section',
      type: 'hazard',
      severity: 'major',
      status: 'responding',
      corridor: 'M4 Westbound',
      locationName: 'M4 J2 Brentford · Elevated Section',
      coordinates: [-0.308, 51.489],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 22),
      updatedAt: minsAgo(nowMs, 9),
      estimatedClearanceMinutes: 30,
      responderUnit: 'National Highways Pump Crew 5',
      description:
        'Standing water in lane 1 slowing westbound Heathrow Airport traffic.',
      verifiedReports: 7,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 22),
          message: 'Flooding reported between J2 and J3',
          actor: 'National Highways',
        },
      ],
    },
    {
      id: 'INC-LON-904',
      title: 'Medical emergency aboard double-decker bus near Elephant & Castle',
      type: 'medical',
      severity: 'minor',
      status: 'responding',
      corridor: 'A100 Tower Bridge Rd',
      locationName: 'Elephant & Castle Northern Roundabout',
      coordinates: [-0.1005, 51.4945],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 35),
      updatedAt: minsAgo(nowMs, 12),
      estimatedClearanceMinutes: 15,
      responderUnit: 'LAS Cycle Response & Ambulance 14',
      description:
        'Bus stopped in nearside lane with London Ambulance paramedics on scene.',
      verifiedReports: 4,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 35),
          message: '999 medical dispatch staged on roundabout approach',
          actor: 'LAS CAD',
        },
      ],
    },
    {
      id: 'INC-LON-905',
      title: 'Loose scaffolding timber cleared from A406 North Circular',
      type: 'hazard',
      severity: 'minor',
      status: 'cleared',
      corridor: 'A406 North Circular',
      locationName: 'A406 at Bounds Green',
      coordinates: [-0.124, 51.608],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 92),
      updatedAt: minsAgo(nowMs, 28),
      estimatedClearanceMinutes: null,
      responderUnit: 'TfL Road Clearance 3',
      description: 'Timber debris removed from center lane; traffic flowing.',
      verifiedReports: 5,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 28),
          message: 'Debris cleared; all lanes reopened',
          actor: 'TfL Control',
        },
      ],
    },
    {
      id: 'INC-LON-906',
      title: 'Overheated hybrid van on A13 Eastbound hard shoulder',
      type: 'vehicle_fire',
      severity: 'major',
      status: 'active',
      corridor: 'A13 Thames Gateway',
      locationName: 'A13 Barking Flyover',
      coordinates: [0.095, 51.531],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 19),
      updatedAt: minsAgo(nowMs, 8),
      estimatedClearanceMinutes: 25,
      responderUnit: 'LFB Barking E41',
      description: 'Thermal smoke observed; lane 1 coned off for fire safety.',
      verifiedReports: 6,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 19),
          message: 'Fire appliance dispatched to Barking Flyover',
          actor: 'LFB Brigade Control',
        },
      ],
    },
  ],
};

const TOKYO_REGION: RegionDefinition = {
  id: 'tokyo',
  name: 'Tokyo & Shutoko Network',
  shortName: 'Tokyo, JP',
  country: 'Japan',
  center: [139.755, 35.642],
  zoom: 10.6,
  defaultOriginId: 'tok-nihonbashi',
  defaultDestinationId: 'tok-odaiba',
  nodes: [
    {
      id: 'tok-nihonbashi',
      name: 'Nihonbashi / C1 Inner Circular Hub',
      shortLabel: 'Nihonbashi C1',
      corridorTag: 'Shutoko C1',
      coordinates: [139.7745, 35.6838],
    },
    {
      id: 'tok-shinjuku',
      name: 'Shinjuku / Route 4 West JCT',
      shortLabel: 'Shinjuku R4',
      corridorTag: 'Shutoko Route 4',
      coordinates: [139.6917, 35.6895],
    },
    {
      id: 'tok-shibuya',
      name: 'Ohashi / Shibuya Route 3 JCT',
      shortLabel: 'Shibuya R3',
      corridorTag: 'Shutoko Route 3',
      coordinates: [139.6855, 35.6505],
    },
    {
      id: 'tok-hamazaki',
      name: 'Hamazakibashi JCT (C1 / Route 1)',
      shortLabel: 'Hamazakibashi',
      corridorTag: 'Shutoko Route 1',
      coordinates: [139.7574, 35.6531],
    },
    {
      id: 'tok-odaiba',
      name: 'Odaiba / Rainbow Bridge East (Route 11)',
      shortLabel: 'Odaiba / Ariake',
      corridorTag: 'Route 11 / Wangan',
      coordinates: [139.7849, 35.6301],
    },
    {
      id: 'tok-kasai',
      name: 'Kasai JCT (C2 / Bayshore Wangan)',
      shortLabel: 'Kasai C2',
      corridorTag: 'Wangan / C2',
      coordinates: [139.8588, 35.6433],
    },
    {
      id: 'tok-haneda',
      name: 'Haneda Airport / Wangan Tunnel',
      shortLabel: 'Haneda Airport',
      corridorTag: 'Route B Bayshore',
      coordinates: [139.7798, 35.5494],
    },
  ],
  edges: [
    {
      id: 'E-TOK-C1-SHINJUKU',
      a: 'tok-nihonbashi',
      b: 'tok-shinjuku',
      corridor: 'Shutoko Route 4 / C1',
      label: 'Edobashi to Shinjuku Tunnel',
      baseMinutes: 11,
    },
    {
      id: 'E-TOK-C1-HAMA',
      a: 'tok-nihonbashi',
      b: 'tok-hamazaki',
      corridor: 'Shutoko C1 Inner Loop',
      label: 'Ginza / Shiodome S-Curve',
      baseMinutes: 7,
    },
    {
      id: 'E-TOK-R3',
      a: 'tok-shibuya',
      b: 'tok-hamazaki',
      corridor: 'Shutoko Route 3 Shibuya',
      label: 'Tanimachi JCT to Roppongi',
      baseMinutes: 9,
    },
    {
      id: 'E-TOK-SHIN-SHIB',
      a: 'tok-shinjuku',
      b: 'tok-shibuya',
      corridor: 'C2 Yamate Tunnel',
      label: 'C2 Central Circular Tunnel',
      baseMinutes: 8,
    },
    {
      id: 'E-TOK-RAINBOW',
      a: 'tok-hamazaki',
      b: 'tok-odaiba',
      corridor: 'Route 11 Rainbow Bridge',
      label: 'Shibaura Loop & Rainbow Bridge Span',
      baseMinutes: 6,
      midpoints: [[139.763, 35.636]],
    },
    {
      id: 'E-TOK-WANGAN-E',
      a: 'tok-nihonbashi',
      b: 'tok-kasai',
      corridor: 'Route 9 Fukagawa / C2',
      label: 'Hakozaki to Tatsumi / Kasai',
      baseMinutes: 12,
    },
    {
      id: 'E-TOK-WANGAN-O',
      a: 'tok-kasai',
      b: 'tok-odaiba',
      corridor: 'Bayshore Route (Wangan-sen)',
      label: 'Shinonome / Ariake JCT',
      baseMinutes: 9,
    },
    {
      id: 'E-TOK-HANEDA-1',
      a: 'tok-hamazaki',
      b: 'tok-haneda',
      corridor: 'Shutoko Route 1 Haneda',
      label: 'Shibaura / Suzugamori Coastal Route',
      baseMinutes: 14,
    },
    {
      id: 'E-TOK-HANEDA-B',
      a: 'tok-odaiba',
      b: 'tok-haneda',
      corridor: 'Tokyo Port Tunnel (Route B)',
      label: 'Odaiba to Haneda Bayshore Tunnel',
      baseMinutes: 11,
    },
  ],
  routePresets: [
    {
      id: 'tok-odaiba',
      label: 'Nihonbashi C1 -> Odaiba',
      originId: 'tok-nihonbashi',
      destinationId: 'tok-odaiba',
    },
    {
      id: 'tok-haneda',
      label: 'Shinjuku -> Haneda Airport',
      originId: 'tok-shinjuku',
      destinationId: 'tok-haneda',
    },
  ],
  corridorPresets: [
    { corridor: 'Route 11 Rainbow Bridge', coordinates: [139.763, 35.636] },
    { corridor: 'Shutoko C1 Inner Loop', coordinates: [139.7574, 35.6531] },
    { corridor: 'C2 Yamate Tunnel', coordinates: [139.688, 35.67] },
    { corridor: 'Bayshore Route (Wangan-sen)', coordinates: [139.81, 35.638] },
  ],
  accessibilityPresets: [
    {
      label: 'Rainbow Bridge & Odaiba Access',
      profile: 'passenger',
      prompt:
        'Check accessibility from Nihonbashi C1 to Odaiba right now given Rainbow Bridge closures.',
    },
    {
      label: 'Emergency Access to Haneda',
      profile: 'emergency',
      prompt:
        'Evaluate emergency vehicle clearance from Shinjuku to Haneda Airport avoiding blocked junctions.',
    },
  ],
  examplePromptPlaceholder:
    "Ask e.g. 'Can freight or emergency vehicles cross Rainbow Bridge to Odaiba right now?'",
  dispatchTemplates: [
    {
      title: 'Stalled kei truck in C2 Yamate Tunnel slow lane',
      type: 'hazard',
      severity: 'major',
      corridor: 'C2 Yamate Tunnel',
      locationName: 'Yamate Tunnel Northbound · Tomigaya',
      coordinates: [139.688, 35.67],
      lanesAffected: 1,
      totalLanes: 2,
      responderUnit: 'Shutoko Patrol Unit 6',
      estimatedClearanceMinutes: 25,
      description: 'Engine failure near emergency bay; traffic merging right.',
    },
  ],
  createIncidents: (nowMs = Date.now()): Incident[] => [
    {
      id: 'INC-TOK-301',
      title: 'Overturned cargo van blocking upper deck span',
      type: 'collision',
      severity: 'critical',
      status: 'active',
      corridor: 'Route 11 Rainbow Bridge',
      locationName: 'Rainbow Bridge Upper Deck · Shibaura Loop',
      coordinates: [139.763, 35.636],
      lanesAffected: 2,
      totalLanes: 2,
      reportedAt: minsAgo(nowMs, 7),
      updatedAt: minsAgo(nowMs, 3),
      estimatedClearanceMinutes: 45,
      responderUnit: 'TMPD Expressway Unit 2 · Tokyo Fire Rescue',
      description:
        'Upper deck closed both directions; traffic rerouted via Route 9 Fukagawa and Wangan-sen.',
      verifiedReports: 13,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 7),
          message: 'Bridge approach ramp gates lowered at Hamazakibashi',
          actor: 'Shutoko Traffic Control',
        },
      ],
    },
    {
      id: 'INC-TOK-302',
      title: 'Rear-end collision near Ohashi JCT spiral ramp',
      type: 'collision',
      severity: 'major',
      status: 'responding',
      corridor: 'Shutoko Route 3 Shibuya',
      locationName: 'Ohashi JCT · Shibuya Entry',
      coordinates: [139.6855, 35.6505],
      lanesAffected: 1,
      totalLanes: 2,
      reportedAt: minsAgo(nowMs, 19),
      updatedAt: minsAgo(nowMs, 6),
      estimatedClearanceMinutes: 30,
      responderUnit: 'Shutoko Yellow Patrol 4',
      description: 'Right lane blocked before tunnel merge.',
      verifiedReports: 8,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 19),
          message: 'Collision verified on JCT camera #304',
          actor: 'Shutoko TMC',
        },
      ],
    },
    {
      id: 'INC-TOK-303',
      title: 'Tire debris cleared inside Tokyo Port Tunnel',
      type: 'hazard',
      severity: 'minor',
      status: 'cleared',
      corridor: 'Tokyo Port Tunnel (Route B)',
      locationName: 'Tokyo Port Tunnel Southbound',
      coordinates: [139.776, 35.601],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 75),
      updatedAt: minsAgo(nowMs, 20),
      estimatedClearanceMinutes: null,
      responderUnit: 'Shutoko Maintenance 8',
      description: 'Debris removed; all 3 lanes flowing cleanly.',
      verifiedReports: 4,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 20),
          message: 'Tunnel cleared',
          actor: 'Shutoko TMC',
        },
      ],
    },
  ],
};

const PARIS_REGION: RegionDefinition = {
  id: 'paris',
  name: 'Paris & Île-de-France',
  shortName: 'Paris, FR',
  country: 'France',
  center: [2.348, 48.856],
  zoom: 10.6,
  defaultOriginId: 'par-chatelet',
  defaultDestinationId: 'par-bercy',
  nodes: [
    {
      id: 'par-chatelet',
      name: 'Châtelet / Voie Georges-Pompidou',
      shortLabel: 'Paris Centre',
      corridorTag: 'Seine Quays',
      coordinates: [2.347, 48.8584],
    },
    {
      id: 'par-maillot',
      name: 'Porte Maillot (Périphérique Ouest)',
      shortLabel: 'Porte Maillot',
      corridorTag: 'Périphérique / A14',
      coordinates: [2.2836, 48.8781],
    },
    {
      id: 'par-defense',
      name: 'La Défense / Pont de Neuilly (N13/A86)',
      shortLabel: 'La Défense',
      corridorTag: 'A86 / A14',
      coordinates: [2.238, 48.8918],
    },
    {
      id: 'par-bercy',
      name: 'Porte de Bercy (Périphérique / A4)',
      shortLabel: 'Porte de Bercy',
      corridorTag: 'A4 / Périphérique',
      coordinates: [2.3932, 48.8317],
    },
    {
      id: 'par-italie',
      name: "Porte d'Italie (A6b / Périphérique Sud)",
      shortLabel: "Porte d'Italie",
      corridorTag: 'A6b / Sud',
      coordinates: [2.3596, 48.8186],
    },
    {
      id: 'par-stdenis',
      name: 'Porte de la Chapelle / A1-A86',
      shortLabel: 'Saint-Denis A1',
      corridorTag: 'A1 / A86 Nord',
      coordinates: [2.3591, 48.9006],
    },
    {
      id: 'par-orly',
      name: 'Aéroport Paris-Orly (A106 / A86)',
      shortLabel: 'Orly A6',
      corridorTag: 'A6 / A86 Sud',
      coordinates: [2.3652, 48.7262],
    },
  ],
  edges: [
    {
      id: 'E-PAR-QUAI-W',
      a: 'par-chatelet',
      b: 'par-maillot',
      corridor: 'Champs-Élysées / N13',
      label: 'Axe Historique Westbound',
      baseMinutes: 14,
    },
    {
      id: 'E-PAR-N13',
      a: 'par-maillot',
      b: 'par-defense',
      corridor: 'Pont de Neuilly N13',
      label: 'N13 La Défense Tunnel',
      baseMinutes: 8,
    },
    {
      id: 'E-PAR-PERIPH-NW',
      a: 'par-maillot',
      b: 'par-stdenis',
      corridor: 'Périphérique Nord',
      label: 'Porte Maillot to Porte de la Chapelle',
      baseMinutes: 12,
    },
    {
      id: 'E-PAR-PERIPH-E',
      a: 'par-stdenis',
      b: 'par-bercy',
      corridor: 'Périphérique Est',
      label: 'Bagnolet to Porte de Bercy',
      baseMinutes: 15,
    },
    {
      id: 'E-PAR-BERCY-C',
      a: 'par-chatelet',
      b: 'par-bercy',
      corridor: 'Quai de Bercy',
      label: 'Voie Mazas / Quai de Bercy',
      baseMinutes: 10,
    },
    {
      id: 'E-PAR-ITALIE-C',
      a: 'par-chatelet',
      b: 'par-italie',
      corridor: "Avenue d'Italie / D7",
      label: 'Left Bank South Arterial',
      baseMinutes: 12,
    },
    {
      id: 'E-PAR-PERIPH-S',
      a: 'par-italie',
      b: 'par-bercy',
      corridor: 'Pont National / A86',
      label: "Porte d'Italie to Bercy Link",
      baseMinutes: 7,
    },
    {
      id: 'E-PAR-A6-ORLY',
      a: 'par-italie',
      b: 'par-orly',
      corridor: 'A6b / A106 Orly',
      label: 'Autoroute du Soleil to Orly',
      baseMinutes: 15,
    },
    {
      id: 'E-PAR-A86-SE',
      a: 'par-bercy',
      b: 'par-orly',
      corridor: 'A4 / A86 Sud',
      label: 'Maisons-Alfort to Choisy / Orly',
      baseMinutes: 18,
    },
  ],
  routePresets: [
    {
      id: 'par-bercy',
      label: 'Paris Centre -> Porte de Bercy',
      originId: 'par-chatelet',
      destinationId: 'par-bercy',
    },
    {
      id: 'par-orly',
      label: 'Paris Centre -> Orly A6',
      originId: 'par-chatelet',
      destinationId: 'par-orly',
    },
  ],
  corridorPresets: [
    { corridor: 'Quai de Bercy', coordinates: [2.375, 48.842] },
    { corridor: 'Périphérique Est', coordinates: [2.411, 48.865] },
    { corridor: 'A6b / A106 Orly', coordinates: [2.362, 48.77] },
    { corridor: 'Pont de Neuilly N13', coordinates: [2.259, 48.885] },
  ],
  accessibilityPresets: [
    {
      label: 'Seine Quays & Bercy Access',
      profile: 'passenger',
      prompt:
        'Check accessibility from Paris Centre to Porte de Bercy right now given Quai de Bercy closures.',
    },
    {
      label: 'Freight & Shuttle to Orly',
      profile: 'freight',
      prompt:
        'Assess delivery truck and shuttle access between Porte de Bercy and Orly Airport.',
    },
  ],
  examplePromptPlaceholder:
    "Ask e.g. 'Which corridors from Paris Centre to Bercy or Orly are accessible right now?'",
  dispatchTemplates: [
    {
      title: 'Signal outage at Porte de la Chapelle slip road',
      type: 'closure',
      severity: 'major',
      corridor: 'Périphérique Nord',
      locationName: 'Porte de la Chapelle · Échangeur A1',
      coordinates: [2.3591, 48.9006],
      lanesAffected: 1,
      totalLanes: 3,
      responderUnit: 'DIRIF Patrouille 7 · Police',
      estimatedClearanceMinutes: 30,
      description: 'Traffic lights dark at A1 merge; police directing flows.',
    },
  ],
  createIncidents: (nowMs = Date.now()): Incident[] => [
    {
      id: 'INC-PAR-401',
      title: 'Overturned delivery lorry closing Quai de Bercy tunnel',
      type: 'collision',
      severity: 'critical',
      status: 'active',
      corridor: 'Quai de Bercy',
      locationName: 'Quai de Bercy · Passerelle Simone-de-Beauvoir',
      coordinates: [2.375, 48.842],
      lanesAffected: 2,
      totalLanes: 2,
      reportedAt: minsAgo(nowMs, 9),
      updatedAt: minsAgo(nowMs, 3),
      estimatedClearanceMinutes: 50,
      responderUnit: 'BSPP Caserne Masséna · Préfecture',
      description:
        'Underpass fully blocked eastbound; route traffic via Avenue d’Italie and Pont National.',
      verifiedReports: 12,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 9),
          message: 'Underpass barrier closed; diversion active',
          actor: 'DIRIF PC Traffic',
        },
      ],
    },
    {
      id: 'INC-PAR-402',
      title: 'Roadworks & lane narrowing near Bagnolet interchange',
      type: 'closure',
      severity: 'major',
      status: 'responding',
      corridor: 'Périphérique Est',
      locationName: 'Porte de Bagnolet · A3 Merge',
      coordinates: [2.411, 48.865],
      lanesAffected: 2,
      totalLanes: 4,
      reportedAt: minsAgo(nowMs, 28),
      updatedAt: minsAgo(nowMs, 11),
      estimatedClearanceMinutes: 40,
      responderUnit: 'Ville de Paris Voirie 3',
      description: 'Right two lanes coned for emergency asphalt patching.',
      verifiedReports: 7,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 28),
          message: 'Work zone crew active on Périphérique Intérieur',
          actor: 'Sytadin',
        },
      ],
    },
  ],
};

const LAGOS_REGION: RegionDefinition = {
  id: 'lagos',
  name: 'Lagos Metro Network',
  shortName: 'Lagos, NG',
  country: 'Nigeria',
  center: [3.385, 6.495],
  zoom: 11.2,
  defaultOriginId: 'lag-ikeja',
  defaultDestinationId: 'lag-vi',
  nodes: [
    {
      id: 'lag-ikeja',
      name: 'Ikeja / Alausa Secretariat (Ikorodu Rd)',
      shortLabel: 'Ikeja / Alausa',
      corridorTag: 'Lagos-Ibadan / Ikorodu',
      coordinates: [3.3588, 6.6059],
    },
    {
      id: 'lag-oshodi',
      name: 'Oshodi Transport Interchange',
      shortLabel: 'Oshodi',
      corridorTag: 'Apapa-Oworonshoki',
      coordinates: [3.3446, 6.5553],
    },
    {
      id: 'lag-oworo',
      name: 'Oworonshoki / Third Mainland North',
      shortLabel: 'Oworonshoki',
      corridorTag: 'Third Mainland N',
      coordinates: [3.3959, 6.5484],
    },
    {
      id: 'lag-costain',
      name: 'Costain / Eko Bridge Approach',
      shortLabel: 'Costain / Eko',
      corridorTag: 'Eko Bridge / Ijora',
      coordinates: [3.3688, 6.4792],
    },
    {
      id: 'lag-cms',
      name: 'Lagos Island / CMS Marina Hub',
      shortLabel: 'Lagos Island CMS',
      corridorTag: 'Marina / Bridges',
      coordinates: [3.3894, 6.4533],
    },
    {
      id: 'lag-vi',
      name: 'Victoria Island (Ahmadu Bello / Ozumba)',
      shortLabel: 'Victoria Island',
      corridorTag: 'VI / Lekki',
      coordinates: [3.4219, 6.4302],
    },
    {
      id: 'lag-lekki',
      name: 'Lekki Phase 1 / Admiralty Gate',
      shortLabel: 'Lekki Phase 1',
      corridorTag: 'Lekki-Epe Expwy',
      coordinates: [3.4748, 6.4478],
    },
  ],
  edges: [
    {
      id: 'E-LAG-IKORODU',
      a: 'lag-ikeja',
      b: 'lag-oshodi',
      corridor: 'Mobolaji Bank Anthony / Oshodi',
      label: 'Ikeja to Oshodi Expwy',
      baseMinutes: 14,
    },
    {
      id: 'E-LAG-OWORO',
      a: 'lag-ikeja',
      b: 'lag-oworo',
      corridor: 'Oworonshoki Expressway',
      label: 'Ojota / Gbagada to Third Mainland',
      baseMinutes: 16,
    },
    {
      id: 'E-LAG-OSH-OWO',
      a: 'lag-oshodi',
      b: 'lag-oworo',
      corridor: 'Apapa-Oworonshoki Expwy',
      label: 'Gbagada / Anthony Link',
      baseMinutes: 13,
    },
    {
      id: 'E-LAG-3MB',
      a: 'lag-oworo',
      b: 'lag-cms',
      corridor: 'Third Mainland Bridge',
      label: 'Third Mainland Lagoon Span',
      baseMinutes: 12,
      midpoints: [[3.401, 6.505]],
    },
    {
      id: 'E-LAG-FUNSHO',
      a: 'lag-oshodi',
      b: 'lag-costain',
      corridor: 'Funsho Williams Ave',
      label: 'Western Avenue / Surulere',
      baseMinutes: 17,
    },
    {
      id: 'E-LAG-EKO',
      a: 'lag-costain',
      b: 'lag-cms',
      corridor: 'Eko Bridge',
      label: 'Ijora / Eko Bridge to Marina',
      baseMinutes: 11,
    },
    {
      id: 'E-LAG-FALOMO',
      a: 'lag-cms',
      b: 'lag-vi',
      corridor: 'Ahmadu Bello / Bonny Camp',
      label: 'Independence Bridge to VI',
      baseMinutes: 9,
    },
    {
      id: 'E-LAG-LEKKI',
      a: 'lag-vi',
      b: 'lag-lekki',
      corridor: 'Lekki-Epe Expressway',
      label: 'Lekki-Ikoyi / Admiralty Way',
      baseMinutes: 14,
    },
  ],
  routePresets: [
    {
      id: 'lag-vi',
      label: 'Ikeja -> Victoria Island',
      originId: 'lag-ikeja',
      destinationId: 'lag-vi',
    },
    {
      id: 'lag-lekki',
      label: 'Oshodi -> Lekki Phase 1',
      originId: 'lag-oshodi',
      destinationId: 'lag-lekki',
    },
  ],
  corridorPresets: [
    { corridor: 'Third Mainland Bridge', coordinates: [3.401, 6.505] },
    { corridor: 'Eko Bridge', coordinates: [3.377, 6.467] },
    { corridor: 'Funsho Williams Ave', coordinates: [3.364, 6.512] },
    { corridor: 'Lekki-Epe Expressway', coordinates: [3.448, 6.439] },
  ],
  accessibilityPresets: [
    {
      label: 'Mainland to Victoria Island',
      profile: 'passenger',
      prompt:
        'Can vehicles get from Ikeja to Victoria Island right now? Compare Third Mainland Bridge vs Eko Bridge accessibility.',
    },
    {
      label: 'EMS Route to Lekki',
      profile: 'emergency',
      prompt:
        'Evaluate emergency ambulance accessibility from Oshodi to Lekki Phase 1 avoiding bridge blockages.',
    },
  ],
  examplePromptPlaceholder:
    "Ask e.g. 'Is Third Mainland Bridge or Eko Bridge open for an ambulance or freight truck?'",
  dispatchTemplates: [
    {
      title: 'Flooded drainage pocket near Costain roundabout',
      type: 'hazard',
      severity: 'major',
      corridor: 'Funsho Williams Ave',
      locationName: 'Costain Flyover Approach',
      coordinates: [3.3688, 6.4792],
      lanesAffected: 1,
      totalLanes: 3,
      responderUnit: 'LASTMA Response Unit 5',
      estimatedClearanceMinutes: 30,
      description: 'Slow traffic through right lane following heavy squall.',
    },
  ],
  createIncidents: (nowMs = Date.now()): Incident[] => [
    {
      id: 'INC-LAG-501',
      title: 'Articulated tanker breakdown blocking Third Mainland southbound',
      type: 'closure',
      severity: 'critical',
      status: 'active',
      corridor: 'Third Mainland Bridge',
      locationName: 'Third Mainland Bridge · Unilag Waterfront Span',
      coordinates: [3.401, 6.505],
      lanesAffected: 3,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 10),
      updatedAt: minsAgo(nowMs, 4),
      estimatedClearanceMinutes: 60,
      responderUnit: 'LASTMA Heavy Rescue · LASEMA',
      description:
        'All Island-bound lanes halted for crane recovery; traffic diverted via Funsho Williams Ave and Eko Bridge.',
      verifiedReports: 19,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 10),
          message: 'Southbound carriageway closed at Oworonshoki inward',
          actor: 'LASTMA Control Room',
        },
      ],
    },
    {
      id: 'INC-LAG-502',
      title: 'Disabled commuter BRT bus cleared near Lekki Admiralty gate',
      type: 'hazard',
      severity: 'minor',
      status: 'responding',
      corridor: 'Lekki-Epe Expressway',
      locationName: 'Admiralty Circle · Lekki Phase 1',
      coordinates: [3.448, 6.439],
      lanesAffected: 1,
      totalLanes: 3,
      reportedAt: minsAgo(nowMs, 26),
      updatedAt: minsAgo(nowMs, 9),
      estimatedClearanceMinutes: 20,
      responderUnit: 'LASTMA Eti-Osa 3',
      description: 'Tow vehicle staging on service lane.',
      verifiedReports: 5,
      timeline: [
        {
          timestamp: minsAgo(nowMs, 26),
          message: 'Traffic control officers stationed at Admiralty junction',
          actor: 'LASTMA',
        },
      ],
    },
  ],
};

// San Francisco Bay Area region preserved with exact existing IDs/nodes/edges for test compatibility
import { createSeedIncidents as createBayAreaSeedIncidents, LIVE_DISPATCH_TEMPLATES as BAY_AREA_TEMPLATES, CORRIDOR_PRESETS as BAY_AREA_CORRIDOR_PRESETS } from './seedIncidents';

const BAY_AREA_REGION: RegionDefinition = {
  id: 'bay-area',
  name: 'San Francisco Bay Area',
  shortName: 'SF Bay Area, US',
  country: 'United States',
  center: [-122.365, 37.768],
  zoom: 10.6,
  defaultOriginId: 'sf-civic',
  defaultDestinationId: 'oakland-downtown',
  nodes: [
    {
      id: 'sf-civic',
      name: 'SF Civic Center (Market & Van Ness)',
      shortLabel: 'SF Civic Center',
      corridorTag: 'Market St / US-101',
      coordinates: [-122.4193, 37.7751],
    },
    {
      id: 'sf-embarcadero',
      name: 'SF Embarcadero & Bay Bridge West',
      shortLabel: 'Embarcadero',
      corridorTag: 'I-80 / Embarcadero',
      coordinates: [-122.3936, 37.7955],
    },
    {
      id: 'sf-presidio',
      name: 'Presidio / Golden Gate Approach',
      shortLabel: 'Presidio / GG',
      corridorTag: 'US-101 North',
      coordinates: [-122.4631, 37.8024],
    },
    {
      id: 'marin-sausalito',
      name: 'Marin / Sausalito',
      shortLabel: 'Sausalito',
      corridorTag: 'US-101 Marin',
      coordinates: [-122.4865, 37.8591],
    },
    {
      id: 'richmond-bridge',
      name: 'Richmond-San Rafael Bridge Corridor',
      shortLabel: 'Richmond Bridge',
      corridorTag: 'I-580',
      coordinates: [-122.4215, 37.9345],
    },
    {
      id: 'bay-bridge-yb',
      name: 'Yerba Buena Tunnel / Bay Bridge',
      shortLabel: 'Yerba Buena',
      corridorTag: 'I-80 Bridge',
      coordinates: [-122.3642, 37.8108],
    },
    {
      id: 'oakland-toll',
      name: 'Emeryville / Bay Bridge Maze',
      shortLabel: 'Emeryville I-80',
      corridorTag: 'I-80 / I-580',
      coordinates: [-122.2974, 37.8327],
    },
    {
      id: 'oakland-downtown',
      name: 'Downtown Oakland (I-880 / 7th St)',
      shortLabel: 'Oakland Downtown',
      corridorTag: 'I-880 / I-980',
      coordinates: [-122.2869, 37.8012],
    },
    {
      id: 'orinda-caldecott',
      name: 'Caldecott Tunnel / CA-24',
      shortLabel: 'Caldecott CA-24',
      corridorTag: 'CA-24',
      coordinates: [-122.2198, 37.8548],
    },
    {
      id: 'oakland-coliseum',
      name: 'Oakland Coliseum / Hegenberger',
      shortLabel: 'Oakland Coliseum',
      corridorTag: 'I-880 South',
      coordinates: [-122.2065, 37.7462],
    },
    {
      id: 'sf-potrero',
      name: 'US-101 Potrero / Cesar Chavez',
      shortLabel: 'Potrero 101',
      corridorTag: 'US-101',
      coordinates: [-122.4048, 37.7495],
    },
    {
      id: 'sf-alemany',
      name: 'I-280 Alemany Interchange',
      shortLabel: 'Alemany I-280',
      corridorTag: 'I-280',
      coordinates: [-122.4265, 37.7346],
    },
    {
      id: 'daly-city',
      name: 'Daly City (I-280 / John Daly)',
      shortLabel: 'Daly City',
      corridorTag: 'I-280',
      coordinates: [-122.4709, 37.7052],
    },
    {
      id: 'san-bruno-280',
      name: 'San Bruno I-280 Ridge',
      shortLabel: 'San Bruno 280',
      corridorTag: 'I-280',
      coordinates: [-122.4234, 37.6305],
    },
    {
      id: 'sfo-airport',
      name: 'SFO Airport / US-101 Connector',
      shortLabel: 'SFO US-101',
      corridorTag: 'US-101 South',
      coordinates: [-122.3921, 37.6213],
    },
    {
      id: 'san-mateo-bridge-w',
      name: 'San Mateo Bridge West (Foster City)',
      shortLabel: 'San Mateo Bridge W',
      corridorTag: 'CA-92 / US-101',
      coordinates: [-122.2755, 37.5681],
    },
    {
      id: 'san-mateo-bridge-e',
      name: 'San Mateo Bridge East (Hayward)',
      shortLabel: 'Hayward CA-92',
      corridorTag: 'CA-92 / I-880',
      coordinates: [-122.1562, 37.6245],
    },
  ],
  edges: [
    {
      id: 'E-MARKET',
      a: 'sf-civic',
      b: 'sf-embarcadero',
      corridor: 'Market St Corridor',
      label: 'Market St / SOMA Connector',
      baseMinutes: 8,
    },
    {
      id: 'E-101-GG-SOUTH',
      a: 'sf-civic',
      b: 'sf-presidio',
      corridor: 'US-101 Northbound',
      label: 'Van Ness / Lombard / Presidio Pkwy',
      baseMinutes: 11,
      midpoints: [[-122.4235, 37.7995]],
    },
    {
      id: 'E-GOLDEN-GATE',
      a: 'sf-presidio',
      b: 'marin-sausalito',
      corridor: 'US-101 Golden Gate',
      label: 'Golden Gate Bridge Span',
      baseMinutes: 10,
      midpoints: [[-122.4785, 37.8199]],
    },
    {
      id: 'E-580-RICHMOND',
      a: 'marin-sausalito',
      b: 'richmond-bridge',
      corridor: 'I-580 Eastbound',
      label: 'US-101 N / Richmond-San Rafael Bridge',
      baseMinutes: 16,
      midpoints: [
        [-122.502, 37.912],
        [-122.4445, 37.9355],
      ],
    },
    {
      id: 'E-80-EASTSHORE',
      a: 'richmond-bridge',
      b: 'oakland-toll',
      corridor: 'I-80 / I-580 Eastshore',
      label: 'I-580 / I-80 Eastshore Freeway',
      baseMinutes: 14,
      midpoints: [
        [-122.345, 37.921],
        [-122.311, 37.878],
      ],
    },
    {
      id: 'E-80-BAYBRIDGE-W',
      a: 'sf-embarcadero',
      b: 'bay-bridge-yb',
      corridor: 'I-80 Bay Bridge West',
      label: 'Bay Bridge West Suspension Span',
      baseMinutes: 6,
    },
    {
      id: 'E-80-BAYBRIDGE-E',
      a: 'bay-bridge-yb',
      b: 'oakland-toll',
      corridor: 'I-80 Bay Bridge East',
      label: 'Bay Bridge East Span & Toll Plaza',
      baseMinutes: 7,
    },
    {
      id: 'E-880-MAZE',
      a: 'oakland-toll',
      b: 'oakland-downtown',
      corridor: 'I-880 Northbound',
      label: 'MacArthur Maze / I-880 Oakland',
      baseMinutes: 6,
    },
    {
      id: 'E-24-EMERYVILLE',
      a: 'oakland-toll',
      b: 'orinda-caldecott',
      corridor: 'CA-24 East',
      label: 'I-580 / CA-24 Temescal Approach',
      baseMinutes: 10,
      midpoints: [[-122.261, 37.843]],
    },
    {
      id: 'E-24-DOWNTOWN',
      a: 'oakland-downtown',
      b: 'orinda-caldecott',
      corridor: 'CA-24 Westbound',
      label: 'I-980 / CA-24 Caldecott Corridor',
      baseMinutes: 11,
      midpoints: [[-122.256, 37.834]],
    },
    {
      id: 'E-880-NIMITZ',
      a: 'oakland-downtown',
      b: 'oakland-coliseum',
      corridor: 'I-880 Southbound',
      label: 'I-880 Nimitz Freeway',
      baseMinutes: 10,
    },
    {
      id: 'E-880-HAYWARD',
      a: 'oakland-coliseum',
      b: 'san-mateo-bridge-e',
      corridor: 'I-880 / CA-92',
      label: 'I-880 South to CA-92 Interchange',
      baseMinutes: 14,
    },
    {
      id: 'E-92-BRIDGE',
      a: 'san-mateo-bridge-w',
      b: 'san-mateo-bridge-e',
      corridor: 'CA-92 Eastbound',
      label: 'San Mateo-Hayward Bridge',
      baseMinutes: 11,
      midpoints: [[-122.216, 37.597]],
    },
    {
      id: 'E-101-POTRERO',
      a: 'sf-civic',
      b: 'sf-potrero',
      corridor: 'US-101 Southbound',
      label: 'US-101 Central Skyway / Hospital Curve',
      baseMinutes: 6,
      midpoints: [[-122.4041, 37.7642]],
    },
    {
      id: 'E-101-SFO',
      a: 'sf-potrero',
      b: 'sfo-airport',
      corridor: 'US-101 Bayshore',
      label: 'US-101 Bayshore Freeway',
      baseMinutes: 14,
      midpoints: [[-122.398, 37.685]],
    },
    {
      id: 'E-280-CITY',
      a: 'sf-potrero',
      b: 'sf-alemany',
      corridor: 'I-280 / US-101 Split',
      label: 'I-280 / US-101 Alemany Interchange',
      baseMinutes: 5,
    },
    {
      id: 'E-280-DALY',
      a: 'sf-alemany',
      b: 'daly-city',
      corridor: 'I-280 Southbound',
      label: 'I-280 Junipero Serra Freeway',
      baseMinutes: 8,
    },
    {
      id: 'E-280-RIDGE',
      a: 'daly-city',
      b: 'san-bruno-280',
      corridor: 'I-280 Peninsula',
      label: 'I-280 Peninsula Ridge',
      baseMinutes: 10,
    },
    {
      id: 'E-380-LINK',
      a: 'san-bruno-280',
      b: 'sfo-airport',
      corridor: 'I-380 Connector',
      label: 'I-380 Airport Connector',
      baseMinutes: 5,
    },
    {
      id: 'E-101-SM',
      a: 'sfo-airport',
      b: 'san-mateo-bridge-w',
      corridor: 'US-101 San Mateo',
      label: 'US-101 South to CA-92',
      baseMinutes: 10,
    },
    {
      id: 'E-280-SM',
      a: 'san-bruno-280',
      b: 'san-mateo-bridge-w',
      corridor: 'I-280 / CA-92',
      label: 'I-280 Crystal Springs & CA-92 East',
      baseMinutes: 13,
      midpoints: [[-122.362, 37.561]],
    },
    {
      id: 'E-ALEMANY-ARTERIAL',
      a: 'sf-civic',
      b: 'sf-alemany',
      corridor: 'Mission / San Jose Arterial',
      label: 'Mission St / Alemany Surface Bypass',
      baseMinutes: 14,
    },
  ],
  routePresets: [
    {
      id: 'sf-oakland',
      label: 'SF Civic Center -> Oakland Downtown',
      originId: 'sf-civic',
      destinationId: 'oakland-downtown',
    },
    {
      id: 'sf-orinda',
      label: 'Embarcadero -> Caldecott CA-24',
      originId: 'sf-embarcadero',
      destinationId: 'orinda-caldecott',
    },
    {
      id: 'sf-sfo',
      label: 'SF Civic Center -> SFO Airport',
      originId: 'sf-civic',
      destinationId: 'sfo-airport',
    },
    {
      id: 'oakland-sfo',
      label: 'Oakland Coliseum -> SFO Airport',
      originId: 'oakland-coliseum',
      destinationId: 'sfo-airport',
    },
  ],
  corridorPresets: BAY_AREA_CORRIDOR_PRESETS,
  accessibilityPresets: [
    {
      label: 'SF to East Bay Access',
      profile: 'passenger',
      prompt:
        'Analyze whether road access from SF Civic Center to Downtown Oakland is viable right now, which bridges are blocked, and the safest accessible corridor.',
    },
    {
      label: 'EMS Route to SFO',
      profile: 'emergency',
      prompt:
        'Evaluate emergency ambulance accessibility from downtown San Francisco to SFO Airport avoiding lane closures and major collisions.',
    },
    {
      label: 'Freight & Cargo Bridges',
      profile: 'freight',
      prompt:
        'Assess commercial freight truck accessibility across Bay Area bridges and major US-101 / I-880 corridors given current active incidents.',
    },
    {
      label: 'ADA / Paratransit Impact',
      profile: 'paratransit',
      prompt:
        'Check how current transit, signal, and curb-lane incidents impact paratransit and ADA shuttle accessibility in SF and Oakland.',
    },
  ],
  examplePromptPlaceholder:
    "Ask e.g. 'Can an ambulance reach SFO from downtown SF avoiding blocked ramps?'",
  dispatchTemplates: BAY_AREA_TEMPLATES,
  createIncidents: createBayAreaSeedIncidents,
};

export const GLOBAL_REGIONS: RegionDefinition[] = [
  LONDON_REGION,
  TOKYO_REGION,
  PARIS_REGION,
  LAGOS_REGION,
  BAY_AREA_REGION,
];

const REGION_MAP = new Map<RegionId, RegionDefinition>(
  GLOBAL_REGIONS.map((r) => [r.id, r]),
);

export function getRegionConfig(regionId?: string | null): RegionDefinition {
  if (regionId && REGION_MAP.has(regionId as RegionId)) {
    return REGION_MAP.get(regionId as RegionId)!;
  }
  return LONDON_REGION;
}

export function isValidRegionId(value: unknown): value is RegionId {
  return typeof value === 'string' && REGION_MAP.has(value as RegionId);
}
