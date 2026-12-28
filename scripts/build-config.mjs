import { writeFileSync } from 'node:fs';

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const ownerId = process.env.PORTFOLIO_OWNER_ID ?? '';

// Refuse to publish a secret key or a legacy service_role key.
const payload = key.split('.')[1];
const role = payload ? JSON.parse(Buffer.from(payload, 'base64url')).role : null;
if (key.startsWith('sb_secret_') || (role && role !== 'anon')) {
  console.error('SUPABASE_PUBLISHABLE_KEY is a secret key. Stopping.');
  process.exit(1);
}
writeFileSync(new URL('../public/js/config.js', import.meta.url),
  `export const config = ${JSON.stringify({ supabaseUrl, key, ownerId })};\n`);
