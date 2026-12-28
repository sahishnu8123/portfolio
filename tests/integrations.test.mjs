import test from 'node:test';
import assert from 'node:assert/strict';
import { connect, disconnect, listConnections, refresh } from '../public/js/services/integration-service.js';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const reply = (status, body) => async () => ({ status, ok: status === 200, json: async () => body });
const saved = (id) => listConnections().find((c) => c.adapter.id === id).connection;

test('GitHub success is saved with a sync time', async () => {
  await connect('github', { username: 'octocat' }, reply(200, { login: 'octocat', public_repos: 8 }));
  assert.ok(saved('github').lastSyncedAt);
});
test('failed sync keeps the earlier data', async () => {
  await assert.rejects(connect('github', { username: 'octocat' }, reply(403, {})), /limiting/);
  assert.equal(saved('github').note, '8 public repositories');
});
test('manual tracking makes no request and has no sync time', async () => {
  const fail = () => assert.fail('network used');
  await connect('tryhackme', { username: 'learner', note: '3 rooms' }, fail);
  assert.equal(saved('tryhackme').lastSyncedAt, null);
});
test('email addresses are rejected and disconnect removes data', async () => {
  await assert.rejects(connect('ctftime', { username: 'a@b.com' }));
  disconnect('github');
  assert.equal(saved('github'), null);
});
test('refresh updates stale data and skips fresh or disconnected accounts', async () => {
  const ok = reply(200, { login: 'octocat', public_repos: 9 });
  await connect('github', { username: 'octocat' }, ok);
  assert.equal(await refresh('github', ok), false);
  const data = JSON.parse(store.get('tcp.connections.v1'));
  data.github.lastSyncedAt = '2020-01-01T00:00:00Z';
  store.set('tcp.connections.v1', JSON.stringify(data));
  assert.equal(await refresh('github', ok), true);
  disconnect('github');
  assert.equal(await refresh('github', ok), false);
});
test('scheduled snapshot skips an empty username and never invents data', async () => {
  const { snapshot } = await import('../scripts/sync-github.mjs');
  assert.equal(await snapshot({ github: { username: '' } }), null);
  await assert.rejects(snapshot({ github: { username: 'octocat' } }, reply(500, {})));
});
