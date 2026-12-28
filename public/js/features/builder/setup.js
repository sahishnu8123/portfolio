import {
  getProfile,
  getPrivateContactSettings,
  saveProfile
} from '../../services/profile-service.js';

import {
  EMPTY_PROFILE,
  FIELDS,
  validateProfile,
  validateMobileNumber
} from '../../services/profile-validation.js';

import { preparePhoto } from './photo.js';

const PLACEHOLDER = 'assets/images/portrait-placeholder.svg';

export const setup = {
  path: '/setup',
  requiresAuth: false,

  async mount(root) {
    const $ = selector => root.querySelector(selector);

    const form = $('form');
    const fields = $('fieldset');
    const picker = $('#photo');
    const status = $('[data-status]');

    let saved = null;
    let photo = '';
    let dirty = false;
    let request = 0;

    const say = text => {
      status.textContent = text;
    };

    const showPhoto = () => {
      $('[data-preview]').src = photo || PLACEHOLDER;
      $('[data-remove]').hidden = !photo;
    };

    const showErrors = errors => {
      for (const name of FIELDS) {
        const input = form.elements[name];
        const error = $(`#${name}-error`);

        if (input && error) {
          input.setAttribute(
            'aria-invalid',
            String(Boolean(errors[name]))
          );

          error.textContent = errors[name] ?? '';
        }
      }

      const mobileError = $('#mobileNumber-error');

      if (mobileError) {
        mobileError.textContent = errors.mobileNumber ?? '';

        $('#mobileNumber').setAttribute(
          'aria-invalid',
          String(Boolean(errors.mobileNumber))
        );
      }
    };

    const setEditing = editing => {
      fields.disabled = !editing;

      $('[data-save]').hidden = !editing;
      $('[data-cancel]').hidden = !(editing && saved);
      $('[data-edit]').hidden = editing;

      $('[data-continue]').disabled = editing || !saved;
    };

    const reset = () => {
      const data = saved ?? EMPTY_PROFILE;

      for (const name of FIELDS) {
        if (form.elements[name]) {
          form.elements[name].value = data[name] ?? '';
        }
      }

      $('#mobileNumber').value = data.mobileNumber ?? '';

      photo = data.photo ?? '';
      dirty = false;
      request++;

      $('#photo-error').textContent = '';

      showErrors({});
      showPhoto();
    };

    form.addEventListener('input', event => {
      if (event.target !== picker) {
        dirty = true;
      }
    });

    picker.addEventListener('change', async () => {
      const [file] = picker.files;

      picker.value = '';

      if (!file) return;

      const current = ++request;

      $('#photo-error').textContent = '';
      $('[data-save]').disabled = true;

      try {
        const result = await preparePhoto(file);

        if (current !== request) return;

        photo = result;
        dirty = true;

        showPhoto();
        say('Photo ready. Save to keep it.');

      } catch (error) {
        if (current === request) {
          $('#photo-error').textContent = error.message;
        }

      } finally {
        $('[data-save]').disabled = false;
      }
    });

    $('[data-remove]').addEventListener('click', () => {
      photo = '';
      dirty = true;
      showPhoto();
    });

    $('[data-edit]').addEventListener('click', () => {
      setEditing(true);
      say('');

      form.elements.fullName.focus();
    });

    $('[data-cancel]').addEventListener('click', () => {
      reset();
      setEditing(false);

      say('Changes discarded.');
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();

      const input = {
        ...Object.fromEntries(new FormData(form)),
        photo
      };

      const { errors } = validateProfile(input);

      const mobileError = validateMobileNumber(
        input.mobileNumber
      );

      if (mobileError) {
        errors.mobileNumber = mobileError;
      }

      showErrors(errors);

      const first = Object.keys(errors)[0];

      if (first) {
        say('Fix the marked fields, then save again.');
        form.elements[first]?.focus();
        return;
      }

      $('[data-save]').disabled = true;

      try {
        saved = await saveProfile(input);

      } catch (error) {
        say(`Could not save. ${error.message}`);
        return;

      } finally {
        $('[data-save]').disabled = false;
      }

      reset();
      setEditing(false);

      say('Profile saved.');
    });

    $('[data-continue]').addEventListener('click', () => {
      location.assign('admin.html');
    });

    window.addEventListener('beforeunload', event => {
      if (dirty) event.preventDefault();
    });

    try {
      saved = await getProfile();

      if (saved) {
        const privateSettings =
          await getPrivateContactSettings();

        saved.mobileNumber =
          privateSettings.mobileNumber;
      }

    } catch (error) {
      console.error('Profile loading failed:', error);

      say(
        'Your saved profile or private contact settings could not be loaded. Refresh to retry.'
      );
    }

    reset();
    setEditing(!saved);
  }
};
