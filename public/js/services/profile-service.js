import { getBackend, unwrap } from '../core/supabase.js';
import {
  splitLinks,
  validateProfile,
  validateMobileNumber
} from './profile-validation.js';

const KEY = 'tcp.profile.v1';

const storage = {
  read: () => localStorage.getItem(KEY),
  write: text => localStorage.setItem(KEY, text)
};

function checked(profile) {
  const { values, errors } = validateProfile(profile);

  if (Object.keys(errors).length) {
    throw new Error('Profile is invalid.');
  }

  return values;
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function getLocalProfile() {
  const text = storage.read();
  return text === null ? null : checked(JSON.parse(text));
}

// Public profile data. Never fetch the private mobile number here.
export async function getProfile() {
  const backend = await getBackend();

  if (!backend) {
    return getLocalProfile();
  }

  const { db, userId } = backend;

  if (!userId) return null;

  const row = unwrap(
    await db.from('profiles')
      .select()
      .eq('user_id', userId)
      .maybeSingle()
  );

  if (!row) return null;

  const links = unwrap(
    await db.from('social_links')
      .select()
      .eq('user_id', userId)
      .eq('is_published', true)
      .order('position')
  );

  const find = kind =>
    links.find(link => link.kind === kind)?.url ?? '';

  let photo = '';

  if (row.photo_path) {
    const { data, error } = await db.storage
      .from('portraits')
      .download(row.photo_path);

    if (error) throw new Error(error.message);

    if (data) photo = await toDataUrl(data);
  }

  return {
    ...checked({
      fullName: row.full_name,
      title: row.title,
      education: row.education,
      about: row.about,
      github: find('github'),
      linkedin: find('linkedin'),
      links: links
        .filter(link => link.kind === 'other')
        .map(link => link.url)
        .join('\n'),
      contactEmail: row.contact_email ?? '',
      photo
    }),
    requestEnabled: row.request_enabled ?? false
  };
}

// Private settings. Only the authenticated portfolio owner can retrieve them.
export async function getPrivateContactSettings() {
  const backend = await getBackend();

  if (!backend?.db || !backend.userId) {
    return { mobileNumber: '' };
  }

  if (backend.userId !== backend.ownerId) {
    throw new Error('Only the portfolio owner can access contact settings.');
  }

  const settings = unwrap(
    await backend.db.from('contact_settings')
      .select('mobile_number')
      .eq('user_id', backend.userId)
      .maybeSingle()
  );

  return {
    mobileNumber: settings?.mobile_number ?? ''
  };
}

export async function saveProfile(profile) {
  const values = checked(profile);

  const mobileNumber = String(profile.mobileNumber ?? '').trim();
  const mobileError = validateMobileNumber(mobileNumber);

  if (mobileError) {
    throw new Error(mobileError);
  }

  const backend = await getBackend();

  if (!backend) {
    storage.write(JSON.stringify(values));
    return { ...values, mobileNumber: '' };
  }

  const { db, userId, ownerId } = backend;

  if (!userId || userId !== ownerId) {
    throw new Error('Sign in as the portfolio owner first.');
  }

  const path = `${userId}/portrait.jpg`;

  if (values.photo) {
    const blob = await (await fetch(values.photo)).blob();

    unwrap(await db.storage.from('portraits').upload(
      path,
      blob,
      {
        upsert: true,
        contentType: 'image/jpeg',
        cacheControl: '0'
      }
    ));
  }

  const links = [
    ['github', values.github],
    ['linkedin', values.linkedin],
    ...splitLinks(values.links).map(url => ['other', url])
  ]
    .filter(([, url]) => url)
    .map(([kind, url], position) => ({ kind, url, position }));

  unwrap(await db.rpc('save_profile', {
    p_name: values.fullName,
    p_title: values.title,
    p_education: values.education,
    p_about: values.about,
    p_photo: values.photo ? path : null,
    p_links: links
  }));

  // Public contact email.
  unwrap(await db.from('profiles')
    .update({ contact_email: values.contactEmail || null })
    .eq('user_id', userId));

  // Private mobile number.
  if (mobileNumber) {
    unwrap(await db.from('contact_settings').upsert({
      user_id: userId,
      mobile_number: mobileNumber,
      updated_at: new Date().toISOString()
    }));
  } else {
    unwrap(await db.from('contact_settings')
      .delete()
      .eq('user_id', userId));
  }

  if (!values.photo) {
    unwrap(await db.storage.from('portraits').remove([path]));
  }

  return {
    ...values,
    mobileNumber,
    requestEnabled: true
  };
}
