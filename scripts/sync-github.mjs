// Saves a snapshot of public GitHub data for the deployed site. Needs no secrets.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { github } from '../public/js/services/integrations/github.js';

export async function snapshot(accounts, fetcher) {
  const username = String(accounts?.github?.username ?? '').trim();
  return github.usernamePattern.test(username) ? github.connect({ username }, fetcher) : null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = (name) => new URL(`../public/data/${name}`, import.meta.url);
  try {
    const data = await snapshot(JSON.parse(readFileSync(file('accounts.json'), 'utf8')));
    if (data) writeFileSync(file('github.json'), JSON.stringify(data));
    console.log(data ? 'GitHub snapshot saved.' : 'No GitHub username set; nothing to sync.');
  } catch (error) {
    // A failed sync must not block deployment, and no data is made up.
    console.warn(`GitHub sync failed: ${error.message}`);
  }
}
