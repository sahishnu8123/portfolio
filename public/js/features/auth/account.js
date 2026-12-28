import { getBackend, unwrap } from '../../core/supabase.js';
import { getLocalProfile, saveProfile } from '../../services/profile-service.js';

export const account = {
  path: '/account',
  requiresAuth: false,
  async mount(root) {
    const $ = (s) => root.querySelector(s);
    const say = (text) => { $('[data-status]').textContent = text; };
    const run = async (task) => {
      try { await task(); } catch (error) { say(error.message); }
    };

    async function render() {
      const backend = await getBackend();
      if (!backend) return say('The database is not configured. See the README.');
      $('[data-signin]').hidden = Boolean(backend.userId);
      $('[data-owner]').hidden = !backend.userId;
      if (!backend.userId) return say('Sign in to edit your portfolio.');
      const row = unwrap(await backend.db.from('profiles').select('is_published').eq('user_id', backend.userId).maybeSingle());
      $('[data-publish]').checked = Boolean(row?.is_published);
      $('[data-publish]').disabled = !row;
      say(row ? 'Signed in.' : 'Signed in. Save your profile before publishing.');
    }

    $('[data-signin]').addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.target;
      run(async () => {
        const { db } = await getBackend();
        unwrap(await db.auth.signInWithPassword(Object.fromEntries(new FormData(form))));
        form.reset();
        await render();
      });
    });
    $('[data-signout]').addEventListener('click', () => run(async () => {
      unwrap({ ...(await (await getBackend()).db.auth.signOut()), data: null });
      await render();
    }));
    $('[data-publish]').addEventListener('change', (e) => run(async () => {
      const { db, userId } = await getBackend();
      const published = e.target.checked;
      try {
        unwrap(await db.from('profiles').update({ is_published: published }).eq('user_id', userId));
      } catch (error) {
        e.target.checked = !published;
        throw error;
      }
      say(published ? 'Profile published.' : 'Profile unpublished.');
    }));
    $('[data-copy]').addEventListener('click', () => run(async () => {
      const local = getLocalProfile();
      if (!local) return say('This browser has no saved profile.');
      if (!confirm('Replace your account profile with the one in this browser?')) return;
      await saveProfile(local);
      await render();
    }));
    await run(render);
  }
};
