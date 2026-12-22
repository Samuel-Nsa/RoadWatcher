import assert from 'node:assert/strict';
import test from 'node:test';
import type { Incident } from '../types/incident';
import {
  buildDispatchPayload,
  formatDispatchBrief,
  getEmergencyDirectory,
  getRecommendedServiceCategory,
  inferRegionFromIncidentId,
} from './emergencyServices';

const SAMPLE_INCIDENT: Incident = {
  id: 'INC-LON-901',
  title: 'Multi-vehicle collision blocking Limehouse Link eastbound bore',
  type: 'collision',
  severity: 'critical',
  status: 'active',
  corridor: 'A1203 Limehouse Link',
  locationName: 'Tower Hamlets · Eastbound Tunnel Portal',
  coordinates: [-0.0434, 51.5094],
  lanesAffected: 2,
  totalLanes: 2,
  reportedAt: '2026-04-06T09:00:00.000Z',
  updatedAt: '2026-04-06T09:05:00.000Z',
  estimatedClearanceMinutes: 35,
  responderUnit: null,
  description: 'Two-car collision inside eastbound bore with recovery requested.',
  verifiedReports: 5,
  timeline: [],
};

test('inferRegionFromIncidentId resolves all five global region prefixes', () => {
  assert.equal(inferRegionFromIncidentId('INC-LON-901'), 'london');
  assert.equal(inferRegionFromIncidentId('INC-TOK-102'), 'tokyo');
  assert.equal(inferRegionFromIncidentId('INC-PAR-203'), 'paris');
  assert.equal(inferRegionFromIncidentId('INC-LAG-304'), 'lagos');
  assert.equal(inferRegionFromIncidentId('INC-SF-405'), 'bay-area');
});

test('getEmergencyDirectory returns accurate local numbers per region', () => {
  const london = getEmergencyDirectory('london');
  assert.equal(london.primaryNumber, '999');
  assert.equal(london.agencies.length, 4);

  const tokyo = getEmergencyDirectory('tokyo');
  assert.equal(tokyo.primaryNumber, '110');
  assert.equal(tokyo.agencies.find((a) => a.category === 'fire')?.phoneDisplay, '119');
  assert.equal(tokyo.agencies.find((a) => a.category === 'highway')?.phoneDisplay, '#9910');

  const paris = getEmergencyDirectory('paris');
  assert.equal(paris.primaryNumber, '112');
  assert.equal(paris.agencies.find((a) => a.category === 'ems')?.phoneDisplay, '15');

  const lagos = getEmergencyDirectory('lagos');
  assert.equal(lagos.agencies.find((a) => a.category === 'fire')?.phoneDisplay, '767');
  assert.equal(lagos.agencies.find((a) => a.category === 'highway')?.phoneDisplay, '122');

  const bayArea = getEmergencyDirectory('bay-area');
  assert.equal(bayArea.primaryNumber, '911');
  assert.equal(bayArea.agencies.find((a) => a.category === 'highway')?.phoneDisplay, '511');
});

test('getRecommendedServiceCategory prioritizes matching emergency discipline', () => {
  assert.equal(getRecommendedServiceCategory('vehicle_fire'), 'fire');
  assert.equal(getRecommendedServiceCategory('medical'), 'ems');
  assert.equal(getRecommendedServiceCategory('collision'), 'police');
  assert.equal(getRecommendedServiceCategory('hazard'), 'highway');
  assert.equal(getRecommendedServiceCategory('closure'), 'highway');
});

test('buildDispatchPayload promotes active incidents to responding and includes agency note', () => {
  const tokyo = getEmergencyDirectory('tokyo');
  const fireAgency = tokyo.agencies.find((a) => a.category === 'fire')!;

  const activePayload = buildDispatchPayload(SAMPLE_INCIDENT, fireAgency);
  assert.equal(activePayload.status, 'responding');
  assert.match(activePayload.responderUnit, /TFD Rescue Engine/);
  assert.match(activePayload.note, /Tokyo Fire Dept\. \(119\)/);

  const respondingIncident: Incident = { ...SAMPLE_INCIDENT, status: 'responding' };
  const respondingPayload = buildDispatchPayload(respondingIncident, fireAgency);
  assert.equal(respondingPayload.status, undefined);
});

test('formatDispatchBrief produces concise CAD relay string with coordinates', () => {
  const london = getEmergencyDirectory('london');
  const brief = formatDispatchBrief(SAMPLE_INCIDENT, london);
  assert.match(brief, /INC-LON-901/);
  assert.match(brief, /51\.50940, -0\.04340/);
  assert.match(brief, /2\/2 lanes blocked/);
  assert.match(brief, /UK 999/);
});
