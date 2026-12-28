import { getBackend } from '../core/supabase.js';

export function initNav(button, nav) {
  // Show Admin only to the authenticated owner.
  const adminLink = nav.querySelector('[data-owner-only]');

  if (adminLink) {
    getBackend()
      .then((backend) => {
        if (backend?.userId && backend.userId === backend.ownerId) {
          adminLink.hidden = false;
        }
      })
      .catch(() => {
        adminLink.hidden = true;
      });
  }

  // Mobile navigation.
  document.documentElement.classList.add('js');

  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
  };

  button.addEventListener('click', () => {
    setOpen(!nav.classList.contains('open'));
  });

  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      setOpen(false);
      button.focus();
    }
  });
}
