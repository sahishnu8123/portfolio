import { el } from '../../components/el.js';

import {
  getBackend,
  unwrap
} from '../../core/supabase.js';

import {
  getPrivateContactSettings
} from '../../services/profile-service.js';

import {
  CATEGORIES,
  PLATFORMS,
  count,
  status,
  streak
} from '../../services/progress.js';

const published = [
  'is_published',
  'Show publicly',
  'checkbox'
];

const TABLES = {
  achievements: [
    'Achievements',
    'name',
    [
      ['platform', 'Platform', PLATFORMS, 1],
      ['name', 'Achievement name', 'text', 1],
      ['category', 'Category', CATEGORIES, 1],
      ['completed_on', 'Completion date', 'date', 1],
      [
        'difficulty',
        'Difficulty',
        ['', 'Easy', 'Medium', 'Hard', 'Insane', 'Apprentice', 'Practitioner', 'Expert']
      ],
      ['topic', 'Topic', 'text'],
      ['description', 'Description', 'textarea'],
      [
        'source',
        'Source',
        {
          manual: 'Manually entered',
          public_profile: 'Manual, with public link'
        },
        1
      ],
      ['evidence_url', 'Evidence link', 'url'],
      published
    ]
  ],

  platform_connections: [
    'Platforms',
    'platform',
    [
      ['platform', 'Platform', PLATFORMS, 1],
      ['username', 'Username', 'text', 1],
      ['profile_url', 'Public profile URL', 'url'],
      ['team_name', 'Team (CTFtime)', 'text'],
      ['external_id', 'CTFtime team ID', 'text'],
      published
    ]
  ],

  projects: [
    'Projects',
    'name',
    [
      ['name', 'Name', 'text', 1],
      ['summary', 'Summary', 'textarea'],
      ['position', 'Order', 'number', 1],
      published
    ]
  ],

  skills: [
    'Skills',
    'name',
    [
      ['name', 'Skill', 'text', 1],
      ['level', 'Self-assessed level (0 to 100)', 'number', 1],
      published
    ]
  ]
};

