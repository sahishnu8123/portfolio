// All external responses and the database here are MOCKS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getJson, ctftime, runSync } from '../supabase/functions/_shared/sync.js';

const res = (status, body, headers = {}) => ({ ok: status === 200, status, headers: new Headers(headers), json: async () => body });

test('retries 5xx but not rate limits', async () => {
  let calls = 0;
  assert.deepEqual(await getJson('https://x.test', { delay: 0, fetcher: async () => res(++calls < 3 ? 502 : 200, { ok: 1 }) }), { ok: 1 });
  calls = 0;
  await assert.rejects(getJson('https://x.test', { fetcher: async () => (calls++, res(403, {}, { 'x-ratelimit-remaining': '0' })) }), /Rate limited/);
  assert.equal(calls, 1);
});
test('CTFtime keeps only the team results and rejects odd shapes', async () => {
  const fetcher = async (url) => res(200, url.includes('/teams/') ? { id: 7, name: 'T', rating: [{ 2026: { rating_place: 4 } }] }
    : url.includes('/results/2026') ? { 5: { title: 'A', scores: [{ team_id: 7, place: 2, points: '10.5' }] }, 6: { title: 'B', scores: [] } }
    : url.includes('/results/') ? {} : { finish: '2026-02-01', format: 'Jeopardy' });
  const data = await ctftime({ external_id: '7' }, { fetcher, now: new Date('2026-06-01') });
  assert.equal(data.records, 1);
  assert.equal(data.metrics.team_rating_place, 4);
  await assert.rejects(ctftime({ external_id: '7' }, { fetcher: async () => res(200, []) }), /Unexpected/);
});
test('a failed sync keeps old data, logs it, and a claimed row is skipped', async () => {
  const writes = [];
  const fake = (claim) => ({ from: (table) => {
    let op = 'select', value;
    const q = { select: () => q, eq: () => q, in: () => q, or: () => q,
      update: (v) => (op = 'update', value = v, q), insert: (v) => (op = 'insert', value = v, q), upsert: (v) => (op = 'upsert', value = v, q),
      then: (ok, no) => { if (op !== 'select') writes.push({ table, value });
        const data = op === 'select' ? [{ platform: 'github', username: 'a' }] : claim ? [{}] : [];
        return Promise.resolve({ data, error: null }).then(ok, no); } };
    return q;
  } });
  const adapters = { github: async () => { throw new Error('boom'); } };
  const [failed] = await runSync({ db: fake(true), ownerId: 'o', trigger: 'scheduled', adapters });
  assert.equal(failed.succeeded, false);
  assert.ok(!writes.some((w) => w.value.snapshot !== undefined || w.value.last_synced_at));
  assert.ok(writes.some((w) => w.table === 'sync_history' && w.value.message === 'boom'));
  assert.equal((await runSync({ db: fake(false), ownerId: 'o', adapters }))[0].skipped, true);
});
