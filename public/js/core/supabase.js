const LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
let backend;

async function load() {
  // Without config.js the site keeps working in local mode.
  const config = await import('../config.js').then((m) => m.config, () => null);
  if (!config?.supabaseUrl || !config.key) return null;
  const { createClient } = await import(LIBRARY);
  // The login session ends with the browser tab instead of persisting in localStorage.
  const db = createClient(config.supabaseUrl, config.key, { auth: { storage: window.sessionStorage } });
  return { db, ownerId: config.ownerId };
}

export async function getBackend() {
  backend ??= load();
  const loaded = await backend;
  if (!loaded) return null;
  const { data } = await loaded.db.auth.getSession();
  return { ...loaded, userId: data.session?.user.id ?? null };
}

export function unwrap({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}
