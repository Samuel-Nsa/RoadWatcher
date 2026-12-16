import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getRegionConfig } from '../data/regions.ts';
import { createSeedIncidents } from '../data/seedIncidents.ts';
import {
  buildRoadNetworkSnapshot,
  normalizeAccessibilityAnalysis,
  validateAccessibilityPromptPayload,
} from './accessibilityPrompt.ts';
import { computeEvasionRoute, evaluateRoadGraphEdges } from './roadGraph.ts';

describe('Road Accessibility LLM Prompter Utilities', () => {
  const seed = createSeedIncidents(new Date('2026-12-11T09:00:00Z').getTime());

  it('validates prompt length, vehicle profile, region node IDs, and history bounds', () => {
    const invalid = validateAccessibilityPromptPayload({ prompt: 'hi' });
    assert.equal(invalid.valid, false);

    const validBayArea = validateAccessibilityPromptPayload({
      prompt: '  Is Bay Bridge open for freight trucks?  ',
      vehicleProfile: 'freight',
      regionId: 'bay-area',
      originId: 'sf-civic',
      destinationId: 'unknown-node',
      history: [
        { role: 'user', text: 'First question' },
        { role: 'assistant', text: 'First answer' },
        { role: 'system', text: 'Should be ignored' },
      ],
    });
    assert.equal(validBayArea.valid, true);
    if (validBayArea.valid) {
      assert.equal(validBayArea.data.prompt, 'Is Bay Bridge open for freight trucks?');
      assert.equal(validBayArea.data.vehicleProfile, 'freight');
      assert.equal(validBayArea.data.regionId, 'bay-area');
      assert.equal(validBayArea.data.originId, 'sf-civic');
      assert.equal(validBayArea.data.destinationId, undefined);
      assert.equal(validBayArea.data.history.length, 2);
    }

    const validLondon = validateAccessibilityPromptPayload({
      prompt: 'Can EMS cross Limehouse Link to Canary Wharf?',
      vehicleProfile: 'emergency',
      regionId: 'london',
      originId: 'lon-city',
      destinationId: 'lon-canary',
    });
    assert.equal(validLondon.valid, true);
    if (validLondon.valid) {
      assert.equal(validLondon.data.regionId, 'london');
      assert.equal(validLondon.data.originId, 'lon-city');
      assert.equal(validLondon.data.destinationId, 'lon-canary');
    }
  });

  it('serializes live road graph edges, incidents, and evasion route into compact snapshot', () => {
    const edges = evaluateRoadGraphEdges(seed, 'bay-area');
    const route = computeEvasionRoute('sf-civic', 'oakland-downtown', seed, {
      regionId: 'bay-area',
    });
    const snapshot = buildRoadNetworkSnapshot(seed, edges, route, 'bay-area');

    assert.equal(snapshot.region.id, 'bay-area');
    assert.equal(snapshot.nodes.length, 17);
    assert.equal(snapshot.corridorSegments.length, 22);
    assert.ok(snapshot.activeIncidents.every((i) => i.status !== 'cleared'));
    assert.ok(snapshot.selectedGraphRoute);
    assert.equal(snapshot.selectedGraphRoute?.originId, 'sf-civic');
    assert.equal(snapshot.selectedGraphRoute?.destinationId, 'oakland-downtown');

    const london = getRegionConfig('london');
    const londonIncidents = london.createIncidents(new Date('2026-12-11T09:00:00Z').getTime());
    const londonEdges = evaluateRoadGraphEdges(londonIncidents, 'london');
    const londonRoute = computeEvasionRoute('lon-city', 'lon-canary', londonIncidents, {
      regionId: 'london',
    });
    const londonSnapshot = buildRoadNetworkSnapshot(
      londonIncidents,
      londonEdges,
      londonRoute,
      'london',
    );
    assert.equal(londonSnapshot.region.id, 'london');
    assert.equal(londonSnapshot.nodes.length, 10);
    assert.equal(londonSnapshot.selectedGraphRoute?.originId, 'lon-city');
  });

  it('normalizes model JSON output safely and discards invalid route node suggestions', () => {
    const normalized = normalizeAccessibilityAnalysis(
      {
        overallRating: 'restricted',
        accessibilityScore: 145,
        headline: 'Limehouse Link closed; divert via A11/A12',
        analysis: 'A1203 Limehouse Link is blocked by INC-LON-901.',
        recommendedDetour: 'Route north via A11 Mile End and A12 East Cross Route.',
        corridorAssessments: [
          { corridor: 'A1203 Limehouse Link', status: 'blocked', note: '2/2 lanes closed' },
          { corridor: 'A11 Mile End Rd', status: 'open', note: 'Normal flow' },
        ],
        precautions: ['Avoid overheight tunnels', 'Watch for Blackwall queues'],
        applyOriginId: 'lon-city',
        applyDestinationId: 'lon-canary',
      },
      {
        prompt: 'Can I reach Canary Wharf?',
        vehicleProfile: 'emergency',
        regionId: 'london',
        analyzedAt: '2026-12-11T09:05:00.000Z',
      },
    );

    assert.equal(normalized.overallRating, 'restricted');
    assert.equal(normalized.accessibilityScore, 100);
    assert.equal(normalized.corridorAssessments.length, 2);
    assert.equal(normalized.applyOriginId, 'lon-city');
    assert.equal(normalized.applyDestinationId, 'lon-canary');

    const badNodes = normalizeAccessibilityAnalysis(
      {
        overallRating: 'invalid',
        accessibilityScore: -10,
        applyOriginId: 'sf-civic',
        applyDestinationId: 'oakland-downtown',
      },
      { prompt: 'test', vehicleProfile: 'passenger', regionId: 'london' },
    );
    assert.equal(badNodes.overallRating, 'caution');
    assert.equal(badNodes.accessibilityScore, 0);
    assert.equal(badNodes.applyOriginId, undefined);
    assert.equal(badNodes.applyDestinationId, undefined);
  });
});
