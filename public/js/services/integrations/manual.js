// Adapter for platforms tracked by hand. It makes no network requests.
export function manualAdapter({ id, name, mark }) {
  return {
    id, name, mark,
    mode: 'manual',
    usernamePattern: /^[\p{L}\p{N}_.\- ]{1,40}$/u,
    async connect({ username, note }) {
      return { username, note, updatedAt: new Date().toISOString(), lastSyncedAt: null };
    }
  };
}
