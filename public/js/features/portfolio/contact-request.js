import { getBackend, unwrap } from '../../core/supabase.js';

function createElement(tag, attributes = {}, text = '') {
  const node = document.createElement(tag);

  Object.assign(node, attributes);

  if (text) {
    node.textContent = text;
  }

  return node;
}

export function initContactRequest(button, ownerId) {
  if (!button || !ownerId) return;

  if (button.dataset.requestInitialized === 'true') {
    return;
  }

  button.dataset.requestInitialized = 'true';

  let dialog;

  button.addEventListener('click', () => {
    if (dialog) {
      dialog.showModal();
      return;
    }

    dialog = document.createElement('dialog');
    dialog.className = 'request-dialog';

    const heading = createElement(
      'h2',
      {},
      'Request Mobile Number'
    );

    const description = createElement(
      'p',
      {},
      'Enter your details to request the contact number. Your information will be shared with the portfolio owner.'
    );

    const form = document.createElement('form');
    form.method = 'dialog';

    const nameLabel = createElement(
      'label',
      { htmlFor: 'visitorName' },
      'Your name'
    );

    const nameInput = createElement(
      'input',
      {
        id: 'visitorName',
        name: 'visitor_name',
        type: 'text',
        required: true,
        minLength: 2,
        maxLength: 100,
        autocomplete: 'name'
      }
    );

    const emailLabel = createElement(
      'label',
      { htmlFor: 'visitorEmail' },
      'Your email'
    );

    const emailInput = createElement(
      'input',
      {
        id: 'visitorEmail',
        name: 'visitor_email',
        type: 'email',
        required: true,
        maxLength: 254,
        autocomplete: 'email'
      }
    );

    const status = createElement(
      'p',
      {
        role: 'status',
        className: 'request-status'
      }
    );

    const submit = createElement(
      'button',
      {
        type: 'submit',
        className: 'button'
      },
      'Send Request'
    );

    const close = createElement(
      'button',
      {
        type: 'button',
        className: 'button secondary'
      },
      'Cancel'
    );

    close.addEventListener('click', () => {
      dialog.close();
    });

    form.append(
      nameLabel,
      nameInput,
      emailLabel,
      emailInput,
      status,
      submit,
      close
    );

    dialog.append(
      heading,
      description,
      form
    );

    document.body.append(dialog);

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!form.reportValidity()) {
        return;
      }

      submit.disabled = true;
      status.textContent = 'Sending your request...';

      try {
        const backend = await getBackend();

        if (!backend?.db) {
          throw new Error('Contact service is unavailable.');
        }

        const name = nameInput.value.trim();
        const email = emailInput.value.trim();

        if (name.length < 2 || name.length > 100) {
          throw new Error('Enter a valid name.');
        }

        if (email.length > 254) {
          throw new Error('Email address is too long.');
        }

        /*
         * Secure database function.
         * No direct table insertion.
         */
        unwrap(
          await backend.db.rpc(
            'submit_contact_request',
            {
              p_owner_id: ownerId,
              p_visitor_name: name,
              p_visitor_email: email
            }
          )
        );

        status.textContent =
          'Your request was submitted successfully.';

        form.reset();

        setTimeout(() => {
          dialog.close();
        }, 1800);

      } catch (error) {
        console.error('Contact request failed:', error);

        status.textContent =
          error.message || 'Could not submit your request.';

      } finally {
        submit.disabled = false;
      }
    });

    dialog.addEventListener('click', event => {
      if (event.target === dialog) {
        dialog.close();
      }
    });

    dialog.showModal();

    nameInput.focus();
  });
}
