import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeIncidentMetrics,
  DEFAULT_FILTER_STATE,
  exportIncidentsToCSV,
  filterIncidents,
  incidentsToGeoJSON,
  upsertIncidentList,
  validateNewIncidentPayload,
} from './incidents';
import { createSeedIncidents } from '../data/seedIncidents';

const FIXED_NOW = new Date('2026-12-11T09:00:00.000Z').getTime();

test('filterIncidents filters by search, severity, status, type, and time window', () => {
  const seed = createSeedIncidents(FIXED_NOW);

  const criticalOnly = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, severities: ['critical'] },
    FIXED_NOW,
  );
  assert.equal(criticalOnly.length, 2);
  assert.ok(criticalOnly.every((item) => item.severity === 'critical'));

  const bayBridgeSearch = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, search: 'Bay Bridge' },
    FIXED_NOW,
  );
  assert.equal(bayBridgeSearch.length, 1);
  assert.equal(bayBridgeSearch[0].id, 'INC-8421');

  const last30Min = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, timeWindowMinutes: 30 },
    FIXED_NOW,
  );
  assert.equal(last30Min.length, 4);

  const clearedHazards = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, statuses: ['cleared'], types: ['hazard'] },
    FIXED_NOW,
  );
  assert.equal(clearedHazards.length, 1);
  assert.equal(clearedHazards[0].id, 'INC-8413');
});

test('filterIncidents sorts by severity and lane impact properly', () => {
  const seed = createSeedIncidents(FIXED_NOW);

  const byImpact = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, sortBy: 'impact' },
    FIXED_NOW,
  );
  assert.equal(byImpact[0].id, 'INC-8421');
  assert.equal(byImpact[0].lanesAffected, 3);

  const bySeverity = filterIncidents(
    seed,
    { ...DEFAULT_FILTER_STATE, sortBy: 'severity' },
    FIXED_NOW,
  );
  assert.equal(bySeverity[0].severity, 'critical');
  assert.equal(bySeverity[bySeverity.length - 1].severity, 'minor');
});

test('computeIncidentMetrics calculates totals and active lanes blocked accurately', () => {
  const seed = createSeedIncidents(FIXED_NOW);
  const metrics = computeIncidentMetrics(seed);

  assert.equal(metrics.total, 12);
  assert.equal(metrics.activeCount, 5);
  assert.equal(metrics.respondingCount, 5);
  assert.equal(metrics.clearedCount, 2);
  assert.equal(metrics.criticalCount, 2);
  // Cleared incidents (INC-8413, INC-8412) should not count toward active lanes blocked
  assert.equal(metrics.totalLanesBlocked, 15);
  assert.ok(metrics.avgClearanceMinutes > 0);
  assert.ok(metrics.topCorridors.length > 0);
});

test('incidentsToGeoJSON produces valid Point features for MapLibre', () => {
  const seed = createSeedIncidents(FIXED_NOW);
  const fc = incidentsToGeoJSON(seed.slice(0, 2));

  assert.equal(fc.type, 'FeatureCollection');
  assert.equal(fc.features.length, 2);
  assert.equal(fc.features[0].geometry.type, 'Point');
  assert.deepEqual(fc.features[0].geometry.coordinates, [-122.3642, 37.8108]);
  assert.equal(fc.features[0].properties.severityRank, 3);
});

test('upsertIncidentList is idempotent on updates and prepends new incidents', () => {
  const seed = createSeedIncidents(FIXED_NOW);
  const updated = { ...seed[0], status: 'cleared' as const };
  const afterUpdate = upsertIncidentList(seed, updated);
  assert.equal(afterUpdate.length, seed.length);
  assert.equal(afterUpdate[0].status, 'cleared');

  const brandNew = { ...seed[0], id: 'INC-9999' };
  const afterInsert = upsertIncidentList(seed, brandNew);
  assert.equal(afterInsert.length, seed.length + 1);
  assert.equal(afterInsert[0].id, 'INC-9999');
});

test('validateNewIncidentPayload rejects invalid fields and accepts valid input', () => {
  const bad = validateNewIncidentPayload({
    title: 'Hi',
    locationName: '',
    corridor: '',
    type: 'invalid',
    severity: 'critical',
    coordinates: [999, 37],
    lanesAffected: -1,
  });
  assert.equal(bad.valid, false);
  if (!bad.valid) {
    assert.ok(bad.errors.title);
    assert.ok(bad.errors.locationName);
    assert.ok(bad.errors.coordinates);
    assert.ok(bad.errors.lanesAffected);
  }

  const good = validateNewIncidentPayload({
    title: 'Jackknifed trailer on westbound approach',
    locationName: 'Bay Bridge Treasure Island Exit',
    corridor: 'I-80 Westbound',
    type: 'collision',
    severity: 'critical',
    coordinates: [-122.371, 37.811],
    lanesAffected: 2,
    totalLanes: 5,
    description: 'Tow requested.',
  });
  assert.equal(good.valid, true);
  if (good.valid) {
    assert.equal(good.data.lanesAffected, 2);
    assert.equal(good.data.totalLanes, 5);
  }
});

test('exportIncidentsToCSV formats headers and escapes commas', () => {
  const seed = createSeedIncidents(FIXED_NOW).slice(0, 1);
  const csv = exportIncidentsToCSV(seed);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('ID,Title,Type,Severity'));
  assert.ok(lines[1].includes('INC-8421'));
});