export const admin = {
  path: '/admin',
  requiresAuth: true,

  async mount(root) {
    const say = text => {
      root.querySelector('[data-status]').textContent = text;
    };

    const backend = await getBackend().catch(() => null);

    if (
      !backend?.userId ||
      backend.userId !== backend.ownerId
    ) {
      return say(
        'Sign in as the owner on the Account page to use the dashboard.'
      );
    }

    const { db, userId } = backend;

    const body = root.querySelector('[data-admin]');

    body.hidden = false;

    const mine = async table =>
      unwrap(
        await db
          .from(table)
          .select()
          .eq('user_id', userId)
      );

    const run = async (task, done) => {
      try {
        await task();
        await render();
        await renderContact();
        say(done);

      } catch (error) {
        say(error.message);
      }
    };

    /*
     * EXISTING TABLE EDITOR
     */

    function editor(table, row) {
      const [, , fields] = TABLES[table];

      const form = el('form', {
        className: 'narrow'
      });

      for (const [name, label, type, required] of fields) {
        const id = `${table}-${name}`;

        let input;

        if (typeof type === 'object') {
          const options = Array.isArray(type)
            ? type.map(value => [
                value,
                value || 'Not set'
              ])
            : Object.entries(type);

          input = el(
            'select',
            {},
            ...options.map(([value, text]) =>
              el('option', {
                value,
                textContent: text
              })
            )
          );

        } else if (type === 'textarea') {
          input = el('textarea', {
            rows: 3,
            maxLength: 1000
          });

        } else {
          input = el('input', {
            type,
            maxLength: name === 'username' ? 40 : 500
          });
        }

        Object.assign(input, {
          id,
          name,
          required: Boolean(required)
        });

        if (type === 'url') {
          input.pattern = 'https://.*';
        }

        if (type === 'number') {
          Object.assign(input, {
            min: 0,
            max: name === 'level' ? 100 : 999
          });
        }

        if (type === 'checkbox') {
          input.checked = Boolean(row?.[name]);

        } else if (row) {
          input.value = row[name] ?? '';
        }

        form.append(
          el(
            'div',
            { className: 'field' },
            el('label', {
              htmlFor: id,
              textContent: label
            }),
            input
          )
        );
      }

      form.append(
        el('button', {
          className: 'button',
          textContent: row ? 'Save changes' : 'Add'
        })
      );

      form.addEventListener('submit', event => {
        event.preventDefault();

        const data = {};

        for (const [name, , type] of fields) {
          const input = form.elements[name];

          data[name] =
            type === 'checkbox'
              ? input.checked
              : type === 'number'
                ? Number(input.value)
                : input.value.trim() || null;
        }

        if (
          data.source === 'public_profile' &&
          !data.evidence_url
        ) {
          return say('Add an evidence link for this source.');
        }

        if (table === 'projects') {
          data.summary ??= '';
        }

        if (
          data.platform === 'other' &&
          table === 'platform_connections'
        ) {
          return say('Choose a named platform.');
        }

        run(async () => {
          const query = db.from(table);

          if (!row) {
            unwrap(await query.insert(data));

          } else if (table === 'platform_connections') {
            unwrap(
              await query
                .update(data)
                .eq('user_id', userId)
                .eq('platform', row.platform)
            );

          } else {
            unwrap(
              await query
                .update(data)
                .eq('id', row.id)
            );
          }
        }, 'Saved.');
      });

      return form;
    }

    /*
     * EXISTING SYNC
     */

    async function refresh(row) {
      say('Syncing…');

      const { data, error } = await db.functions.invoke(
        'sync',
        {
          body: {
            platform: row.platform
          }
        }
      );

      if (error) {
        return say(`Sync request failed. ${error.message}`);
      }

      const result = data.results[0];

      await render();
      await renderContact();

      say(
        !result
          ? 'Nothing to sync.'
          : result.skipped
            ? 'Synced moments ago. Try again in a minute.'
            : result.succeeded
              ? `Synced ${result.records} records.`
              : result.message
      );
    }

    /*
     * EXISTING TABLE SECTIONS
     */

    function section(table, rows) {
      const [title, labelKey] = TABLES[table];

      const items = rows.map(row => {
        const label =
          table === 'platform_connections'
            ? `${PLATFORMS[row.platform]}: ${status(row)}. Last sync: ${
                row.last_synced_at
                  ? new Date(row.last_synced_at).toLocaleString()
                  : 'never'
              }${row.error_message ? `. ${row.error_message}` : ''}`
            : `${row[labelKey]}${
                row.completed_on
                  ? `, ${row.completed_on}`
                  : ''
              }`;

        const remove = el('button', {
          type: 'button',
          className: 'button secondary',
          textContent:
            table === 'platform_connections'
              ? 'Disconnect'
              : 'Delete'
        });

        remove.addEventListener('click', () => {
          if (!confirm(`Delete ${row[labelKey]}?`)) {
            return;
          }

          run(async () => {
            const query = db.from(table).delete();

            unwrap(
              await (
                table === 'platform_connections'
                  ? query
                      .eq('user_id', userId)
                      .eq('platform', row.platform)
                  : query.eq('id', row.id)
              )
            );
          }, 'Deleted.');
        });

        const item = el(
          'li',
          {},
          el(
            'details',
            {},
            el('summary', {
              textContent: label
            }),
            editor(table, row)
          ),
          remove
        );

        if (
          ['github', 'ctftime'].includes(row.platform) &&
          table === 'platform_connections'
        ) {
          const sync = el('button', {
            type: 'button',
            className: 'button',
            textContent: 'Refresh'
          });

          sync.addEventListener('click', () => refresh(row));

          item.append(sync);
        }

        return item;
      });

      return el(
        'section',
        {},
        el('h2', {
          textContent: title
        }),
        el(
          'details', 
          { id: `add-${table}` },
          el('summary', {
            textContent: `Add to ${title.toLowerCase()}`
          }),
          editor(table)
        ),
        rows.length
          ? el('ul', {}, ...items)
          : el('p', {
              textContent: 'Nothing added yet.'
            })
      );
    }

    /*
     * CONTACT MANAGEMENT
     */

    const contactSection = el('section', {
      className: 'admin-contact'
    });

    const contactStatus = el('p', {
      role: 'status'
    });

    const contactForm = el('form', {
      className: 'narrow'
    });

    const emailInput = el('input', {
      type: 'email',
      name: 'contact_email',
      maxLength: 254
    });

    const mobileInput = el('input', {
      type: 'tel',
      name: 'mobile_number',
      maxLength: 20
    });

    const enabledInput = el('input', {
      type: 'checkbox',
      name: 'request_enabled'
    });

    function field(label, input) {
      return el(
        'div',
        { className: 'field' },
        el('label', {}, label),
        input
      );
    }

    contactForm.append(
      field('Public Gmail / contact email', emailInput),
      field('Private mobile number', mobileInput),
      field('Enable Request Number button', enabledInput),
      el('button', {
        className: 'button',
        textContent: 'Save contact settings'
      })
    );

    const requestsContainer = el('div', {
      className: 'contact-request-list'
    });

    contactSection.append(
      el('h2', {
        textContent: "Let's Connect — Contact Settings"
      }),
      el('p', {
        textContent:
          'Your email is public. Your mobile number remains private.'
      }),
      contactForm,
      contactStatus,
      el('h3', {
        textContent: 'Visitor requests'
      }),
      requestsContainer
    );

    body.append(contactSection);

    async function renderContact() {
      try {
        const profile = unwrap(
          await db
            .from('profiles')
            .select('contact_email,request_enabled')
            .eq('user_id', userId)
            .maybeSingle()
        );

        const privateSettings =
          await getPrivateContactSettings();

        emailInput.value =
          profile?.contact_email ?? '';

        mobileInput.value =
          privateSettings.mobileNumber ?? '';

        enabledInput.checked =
          Boolean(profile?.request_enabled);

        const requests = unwrap(
          await db
            .from('contact_requests')
            .select('*')
            .eq('owner_id', userId)
            .order('created_at', {
              ascending: false
            })
        ) ?? [];

        requestsContainer.replaceChildren();

        if (!requests.length) {
          requestsContainer.append(
            el('p', {
              textContent: 'No visitor requests yet.'
            })
          );

          return;
        }

        for (const request of requests) {
          const item = el('article', {
            className: 'contact-request-item'
          });

          const details = el(
            'div',
            {},
            el('strong', {
              textContent: request.visitor_name
            }),
            el('p', {
              textContent: request.visitor_email
            }),
            el('p', {
              textContent: `Status: ${request.status}`
            }),
            el('small', {
              textContent: new Date(
                request.created_at
              ).toLocaleString()
            })
          );

          const actions = el('div', {
            className: 'contact-request-actions'
          });

          for (const nextStatus of ['approved', 'declined']) {
            const action = el('button', {
              type: 'button',
              className: 'button secondary',
              textContent:
                nextStatus === 'approved'
                  ? 'Approve'
                  : 'Decline'
            });

            action.addEventListener('click', async () => {
              try {
                unwrap(
                  await db
                    .from('contact_requests')
                    .update({
                      status: nextStatus
                    })
                    .eq('id', request.id)
                    .eq('owner_id', userId)
                );

                await renderContact();

                contactStatus.textContent =
                  `Request ${nextStatus}.`;

              } catch (error) {
                contactStatus.textContent = error.message;
              }
            });

            actions.append(action);
          }

          const remove = el('button', {
            type: 'button',
            className: 'button secondary',
            textContent: 'Delete'
          });

          remove.addEventListener('click', async () => {
            if (!confirm('Delete this visitor request?')) {
              return;
            }

            try {
              unwrap(
                await db
                  .from('contact_requests')
                  .delete()
                  .eq('id', request.id)
                  .eq('owner_id', userId)
              );

              await renderContact();

              contactStatus.textContent = 'Request deleted.';

            } catch (error) {
              contactStatus.textContent = error.message;
            }
          });

          actions.append(remove);

          item.append(details, actions);

          requestsContainer.append(item);
        }

      } catch (error) {
        contactStatus.textContent =
          `Could not load contact settings: ${error.message}`;
      }
    }

    contactForm.addEventListener('submit', async event => {
      event.preventDefault();

      const email = emailInput.value.trim();
      const mobile = mobileInput.value.trim();

      try {
        if (email && !emailInput.validity.valid) {
          throw new Error('Enter a valid contact email.');
        }

        if (enabledInput.checked && !mobile) {
          throw new Error(
            'Add a mobile number before enabling requests.'
          );
        }

        /*
         * Save public email and request visibility.
         */
        unwrap(
          await db
            .from('profiles')
            .update({
              contact_email: email || null,
              request_enabled: enabledInput.checked
            })
            .eq('user_id', userId)
        );

        /*
         * Save private mobile separately.
         */
        if (mobile) {
          unwrap(
            await db
              .from('contact_settings')
              .upsert({
                user_id: userId,
                mobile_number: mobile,
                updated_at: new Date().toISOString()
              })
          );

        } else {
          unwrap(
            await db
              .from('contact_settings')
              .delete()
              .eq('user_id', userId)
          );
        }

        contactStatus.textContent =
          'Contact settings saved.';

        await renderContact();

      } catch (error) {
        contactStatus.textContent = error.message;
      }
    });

    /*
     * DASHBOARD RENDERING
     */

    async function render() {
      const names = Object.keys(TABLES);

      const data = await Promise.all(
        names.map(mine)
      );

      const all = data[0].sort((a, b) =>
        b.completed_on.localeCompare(a.completed_on)
      );

      const totals = count(all, 'category');

      root.querySelector('[data-overview]')
        .replaceChildren(
          ...[
            ...CATEGORIES.map(category => [
              category,
              totals.get(category) ?? 0
            ]),
            ['Streak in days', streak(all)]
          ].map(([key, value]) =>
            el(
              'div',
              {},
              el('dt', {
                textContent: key
              }),
              el('dd', {
                textContent: value
              })
            )
          )
        );

      root.querySelector('[data-tables]')
        .replaceChildren(
          ...names.map((name, index) =>
            section(name, data[index])
          )
        );
    }

    /*
     * EXISTING RESUME UPLOAD
     */

    root.querySelector('#resume')
      .addEventListener('change', event => {
        const [file] = event.target.files;

        event.target.value = '';

        if (!file) return;

        run(async () => {
          if (
            file.type !== 'application/pdf' ||
            file.size > 5242880 ||
            !(await file.slice(0, 5).text()).startsWith('%PDF-')
          ) {
            throw new Error(
              'Choose a PDF of 5 MB or less.'
            );
          }

          const path = `${userId}/resume.pdf`;

          if (
            !unwrap(
              await db
                .from('profiles')
                .select()
                .eq('user_id', userId)
                .maybeSingle()
            )
          ) {
            throw new Error('Save your profile first.');
          }

          unwrap(
            await db.storage
              .from('resumes')
              .upload(path, file, {
                upsert: true,
                contentType: 'application/pdf'
              })
          );

          unwrap(
            await db
              .from('profiles')
              .update({
                resume_path: path
              })
              .eq('user_id', userId)
          );
        }, 'Resume uploaded.');
      });

    /*
     * INITIAL LOAD
     */

    try {
      await render();
      await renderContact();

    } catch (error) {
      say(
        `Could not load the dashboard. ${error.message}`
      );
    }
  }
};
