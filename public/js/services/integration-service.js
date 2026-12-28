import { adapters } from './integrations/registry.js';

// Usernames and public figures only. Never store passwords or tokens here.
const KEY = 'tcp.connections.v1';

// Throws if saved data is unreadable, so that it is not silently overwritten.
function read() {
  const data = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid saved data');
  return data;
}
const write = (data) => localStorage.setItem(KEY, JSON.stringify(data));

export function listConnections() {
  const data = read();
  return adapters.map((adapter) => ({ adapter, connection: data[adapter.id] ?? null }));
}

// Also used to sync or update an existing connection.
export async function connect(id, input, fetcher) {
  const adapter = adapters.find((a) => a.id === id);
  if (!adapter) throw new Error('Unknown platform.');
  const username = String(input.username ?? '').trim();
  const note = String(input.note ?? '').trim().slice(0, 120);
  if (!adapter.usernamePattern.test(username)) throw new Error('Enter a valid username, not an email or password.');
  const existed = Boolean(read()[id]);
  const connection = await adapter.connect({ username, note }, fetcher);
  if (existed && !read()[id]) return null; // Disconnected while waiting.
  write({ ...read(), [id]: connection });
  return connection;
}

export const REFRESH_MS = 5 * 60 * 1000;

// Re-fetches a linked automated account once its data is stale.
// Resolves to true only if newer data was saved.
export async function refresh(id, fetcher) {
  const adapter = adapters.find((a) => a.id === id && a.mode === 'api');
  const current = adapter && read()[id];
  if (!current || Date.now() - Date.parse(current.lastSyncedAt) < REFRESH_MS) return false;
  if (!adapter.usernamePattern.test(current.username)) return false;
  const next = await adapter.connect({ username: current.username }, fetcher);
  // The account may have been disconnected or changed while we were waiting.
  if (read()[id]?.username !== current.username) return false;
  write({ ...read(), [id]: next });
  return true;
}

export function disconnect(id) {
  const data = read();
  delete data[id];
  write(data);
}
