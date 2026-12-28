import { connect, disconnect, listConnections, refresh, REFRESH_MS } from '../../services/integration-service.js';
import { getProfile } from '../../services/profile-service.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const date = (iso) => new Date(iso).toLocaleString();

export const integrations = {
  path: '/connect',
  requiresAuth: false, // Becomes true once authentication exists.
  async mount(root) {
    const list = root.querySelector('[data-platforms]');
    const status = root.querySelector('[data-status]');
    const profile = await getProfile().catch(() => null);
    const suggested = profile?.github.split('/').filter(Boolean)[2] ?? '';

    function card({ adapter, connection }) {
      const auto = adapter.mode === 'api';
      const state = !connection ? 'Not connected' : auto ? 'Linked: public data, ownership not verified' : 'Tracking manually';
      const field = (name, label, value) => {
        const input = el('input', { id: `${adapter.id}-${name}`, name, value, autocomplete: 'off', maxLength: name === 'note' ? 120 : 40 });
        return el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input);
      };
      const form = el('form', { noValidate: true });
      if (!auto) {
        form.append(field('username', 'Username', connection?.username ?? ''), field('note', 'Progress note', connection?.note ?? ''));
      } else if (!connection) {
        form.append(field('username', 'Username (no password needed)', suggested));
      }
      const submit = el('button', { className: 'button', textContent: !connection ? 'Connect' : auto ? 'Sync now' : 'Update' });
      const actions = el('div', { className: 'actions' }, submit);
      if (connection) {
        const remove = el('button', { type: 'button', className: 'button secondary', textContent: 'Disconnect' });
        remove.addEventListener('click', () => {
          if (!confirm(`Disconnect ${adapter.name} and delete its saved details?`)) return;
          try {
            disconnect(adapter.id);
            render(adapter.id, `${adapter.name} disconnected.`);
          } catch {
            status.textContent = 'Could not update browser storage.';
          }
        });
        actions.append(remove);
      }
      form.append(actions);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = new FormData(form);
        submit.disabled = true;
        status.textContent = auto ? `Contacting ${adapter.name}…` : 'Saving…';
        try {
          await connect(adapter.id, {
            username: data.get('username') ?? connection.username,
            note: data.get('note') ?? ''
          });
          render(adapter.id, `${adapter.name} saved.`);
        } catch (error) {
          status.textContent = `${adapter.name}: ${error.message}`;
          submit.disabled = false;
        }
      });

      const details = [el('p', { className: 'state', textContent: state })];
      if (connection) details.push(el('p', { textContent: [connection.username, connection.note].filter(Boolean).join(': ') }));
      details.push(el('p', { className: 'hint', textContent: auto
        ? `Last synchronization: ${connection?.lastSyncedAt ? date(connection.lastSyncedAt) : 'never'}. Refreshes every 5 minutes while this page is visible.`
        : `Last synchronization: none, manual tracking${connection ? `. You updated this ${date(connection.updatedAt)}` : ''}` }));
      return el('li', { id: `card-${adapter.id}`, tabIndex: -1 },
        el('h2', {}, el('span', { className: 'mark', textContent: adapter.mark, ariaHidden: 'true' }), adapter.name),
        el('p', { className: 'badge', textContent: auto ? 'Automated on request' : 'Manual tracking' }),
        ...details, form);
    }

    function render(focusId, message = '') {
      try {
        list.replaceChildren(...listConnections().map(card));
      } catch {
        status.textContent = 'Saved connections could not be read, so nothing was changed.';
        return;
      }
      status.textContent = message;
      if (focusId) list.querySelector(`#card-${focusId}`).focus();
    }
    render();

    // Replaces only the GitHub card, so typing in other cards is not lost.
    let busy = false;
    let lastAttempt = 0;
    async function update() {
      if (busy || document.hidden || Date.now() - lastAttempt < REFRESH_MS) return;
      busy = true;
      try {
        if (await refresh('github')) {
          const item = listConnections().find((c) => c.adapter.id === 'github');
          const old = list.querySelector('#card-github');
          const hadFocus = old.contains(document.activeElement);
          const next = card(item);
          old.replaceWith(next);
          if (hadFocus) next.focus();
          lastAttempt = Date.now();
        }
      } catch (error) {
        lastAttempt = Date.now(); // Wait before retrying a failed request.
        status.textContent = `GitHub refresh failed: ${error.message}`;
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }
};
