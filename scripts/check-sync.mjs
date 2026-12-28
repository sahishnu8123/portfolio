// Calls the real APIs without a database: node scripts/check-sync.mjs github NAME | ctftime TEAM_ID
import { github, ctftime } from '../supabase/functions/_shared/sync.js';
const [platform, id] = process.argv.slice(2);
const run = { github: () => github({ username: id }, { token: process.env.GITHUB_TOKEN }), ctftime: () => ctftime({ external_id: id }) }[platform];
if (!run || !id) throw new Error('Usage: check-sync.mjs github NAME | ctftime TEAM_ID');
const { snapshot, metrics, records } = await run();
console.log(JSON.stringify({ metrics, records, sample: { ...snapshot, repos: snapshot.repos?.slice(0, 3), results: snapshot.results?.slice(0, 3), activity: snapshot.activity?.slice(0, 3) } }, null, 2));
