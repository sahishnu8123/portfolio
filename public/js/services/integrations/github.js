// GitHub's public REST API, without authentication. It shows public data for
// any username, so it does not prove that the account belongs to you.
export const github = {
  id: 'github',
  name: 'GitHub',
  mark: 'GH',
  mode: 'api',
  usernamePattern: /^[a-z\d][a-z\d-]{0,38}$/i,
  async connect({ username }, fetcher = fetch) {
    let response;
    try {
      response = await fetcher(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      throw new Error('Could not reach GitHub. Check your connection and try again.');
    }
    if (response.status === 404) throw new Error('GitHub has no user with that name.');
    if (response.status === 403 || response.status === 429) throw new Error('GitHub is limiting requests. Try again later.');
    if (!response.ok) throw new Error(`GitHub returned an error (${response.status}).`);
    const data = await response.json();
    if (typeof data.login !== 'string' || !Number.isInteger(data.public_repos)) {
      throw new Error('GitHub sent an unexpected response.');
    }
    const now = new Date().toISOString();
    return { username: data.login, note: `${data.public_repos} public repositories`, updatedAt: now, lastSyncedAt: now };
  }
};

export async function repositories(username, fetcher = fetch) {
  const response = await fetcher(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=pushed&per_page=6`,
    { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(response.status === 403 || response.status === 429
    ? 'GitHub is limiting requests. Try again later.' : `GitHub returned an error (${response.status}).`);
  return response.json();
}
