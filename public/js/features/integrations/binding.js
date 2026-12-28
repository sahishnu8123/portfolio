import { adapters } from '../../services/integrations/registry.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const https = (value) => (/^https:\/\/\S+$/.test(value ?? '') ? value : '');
const FIELDS = { username: 'Username', profileUrl: 'Public profile link', badgeUrl: 'Badge image link', note: 'Progress note' };
const fieldsFor = (id) => (id === 'github' ? ['username']
  : ['tryhackme', 'hackthebox'].includes(id) ? Object.keys(FIELDS) : ['username', 'profileUrl', 'note']);

async function card(adapter, account) {
  const item = el('li', {}, el('h2', {}, el('span', { className: 'mark', textContent: adapter.mark, ariaHidden: 'true' }), adapter.name));
  const say = (textContent, className = '') => item.append(el('p', { textContent, className }));
  const username = String(account.username ?? '').trim();
  if (!adapter.usernamePattern.test(username)) {
    say('Not linked yet', 'hint');
    return item;
  }
  say(username, 'state');
  let url = https(account.profileUrl);
  if (adapter.id === 'github') {
    url = `https://github.com/${encodeURIComponent(username)}`;
    try {
      const data = await adapter.connect({ username });
      say(data.note);
      say(`Fetched ${new Date(data.lastSyncedAt).toLocaleString()}`, 'hint');
    } catch (error) {
      const old = await fetch('data/github.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (old?.username?.toLowerCase() === username.toLowerCase()) {
        say(String(old.note));
        say(`Live request failed. Saved copy from ${new Date(old.lastSyncedAt).toLocaleString()}`, 'hint');
      } else say(error.message, 'hint');
    }
  } else {
    if (account.note) say(String(account.note));
    say('Updated by hand', 'hint');
    if (https(account.badgeUrl)) {
      item.append(el('img', { src: account.badgeUrl, alt: `${adapter.name} badge for ${username}`, referrerPolicy: 'no-referrer' }));
    }
  }
  if (url) item.append(el('a', { href: url, rel: 'noopener noreferrer', textContent: `View ${adapter.name} profile` }));
  return item;
}

export const binding = {
  path: '/binding',
  requiresAuth: false,
  async mount(root) {
    const status = root.querySelector('[data-status]');
    const form = root.querySelector('form');
    let accounts;
    try {
      const response = await fetch('data/accounts.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error();
      accounts = await response.json();
    } catch {
      status.textContent = 'Could not load data/accounts.json.';
      return;
    }
    status.textContent = 'Loading profiles…';
    const list = root.querySelector('[data-platforms]');
    list.replaceChildren(...await Promise.all(adapters.map((a) => card(a, accounts[a.id] ?? {}))));
    status.textContent = '';

    for (const adapter of adapters) {
      const group = el('fieldset', {}, el('legend', { textContent: adapter.name }));
      for (const key of fieldsFor(adapter.id)) {
        const input = el('input', { id: `${adapter.id}-${key}`, name: `${adapter.id}.${key}`, value: accounts[adapter.id]?.[key] ?? '' });
        group.append(el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: FIELDS[key] }), input));
      }
      form.querySelector('[data-fields]').append(group);
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const result = {};
      for (const [name, value] of new FormData(form)) {
        const [id, key] = name.split('.');
        (result[id] ??= {})[key] = value.trim();
      }
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const link = el('a', { href: URL.createObjectURL(blob), download: 'accounts.json' });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      status.textContent = 'Downloaded. Commit it as public/data/accounts.json to publish.';
    });
  }
};
