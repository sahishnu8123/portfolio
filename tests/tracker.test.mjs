import test from 'node:test';
import assert from 'node:assert/strict';
import { status, streak } from '../public/js/services/progress.js';

test('streak counts consecutive days and ends after a gap', () => {
  const days = ['2026-03-09', '2026-03-08', '2026-03-08', '2026-03-06'].map((completed_on) => ({ completed_on }));
  assert.equal(streak(days, new Date('2026-03-10T12:00:00Z')), 2);
  assert.equal(streak(days, new Date('2026-03-12T12:00:00Z')), 0);
});
test('status never calls manual tracking connected', () => {
  assert.equal(status({ platform: 'tryhackme', last_synced_at: 'x' }), 'Manual Tracking');
  assert.equal(status(null), 'Unavailable');
});
