export const FIELDS = [
  'fullName',
  'title',
  'education',
  'about',
  'github',
  'linkedin',
  'links',
  'contactEmail'
];

export const EMPTY_PROFILE = {
  ...Object.fromEntries(FIELDS.map(f => [f, ''])),
  photo: ''
};

function httpsUrl(value) {
  try {
    const url = new URL(value);

    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.hostname.includes('.')
      ? url
      : null;
  } catch {
    return null;
  }
}

export const splitLinks = text =>
  String(text ?? '')
    .split('\n')
    .map(link => link.trim())
    .filter(Boolean);

function onSite(value, host, path) {
  const url = httpsUrl(value);

  return Boolean(url) &&
    url.hostname.replace(/^www\./, '') === host &&
    path.test(url.pathname);
}

const length = (v, min, max) =>
  v.length < min || v.length > max
    ? `Enter ${min} to ${max} characters.`
    : '';

const rules = {
  fullName: v => length(v, 2, 80),

  title: v => length(v, 2, 100),

  education: v => length(v, 2, 200),

  about: v => length(v, 20, 600),

  github: v =>
    !v || onSite(v, 'github.com', /^\/[a-z\d-]{1,39}\/?$/i)
      ? ''
      : 'Use the form https://github.com/username',

  linkedin: v =>
    !v || onSite(v, 'linkedin.com', /^\/in\/[^/]+\/?$/)
      ? ''
      : 'Use the form https://www.linkedin.com/in/name',

  links: v => {
    const list = splitLinks(v);

    if (list.length > 5) {
      return 'Add no more than 5 links.';
    }

    return list.every(httpsUrl)
      ? ''
      : 'Put one full https:// address on each line.';
  },

  contactEmail: v => {
    if (!v) return '';

    if (v.length > 254) {
      return 'Email address is too long.';
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
      ? ''
      : 'Enter a valid email address.';
  }
};

// Private mobile number validation
export function validateMobileNumber(value) {
  const number = String(value ?? '').trim();

  if (!number) return '';

  const normalized = number.replace(/[\s()-]/g, '');

  return /^\+?[0-9]{10,15}$/.test(normalized)
    ? ''
    : 'Enter a valid mobile number with 10–15 digits.';
}

// Validate public profile fields
export function validateProfile(input) {
  const values = { ...EMPTY_PROFILE };
  const errors = {};

  for (const field of FIELDS) {
    values[field] = String(input?.[field] ?? '').trim();

    const message = rules[field](values[field]);

    if (message) {
      errors[field] = message;
    }
  }

  const photo = String(input?.photo ?? '');

  if (photo.startsWith('data:image/jpeg;base64,')) {
    values.photo = photo;
  }

  return { values, errors };
}
