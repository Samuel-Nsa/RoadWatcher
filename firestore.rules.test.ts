import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static and structural verification suite for RoadWatch Firestore rules
 * against the 12 adversarial "Dirty Dozen" security assertions in security_spec.md.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

describe('Firestore Security Rules — Dirty Dozen Invariant Checks', () => {
  it('enforces rules_version = 2 and default-deny catch-all', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /rules_version\s*=\s*'2'/);
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
  });

  it('requires email_verified == true for verified writes and admin email checks', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.ok(
      !rules.includes("request.auth.token.email ==") ||
        rules.includes('isVerified()'),
      'Email checks must always be gated by email_verified == true',
    );
  });

  it('blocks shadow fields with hasAll + hasOnly and action-based affectedKeys.hasOnly', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /data\.keys\(\)\.hasAll\(/);
    assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
    assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  });

  it('validates document IDs via isValidId and enforces temporal integrity via request.time', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /function isValidId\(id\)/);
    assert.match(rules, /request\.time/);
    assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
    assert.match(rules, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  });

  it('locks terminal cleared incidents and restricts list queries using resource.data', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /existing\(\)\.status\s*!=\s*'cleared'/);
    assert.match(rules, /allow list:\s*if.*resource\.data\.ownerId\s*==\s*request\.auth\.uid/);
  });

  it('prevents self-assigned admin roles in user profiles', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /incoming\(\)\.role\s*==\s*'operator'/);
  });
});
