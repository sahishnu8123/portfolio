import { getProfile, saveProfile } from '../../services/profile-service.js';
import { EMPTY_PROFILE, FIELDS, validateProfile } from '../../services/profile-validation.js';
import { preparePhoto } from './photo.js';

const PLACEHOLDER = 'assets/images/portrait-placeholder.svg';

export const setup = {
  path: '/setup',
  requiresAuth: false, // Becomes true once authentication exists.
  async mount(root) {
    const $ = (selector) => root.querySelector(selector);
    const form = $('form');
    const fields = $('fieldset');
    const picker = $('#photo');
    const status = $('[data-status]');
    let saved = null;
    let photo = '';
    let dirty = false;
    let request = 0;

    const say = (text) => { status.textContent = text; };
    const showPhoto = () => {
      $('[data-preview]').src = photo || PLACEHOLDER;
      $('[data-remove]').hidden = !photo;
    };
    const showErrors = (errors) => {
      for (const name of FIELDS) {
        form.elements[name].setAttribute('aria-invalid', String(Boolean(errors[name])));
        $(`#${name}-error`).textContent = errors[name] ?? '';
      }
    };
    const setEditing = (editing) => {
      fields.disabled = !editing;
      $('[data-save]').hidden = !editing;
      $('[data-cancel]').hidden = !(editing && saved);
      $('[data-edit]').hidden = editing;
      $('[data-continue]').disabled = editing || !saved;
    };
    const reset = () => {
      const data = saved ?? EMPTY_PROFILE;
      for (const name of FIELDS) form.elements[name].value = data[name];
      photo = data.photo;
      dirty = false;
      request += 1;
      $('#photo-error').textContent = '';
      showErrors({});
      showPhoto();
    };

    form.addEventListener('input', (e) => { if (e.target !== picker) dirty = true; });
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
        if (current === request) $('#photo-error').textContent = error.message;
      } finally {
        $('[data-save]').disabled = false;
      }
    });
    $('[data-remove]').addEventListener('click', () => { photo = ''; dirty = true; showPhoto(); });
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
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = { ...Object.fromEntries(new FormData(form)), photo };
      const { errors } = validateProfile(input);
      showErrors(errors);
      const first = Object.keys(errors)[0];
      if (first) {
        say('Fix the marked fields, then save again.');
        form.elements[first].focus();
        return;
      }
      try {
        saved = await saveProfile(input);
      } catch (error) {
        say(`Could not save. ${error.message}`);
        return;
      }
      reset();
      setEditing(false);
      say('Profile saved.');
    });
    $('[data-continue]').addEventListener('click', () => location.assign('admin.html'));
    window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

    try {
      saved = await getProfile();
    } catch {
      say('Your saved profile could not be loaded. Refresh to retry; saving now would replace it.');
    }
    reset();
    setEditing(!saved);
  }
};
