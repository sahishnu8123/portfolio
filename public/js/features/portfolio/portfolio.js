import { getProfile } from '../../services/profile-service.js';
import { splitLinks } from '../../services/profile-validation.js';
import { getBackend } from '../../core/supabase.js';

import { showTracker } from './tracker.js';
import { getPortfolio } from '../../services/portfolio-service.js';
import { initContactRequest } from './contact-request.js';

function el(tag, text, ...children) {
  const node = document.createElement(tag);

  if (text !== null) {
    node.textContent = text;
  }

  node.append(...children);

  return node;
}

function platformName(url) {
  try {
    const host = new URL(url)
      .hostname
      .replace(/^www\./, '')
      .toLowerCase();

    const platforms = {
      'github.com': 'GitHub',
      'linkedin.com': 'LinkedIn',
      'tryhackme.com': 'TryHackMe',
      'hackthebox.com': 'Hack The Box',
      'portswigger.net': 'PortSwigger',
      'ctftime.org': 'CTFtime',
      'discord.com': 'Discord',
      'discord.gg': 'Discord',
      'instagram.com': 'Instagram',
      'x.com': 'X',
      'twitter.com': 'X',
      'youtube.com': 'YouTube'
    };

    return platforms[host] || host;
  } catch {
    return 'Website';
  }
}

function platformIcon(name) {
  const icons = {
    GitHub: 'GH',
    LinkedIn: 'in',
    TryHackMe: 'THM',
    'Hack The Box': 'HTB',
    PortSwigger: 'PS',
    CTFtime: 'CTF',
    Discord: 'DS',
    Instagram: 'IG',
    X: 'X',
    YouTube: 'YT',
    Website: '↗'
  };

  return icons[name] || '↗';
}

async function showProfile(root) {
  const profile = await getProfile().catch(error => {
    console.error('Profile loading failed:', error);
    return null;
  });

  if (!profile) return;

  const set = (name, value) => {
    root.querySelectorAll(`[data-${name}]`).forEach(node => {
      node.textContent = value || '';
    });
  };

  set('name', profile.fullName);
  set('title', profile.title);
  set('education', profile.education);
  set('about', profile.about);

  /*
   * Profile photo.
   */
  const portrait = root.querySelector('[data-portrait]');

  if (portrait) {
    if (profile.photo) {
      portrait.src = profile.photo;
    }

    portrait.alt = profile.fullName
      ? `Portrait of ${profile.fullName}`
      : 'Profile photo';
  }

  /*
   * Gmail contact.
   */
  const emailButton = root.querySelector('[data-contact-email]');

  if (emailButton) {
    if (profile.contactEmail) {
      emailButton.href = `mailto:${profile.contactEmail}`;
      emailButton.hidden = false;
    } else {
      emailButton.hidden = true;
    }
  }

  /*
   * Social links.
   */
  const socialContainer = root.querySelector('[data-social-links]');

  if (socialContainer) {
    const links = [
      ['GitHub', profile.github],
      ['LinkedIn', profile.linkedin],

      ...splitLinks(profile.links).map(url => [
        platformName(url),
        url
      ])
    ].filter(([, url]) => url);

    const uniqueLinks = [
      ...new Map(
        links.map(([name, url]) => [url, [name, url]])
      ).values()
    ];

    socialContainer.replaceChildren(
      ...uniqueLinks.map(([name, url]) => {
        const link = el(
          'a',
          null,
          el('span', platformIcon(name)),
          el('span', name)
        );

        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'social-icon';
        link.title = name;
        link.setAttribute('aria-label', name);

        return link;
      })
    );
  }

  /*
   * Request Number button.
   */
  const requestButton = root.querySelector(
    '[data-request-number]'
  );

  if (requestButton) {
    requestButton.hidden = !profile.requestEnabled;

    if (profile.requestEnabled) {
      const backend = await getBackend();

      if (backend?.ownerId) {
        initContactRequest(
          requestButton,
          backend.ownerId
        );
      } else {
        requestButton.hidden = true;
      }
    }
  }
}

export const portfolio = {
  path: '/',
  requiresAuth: false,

  async mount(root) {
    await showProfile(root);

    const data = await getPortfolio();

    const {
      projects,
      skills,
      status
    } = data;

    const empty = status === 'error'
      ? 'Progress data could not be loaded. Refresh to try again.'
      : 'No progress data available yet.';

    [
      ['progress', data.achievements],
      ['skills', skills]
    ].forEach(([id, items]) => {
      const note = root.querySelector(`#${id} .note`);

      if (note) {
        note.textContent = empty;
        note.hidden = items.length > 0;
      }
    });

    showTracker(root, data);

    const fill = (name, items) => {
      root.querySelector(`[data-${name}]`)
        ?.replaceChildren(...items);
    };

    /*
     * Projects.
     */
    fill(
      'projects',

      projects.map(project =>
        el(
          'li',
          null,
          el('h3', project.name),
          el('p', project.summary)
        )
      )
    );

    /*
     * Skills.
     */
    fill(
      'skills',

      skills.map(([name, value], index) => {
        const label = el(
          'label',
          null,
          el('span', name),
          el('span', `${value}%`)
        );

        const bar = el('progress', `${value}%`);

        bar.id = label.htmlFor = `skill-${index}`;
        bar.max = 100;
        bar.value = value;

        return el('li', null, label, bar);
      })
    );

    return () => {
      ['projects', 'skills'].forEach(name => {
        root.querySelector(`[data-${name}]`)
          ?.replaceChildren();
      });
    };
  }
};
