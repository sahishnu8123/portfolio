import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { runSync } from '../_shared/sync.js';

const env = (name: string) => Deno.env.get(name) ?? '';
const cors = {
  'Access-Control-Allow-Origin': env('APP_URL'),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  const ownerId = env('PORTFOLIO_OWNER_ID');
  if (!ownerId) return reply(500, { error: 'PORTFOLIO_OWNER_ID is not set.' });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

  // Allowed: the scheduler with the shared secret, or the signed-in owner.
  const secret = env('SYNC_SECRET');
  const scheduled = secret.length >= 32 && req.headers.get('x-sync-secret') === secret;
  if (!scheduled) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    const { data } = await db.auth.getUser(token);
    if (data.user?.id !== ownerId) return reply(401, { error: 'Not allowed.' });
  }
  try {
    const { platform } = await req.json().catch(() => ({}));
    const results = await runSync({ db, ownerId, platform, trigger: scheduled ? 'scheduled' : 'manual',
      options: { github: { token: env('GITHUB_TOKEN') } } });
    return reply(200, { results });
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'Synchronization failed. See the function logs.' });
  }
});
