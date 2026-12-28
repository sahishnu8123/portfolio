import { getProfile } from '../../services/profile-service.js';
import { splitLinks } from '../../services/profile-validation.js';
import { showTracker } from './tracker.js';
import { getPortfolio } from '../../services/portfolio-service.js';

// Creates an element using textContent, so stored text is never parsed as HTML.
function el(tag, text, ...children) {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  node.append(...children);
  return node;
}

// Replaces the default hero text with the saved profile, if there is one.
async function showProfile(root) {
  const profile = await getProfile().catch(() => null);
  if (!profile) return;
  const set = (name, text) => document.querySelectorAll(`[data-${name}]`).forEach((n) => { n.textContent = text; });
  set('name', profile.fullName);
  set('title', profile.title);
  set('education', profile.education);
  set('about', profile.about);
  const portrait = root.querySelector('.portrait img');
  if (profile.photo) portrait.src = profile.photo;
  portrait.alt = profile.photo ? `Portrait of ${profile.fullName}` : 'Photo placeholder';

  const links = [['GitHub', profile.github], ['LinkedIn', profile.linkedin],
    ...splitLinks(profile.links).map((url) => [new URL(url).hostname, url])].filter(([, url]) => url);
  root.querySelector('[data-links-label]').hidden = !links.length;
  root.querySelector('[data-links]').replaceChildren(...links.map(([text, url]) => {
    const a = el('a', text);
    a.href = url;
    a.rel = 'noopener noreferrer';
    return el('div', null, a);
  }));
}

export const portfolio = {
  path: '/',
  requiresAuth: false,
  async mount(root) {
    showProfile(root); // Not awaited, so a slow profile does not hold back the dashboard.
    const data = await getPortfolio();
    const { projects, skills, status } = data;
    const empty = status === 'error' ? 'Progress data could not be loaded. Refresh to try again.' : 'No progress data available yet.';
    [['progress', data.achievements], ['skills', skills]].forEach(([id, items]) => {
      const note = root.querySelector(`#${id} .note`);
      note.textContent = empty;
      note.hidden = items.length > 0;
    });
    showTracker(root, data);
    const fill = (name, items) => root.querySelector(`[data-${name}]`).replaceChildren(...items);

    fill('projects', projects.map((p) => el('li', null, el('h3', p.name), el('p', p.summary))));
    fill('skills', skills.map(([name, value], i) => {
      const label = el('label', null, el('span', name), el('span', `${value}%`));
      const bar = el('progress', `${value}%`);
      bar.id = label.htmlFor = `skill-${i}`;
      bar.max = 100;
      bar.value = value;
      return el('li', null, label, bar);
    }));
    return () => ['projects', 'skills'].forEach((name) => fill(name, []));
  }
};
