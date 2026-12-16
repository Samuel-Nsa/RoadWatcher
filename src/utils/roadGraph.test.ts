import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getRegionConfig } from '../data/regions.ts';
import { createSeedIncidents } from '../data/seedIncidents.ts';
import {
  computeEvasionRoute,
  evaluateRoadGraphEdges,
  roadGraphToGeoJSON,
} from './roadGraph.ts';

describe('RoadWatch Graph Theory Incident Evasion Engine', () => {
  const seed = createSeedIncidents(new Date('2026-12-11T09:00:00Z').getTime());

  it('marks edges intersecting active critical incidents as blocked', () => {
    const evaluated = evaluateRoadGraphEdges(seed, 'bay-area');
    const bayBridge = evaluated.find((e) => e.id === 'E-80-BAYBRIDGE-E:FWD');
    assert.ok(bayBridge, 'Bay Bridge East edge should exist');
    assert.equal(bayBridge.condition, 'blocked');
    assert.equal(bayBridge.passable, false);
  });

  it('routes SF Civic Center to Oakland Downtown around blocked Bay Bridge via accessible detour', () => {
    const result = computeEvasionRoute('sf-civic', 'oakland-downtown', seed, {
      avoidBlocked: true,
      regionId: 'bay-area',
    });
    assert.ok(result, 'Route should be computed');
    assert.equal(result.accessible, true);
    assert.equal(result.detourActive, true);
    assert.ok(
      !result.routeEdgeIds.includes('E-80-BAYBRIDGE-E:FWD'),
      'Optimal detour must avoid blocked Bay Bridge East span',
    );
    assert.ok(
      result.evadedIncidents.some((inc) => inc.id === 'INC-8421'),
      'Should record INC-8421 (Bay Bridge) as evaded',
    );
    assert.ok(result.routeCoordinates.length >= 4);
  });

  it('takes direct Bay Bridge route once I-80 and I-880 incidents are cleared', () => {
    const clearedSeed = seed.map((inc) =>
      inc.corridor.includes('I-80') || inc.corridor.includes('I-880')
        ? { ...inc, status: 'cleared' as const }
        : inc,
    );
    const result = computeEvasionRoute('sf-civic', 'oakland-downtown', clearedSeed, {
      regionId: 'bay-area',
    });
    assert.ok(result);
    assert.equal(result.detourActive, false);
    assert.ok(result.routeEdgeIds.includes('E-80-BAYBRIDGE-E:FWD'));
    assert.equal(result.evadedIncidents.length, 0);
  });

  it('evades US-101 Southbound overturned truck (INC-8420) via I-280 / I-380 to SFO', () => {
    const result = computeEvasionRoute('sf-civic', 'sfo-airport', seed, {
      regionId: 'bay-area',
    });
    assert.ok(result);
    assert.equal(result.accessible, true);
    assert.ok(
      !result.routeEdgeIds.includes('E-101-SFO:FWD'),
      'Should evade US-101 Bayshore segment near Cesar Chavez',
    );
    assert.ok(
      result.routeEdgeIds.includes('E-380-LINK:FWD'),
      'Should use I-280 -> I-380 connector to reach SFO cleanly',
    );
  });

  it('builds valid GeoJSON FeatureCollections for MapLibre rendering', () => {
    const edges = evaluateRoadGraphEdges(seed, 'bay-area');
    const route = computeEvasionRoute('sf-civic', 'oakland-downtown', seed, {
      regionId: 'bay-area',
    });
    const gj = roadGraphToGeoJSON(edges, route);
    assert.ok(gj.network.features.length > 15);
    assert.ok(gj.routes.features.length >= 1);
    assert.equal(gj.endpoints.features.length, 2);
  });

  it('evades blocked Limehouse Link tunnel in London UK via A11/A12 accessible detour', () => {
    const london = getRegionConfig('london');
    const londonIncidents = london.createIncidents(new Date('2026-12-11T09:00:00Z').getTime());
    const result = computeEvasionRoute('lon-city', 'lon-canary', londonIncidents, {
      avoidBlocked: true,
      regionId: 'london',
    });
    assert.ok(result);
    assert.equal(result.regionId, 'london');
    assert.equal(result.accessible, true);
    assert.equal(result.detourActive, true);
    assert.ok(!result.routeEdgeIds.includes('E-LON-LIMEHOUSE:FWD'));
    assert.ok(result.evadedIncidents.some((inc) => inc.id === 'INC-LON-901'));
  });

  it('evades blocked Third Mainland Bridge in Lagos NG via Funsho Williams & Eko Bridge', () => {
    const lagos = getRegionConfig('lagos');
    const lagosIncidents = lagos.createIncidents(new Date('2026-12-11T09:00:00Z').getTime());
    const result = computeEvasionRoute('lag-ikeja', 'lag-vi', lagosIncidents, {
      avoidBlocked: true,
      regionId: 'lagos',
    });
    assert.ok(result);
    assert.equal(result.regionId, 'lagos');
    assert.equal(result.accessible, true);
    assert.equal(result.detourActive, true);
    assert.ok(!result.routeEdgeIds.includes('E-LAG-3MB:FWD'));
    assert.ok(result.routeEdgeIds.includes('E-LAG-EKO:FWD'));
    assert.ok(result.evadedIncidents.some((inc) => inc.id === 'INC-LAG-501'));
  });

  it('evades blocked Rainbow Bridge in Tokyo JP via Route 9 Fukagawa & Bayshore Wangan-sen', () => {
    const tokyo = getRegionConfig('tokyo');
    const tokyoIncidents = tokyo.createIncidents(new Date('2026-12-11T09:00:00Z').getTime());
    const result = computeEvasionRoute('tok-nihonbashi', 'tok-odaiba', tokyoIncidents, {
      avoidBlocked: true,
      regionId: 'tokyo',
    });
    assert.ok(result);
    assert.equal(result.regionId, 'tokyo');
    assert.equal(result.accessible, true);
    assert.equal(result.detourActive, true);
    assert.ok(!result.routeEdgeIds.includes('E-TOK-RAINBOW:FWD'));
    assert.ok(result.routeEdgeIds.includes('E-TOK-WANGAN-E:FWD'));
    assert.ok(result.evadedIncidents.some((inc) => inc.id === 'INC-TOK-301'));
  });
});
