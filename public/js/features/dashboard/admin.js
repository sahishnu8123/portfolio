import { el } from '../../components/el.js';
import { getBackend, unwrap } from '../../core/supabase.js';
import { CATEGORIES, PLATFORMS, count, status, streak } from '../../services/progress.js';

const published = ['is_published', 'Show publicly', 'checkbox'];
// [column, label, type or options, required]
const TABLES = {
  achievements: ['Achievements', 'name', [['platform', 'Platform', PLATFORMS, 1], ['name', 'Achievement name', 'text', 1],
    ['category', 'Category', CATEGORIES, 1], ['completed_on', 'Completion date', 'date', 1],
    ['difficulty', 'Difficulty', ['', 'Easy', 'Medium', 'Hard', 'Insane', 'Apprentice', 'Practitioner', 'Expert']],
    ['topic', 'Topic', 'text'], ['description', 'Description', 'textarea'],
    ['source', 'Source', { manual: 'Manually entered', public_profile: 'Manual, with public link' }, 1],
    ['evidence_url', 'Evidence link', 'url'], published]],
  platform_connections: ['Platforms', 'platform', [['platform', 'Platform', PLATFORMS, 1], ['username', 'Username', 'text', 1],
    ['profile_url', 'Public profile URL', 'url'], ['team_name', 'Team (CTFtime)', 'text'], ['external_id', 'CTFtime team ID (number)', 'text'], published]],
  projects: ['Projects', 'name', [['name', 'Name', 'text', 1], ['summary', 'Summary', 'textarea'], ['position', 'Order', 'number', 1], published]],
  skills: ['Skills', 'name', [['name', 'Skill', 'text', 1], ['level', 'Self-assessed level (0 to 100)', 'number', 1], published]]
};

