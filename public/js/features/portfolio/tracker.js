import { el } from '../../components/el.js';
import { CATEGORIES, PLATFORMS, count, status as statusOf, streak } from '../../services/progress.js';

const when = (iso) => new Date(iso).toLocaleString();
const link = (href, text) => el('a', { href, textContent: text, rel: 'noopener noreferrer' });

const line = (textContent) => el('p', { textContent });
const list = (items) => el('ul', {}, ...items.map((textContent) => el('li', { textContent })));

// Shows only what the server stored.
function synced({ platform, snapshot, last_synced_at }) {
  if (platform !== 'github' && platform !== 'ctftime') return [line('Manually maintained')];
  if (!snapshot || !last_synced_at) return [line('Data not available')];
  const stamp = line(`Last successful sync: ${when(last_synced_at)}`);
  if (platform === 'github') {
    const { profile, repos, activity } = snapshot;
    return [line(`${profile.publicRepos} public repositories, ${profile.followers} followers. Ownership not verified.`),
      list(repos.slice(0, 6).map((r) => [r.name, r.language, r.description].filter(Boolean).join(' · '))),
      line(activity.length ? 'Recent public activity' : 'No recent public activity'),
      list(activity.slice(0, 5).map((a) => `${a.at.slice(0, 10)} ${a.type.replace(/Event$/, '')}: ${a.repo}`)), stamp];
  }
  const { team, rating, results } = snapshot;
  return [line(`Team: ${team.name}${rating?.rating_place ? `, rating place ${rating.rating_place}` : ''}. Source: ctftime.org`),
    line(results.length ? 'Team competition results' : 'No team results found'),
    list(results.slice(0, 10).map((r) => `${r.title} (${r.finish?.slice(0, 10) ?? r.year}): place ${r.place}, ${r.points} points`)), stamp];
}

export function showTracker(root, { achievements, connections, resume }) {
  const $ = (s) => root.querySelector(s);
  const totals = count(achievements, 'category');
  const stats = CATEGORIES.filter((c) => totals.has(c)).map((c) => [`${c} entries`, totals.get(c)]);
  const days = streak(achievements);
  if (days) stats.push(['Current streak (days)', days]);
  $('[data-stats]').replaceChildren(...stats.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  const labs = achievements.filter((a) => a.platform === 'portswigger' && a.category === 'Web security lab');
  $('[data-labs]').textContent = ['topic', 'difficulty'].map((key) => [...count(labs, key)].map(([k, v]) => `${k}: ${v}`).join(', '))
    .filter(Boolean).map((t, i) => `${i ? '' : 'PortSwigger labs. '}${t}`).join('. ');
  $('[data-timeline]').replaceChildren(...achievements.slice(0, 10).map((a) => el('li', {},
    el('h3', { textContent: a.name }),
    el('p', { textContent: [a.completed_on, PLATFORMS[a.platform], a.category, a.difficulty, a.source === 'public_profile' ? 'Manually entered, public link' : 'Manually entered'].filter(Boolean).join(', ') }),
    ...(a.description ? [el('p', { textContent: a.description })] : []),
    ...(a.evidence_url?.startsWith('https://') ? [link(a.evidence_url, 'View evidence')] : []))));

  $('[data-platforms]').replaceChildren(...connections.map((c) => {
    const card = el('li', {}, el('h3', { textContent: PLATFORMS[c.platform] }),
      el('p', { textContent: `${statusOf({ ...c, error_message: null })}: ${c.username}${c.team_name ? `, team ${c.team_name}` : ''}` }));
    if (c.profile_url?.startsWith('https://')) card.append(link(c.profile_url, 'View profile'));
    card.append(...synced(c));
    return card;
  }));
  $('[data-no-platforms]').hidden = connections.length > 0;
  if (resume) $('[data-resume]').replaceChildren(el('a', { className: 'button', href: resume, download: 'resume.pdf', textContent: 'Download resume' }));
}
