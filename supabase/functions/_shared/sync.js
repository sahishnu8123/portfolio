const UA = 'theeban-portfolio-sync';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Retries network and 5xx failures. Never retries a rate limit.
export async function getJson(url, { fetcher = fetch, headers = {}, delay = 1000, missing } = {}) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetcher(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(20000) });
    } catch {
      res = null;
    }
    if (res?.ok) return res.json();
    if (res?.status === 404 && missing !== undefined) return missing;
    if (res && (res.status === 429 || (res.status === 403 && res.headers?.get('x-ratelimit-remaining') === '0'))) {
      const reset = Number(res.headers?.get('x-ratelimit-reset'));
      throw new Error(`Rate limited${reset ? ` until ${new Date(reset * 1000).toISOString()}` : ''}.`);
    }
    if ((res && res.status < 500) || attempt === 3) {
      throw new Error(`${new URL(url).hostname} ${res ? `returned ${res.status}` : 'could not be reached'}.`);
    }
    await wait(delay * attempt);
  }
}
const expect = (ok, what) => { if (!ok) throw new Error(`Unexpected ${what} response.`); };

export async function github({ username }, { token, ...options } = {}) {
  expect(/^[a-z\d][a-z\d-]{0,38}$/i.test(username), 'username');
  const headers = { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const get = (path) => getJson(`https://api.github.com/users/${username}${path}`, { ...options, headers });
  const user = await get('');
  expect(typeof user.login === 'string' && Number.isInteger(user.public_repos), 'GitHub profile');
  const repos = [];
  for (let page = 1; page <= 5; page++) {
    const list = await get(`/repos?type=owner&sort=pushed&per_page=100&page=${page}`);
    expect(Array.isArray(list), 'GitHub repository');
    repos.push(...list);
    if (list.length < 100) break;
  }
  const events = await get('/events/public?per_page=100');
  expect(Array.isArray(events), 'GitHub activity');
  return {
    snapshot: {
      profile: { login: user.login, name: user.name, bio: user.bio, publicRepos: user.public_repos, followers: user.followers },
      repos: repos.filter((r) => !r.private).map((r) => ({ name: r.name, description: r.description, language: r.language,
        stars: r.stargazers_count, fork: r.fork, pushedAt: r.pushed_at })),
      activity: events.slice(0, 20).map((e) => ({ type: e.type, repo: e.repo?.name, at: e.created_at }))
    },
    metrics: { public_repos: user.public_repos, followers: user.followers },
    records: repos.length + Math.min(events.length, 20)
  };
}

// Team data only: the CTFtime API has no endpoint for one person's participation.
export async function ctftime({ external_id: id, snapshot }, { now = new Date(), ...options } = {}) {
  expect(/^\d{1,10}$/.test(id ?? ''), 'team ID (set the CTFtime team ID in the dashboard)');
  const base = 'https://ctftime.org/api/v1';
  const team = await getJson(`${base}/teams/${id}/`, options);
  expect(String(team.id) === id && typeof team.name === 'string', 'CTFtime team');
  const year = now.getUTCFullYear();
  const ratings = Object.assign({}, ...[team.rating].flat());
  const known = new Map((snapshot?.results ?? []).map((r) => [r.eventId, r]));
  let lookups = 0;
  for (const y of [year - 1, year]) {
    const events = await getJson(`${base}/results/${y}/`, { ...options, missing: {} });
    expect(events && typeof events === 'object' && !Array.isArray(events), 'CTFtime results');
    for (const [eventId, event] of Object.entries(events)) {
      expect(Array.isArray(event.scores), 'CTFtime results');
      const score = event.scores.find((s) => String(s.team_id) === id);
      if (!score) continue;
      const row = { ...known.get(eventId), eventId, year: y, title: String(event.title), place: Number(score.place), points: Number(score.points) };
      // Event dates come from the events endpoint; capped to stay polite.
      if (!row.finish && lookups++ < 30) {
        const detail = await getJson(`${base}/events/${Number(eventId)}/`, { ...options, missing: {} });
        row.finish = detail.finish ?? null;
        row.format = detail.format ?? null;
      }
      known.set(eventId, row);
    }
  }
  const results = [...known.values()].sort((a, b) => b.year - a.year || String(b.finish).localeCompare(String(a.finish)));
  const rating = ratings[year] ?? null;
  return {
    snapshot: { team: { id, name: team.name, country: team.country ?? null }, rating, results },
    metrics: { team_events_with_results: results.length, ...(rating?.rating_place > 0 ? { team_rating_place: rating.rating_place } : {}) },
    records: results.length
  };
}

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function runSync({ db, ownerId, platform, trigger, adapters = { github, ctftime }, options = {}, now = new Date() }) {
  const wanted = platform ? [platform].filter((p) => Object.hasOwn(adapters, p)) : Object.keys(adapters);
  const rows = must(await db.from('platform_connections').select().eq('user_id', ownerId).in('platform', wanted));
  const results = [];
  for (const row of rows) {
    const mine = (query) => query.eq('user_id', ownerId).eq('platform', row.platform);
    // Claim the row, so overlapping or repeated requests run once a minute at most.
    const cutoff = new Date(now - 60000).toISOString();
    const claimed = must(await mine(db.from('platform_connections').update({ last_attempted_at: now.toISOString() }))
      .or(`last_attempted_at.is.null,last_attempted_at.lt.${cutoff}`).select());
    if (!claimed.length) { results.push({ platform: row.platform, skipped: true }); continue; }
    let records = 0;
    let message = null;
    try {
      const data = await adapters[row.platform](row, { ...options[row.platform], now });
      must(await mine(db.from('platform_connections').update({ snapshot: data.snapshot, method: 'public_api',
        last_synced_at: now.toISOString(), error_message: null })).eq('username', row.username));
      must(await db.from('progress_records').upsert(Object.entries(data.metrics).filter(([, v]) => Number.isFinite(v))
        .map(([metric, value]) => ({ user_id: ownerId, platform: row.platform, metric, value,
          recorded_on: now.toISOString().slice(0, 10), is_published: row.is_published })),
        { onConflict: 'user_id,platform,metric,recorded_on' }));
      records = data.records;
    } catch (error) {
      message = String(error.message).slice(0, 300);
      must(await mine(db.from('platform_connections').update({ error_message: message })));
    }
    must(await db.from('sync_history').insert({ user_id: ownerId, platform: row.platform, succeeded: !message, message, records, trigger }));
    results.push({ platform: row.platform, succeeded: !message, message, records });
  }
  return results;
}