export const admin = {
  path: '/admin',
  requiresAuth: true,
  async mount(root) {
    const say = (text) => { root.querySelector('[data-status]').textContent = text; };
    const backend = await getBackend().catch(() => null);
    // The page file is public on static hosting; Row Level Security protects the data.
    if (!backend?.userId || backend.userId !== backend.ownerId) return say('Sign in as the owner on the Account page to use the dashboard.');
    const { db, userId } = backend;
    const body = root.querySelector('[data-admin]');
    body.hidden = false;
    const mine = async (table) => unwrap(await db.from(table).select().eq('user_id', userId));
    const run = async (task, done) => {
      try { await task(); await render(); say(done); } catch (error) { say(error.message); }
    };

    function editor(table, row) {
      const [, , fields] = TABLES[table];
      const form = el('form', { className: 'narrow' });
      for (const [name, label, type, required] of fields) {
        const id = `${table}-${name}`;
        let input;
        if (typeof type === 'object') {
          const options = Array.isArray(type) ? type.map((v) => [v, v || 'Not set']) : Object.entries(type);
          input = el('select', {}, ...options.map(([value, text]) => el('option', { value, textContent: text })));
        } else if (type === 'textarea') input = el('textarea', { rows: 3, maxLength: 1000 });
        else input = el('input', { type, maxLength: name === 'username' ? 40 : 500 });
        Object.assign(input, { id, name, required: Boolean(required) });
        if (type === 'url') input.pattern = 'https://.*';
        if (type === 'number') Object.assign(input, { min: 0, max: name === 'level' ? 100 : 999 });
        if (type === 'checkbox') input.checked = Boolean(row?.[name]);
        else if (row) input.value = row[name] ?? '';
        form.append(el('div', { className: 'field' }, el('label', { htmlFor: id, textContent: label }), input));
      }
      form.append(el('button', { className: 'button', textContent: row ? 'Save changes' : 'Add' }));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = {};
        for (const [name, , type] of fields) {
          const input = form.elements[name];
          data[name] = type === 'checkbox' ? input.checked : type === 'number' ? Number(input.value) : input.value.trim() || null;
        }
        if (data.source === 'public_profile' && !data.evidence_url) return say('Add an evidence link for this source.');
        if (table === 'projects') data.summary ??= '';
        if (data.platform === 'other' && table === 'platform_connections') return say('Choose a named platform.');
        run(async () => {
          const query = db.from(table);
          if (!row) unwrap(await query.insert(data));
          else if (table === 'platform_connections') unwrap(await query.update(data).eq('user_id', userId).eq('platform', row.platform));
          else unwrap(await query.update(data).eq('id', row.id));
        }, 'Saved.');
      });
      return form;
    }

    // The Edge Function fetches and stores the data; the browser only asks it to run.
    async function refresh(row) {
      say('Syncing…');
      const { data, error } = await db.functions.invoke('sync', { body: { platform: row.platform } });
      if (error) return say(`Sync request failed. ${error.message}`);
      const result = data.results[0];
      await render();
      say(!result ? 'Nothing to sync.' : result.skipped ? 'Synced moments ago. Try again in a minute.'
        : result.succeeded ? `Synced ${result.records} records.` : result.message);
    }

    function section(table, rows) {
      const [title, labelKey] = TABLES[table];
      const items = rows.map((row) => {
        const label = table === 'platform_connections'
          ? `${PLATFORMS[row.platform]}: ${status(row)}. Last sync: ${row.last_synced_at ? new Date(row.last_synced_at).toLocaleString() : 'never'}${row.error_message ? `. ${row.error_message}` : ''}`
          : `${row[labelKey]}${row.completed_on ? `, ${row.completed_on}` : ''}`;
        const remove = el('button', { type: 'button', className: 'button secondary', textContent: table === 'platform_connections' ? 'Disconnect' : 'Delete' });
        remove.addEventListener('click', () => {
          if (!confirm(`Delete ${row[labelKey]}?`)) return;
          run(async () => {
            const query = db.from(table).delete();
            unwrap(await (table === 'platform_connections' ? query.eq('user_id', userId).eq('platform', row.platform) : query.eq('id', row.id)));
          }, 'Deleted.');
        });
        const item = el('li', {}, el('details', {}, el('summary', { textContent: label }), editor(table, row)), remove);
        if (['github', 'ctftime'].includes(row.platform) && table === 'platform_connections') {
          const sync = el('button', { type: 'button', className: 'button', textContent: 'Refresh' });
          sync.addEventListener('click', () => refresh(row));
          item.append(sync);
        }
        return item;
      });
      return el('section', {}, el('h2', { textContent: title }),
        el('details', { id: `add-${table}` }, el('summary', { textContent: `Add to ${title.toLowerCase()}` }), editor(table)),
        rows.length ? el('ul', {}, ...items) : el('p', { textContent: 'Nothing added yet.' }));
    }

    async function render() {
      const names = Object.keys(TABLES);
      const data = await Promise.all(names.map(mine));
      const all = data[0].sort((a, b) => b.completed_on.localeCompare(a.completed_on));
      const totals = count(all, 'category');
      root.querySelector('[data-overview]').replaceChildren(...[...CATEGORIES.map((c) => [c, totals.get(c) ?? 0]), ['Streak in days', streak(all)]]
        .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
      root.querySelector('[data-tables]').replaceChildren(...names.map((n, i) => section(n, data[i])));
    }

    root.querySelector('#resume').addEventListener('change', (e) => {
      const [file] = e.target.files;
      e.target.value = '';
      if (!file) return;
      run(async () => {
        if (file.type !== 'application/pdf' || file.size > 5242880 || !(await file.slice(0, 5).text()).startsWith('%PDF-')) {
          throw new Error('Choose a PDF of 5 MB or less.');
        }
        const path = `${userId}/resume.pdf`;
        if (!unwrap(await db.from('profiles').select().eq('user_id', userId).maybeSingle())) throw new Error('Save your profile first.');
        unwrap(await db.storage.from('resumes').upload(path, file, { upsert: true, contentType: 'application/pdf' }));
        unwrap(await db.from('profiles').update({ resume_path: path }).eq('user_id', userId));
      }, 'Resume uploaded.');
    });
    try { await render(); } catch (error) { say(`Could not load the dashboard. ${error.message}`); }
  }
};
