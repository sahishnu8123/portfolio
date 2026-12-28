import { getBackend, unwrap } from '../core/supabase.js';
import { splitLinks, validateProfile } from './profile-validation.js';

const KEY = 'tcp.profile.v1';

const storage = {
  read: () => localStorage.getItem(KEY),
  write: (text) => localStorage.setItem(KEY, text)
};

function checked(profile) {
  const { values, errors } = validateProfile(profile);

  if (Object.keys(errors).length) {
    throw new Error('Profile is invalid');
  }

  return values;
}

function validateMobile(value) {
  const mobile = String(value ?? '').trim();

  if (!mobile) return '';

  if (!/^\+?[1-9]\d{6,14}$/.test(mobile)) {
    throw new Error('Enter a valid mobile number with country code.');
  }

  return mobile;
}

export function getLocalProfile() {
  const text = storage.read();

  return text === null ? null : checked(JSON.parse(text));
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();

  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);

  reader.readAsDataURL(blob);
});

export async function getProfile() {
  const backend = await getBackend();

  if (!backend) return getLocalProfile();

  const { db } = backend;
  const id = backend.userId ?? backend.ownerId;

  if (!id) return null;

  const row = unwrap(
    await db.from('profiles')
      .select()
      .eq('user_id', id)
      .maybeSingle()
  );

  if (!row) return null;

  const links = unwrap(
    await db.from('social_links')
      .select()
      .eq('user_id', id)
      .eq('is_published', true)
      .order('position')
  );

  const find = (kind) =>
    links.find((link) => link.kind === kind)?.url ?? '';

  let photo = '';

  if (row.photo_path) {
    const { data } = await db.storage
      .from('portraits')
      .download(row.photo_path);

    if (data) photo = await toDataUrl(data);
  }

  // Only the authenticated owner can read their private mobile number.
  let mobileNumber = '';

  if (backend.userId && backend.userId === id) {
    const contact = unwrap(
      await db.from('contact_settings')
        .select('mobile_number')
        .eq('user_id', id)
        .maybeSingle()
    );

    mobileNumber = contact?.mobile_number ?? '';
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
        .filter((link) => link.kind === 'other')
        .map((link) => link.url)
        .join('\n'),
      contactEmail: row.contact_email ?? '',
      photo
    }),
    mobileNumber
  };
}

export async function saveProfile(profile) {
  const values = checked(profile);
  const mobileNumber = validateMobile(profile.mobileNumber);

  const backend = await getBackend();

  // Local-only fallback.
  if (!backend) {
    storage.write(JSON.stringify(values));
    return { ...values, mobileNumber };
  }

  const { db, userId } = backend;

  if (!userId) {
    throw new Error('Sign in on the Account page first.');
  }

  // Upload profile photograph.
  const path = `${userId}/portrait.jpg`;

  if (values.photo) {
    const blob = await (await fetch(values.photo)).blob();

    unwrap(
      await db.storage.from('portraits').upload(
        path,
        blob,
        {
          upsert: true,
          contentType: 'image/jpeg',
          cacheControl: '0'
        }
      )
    );
  }

  // Preserve existing social link structure.
  const links = [
    ['github', values.github],
    ['linkedin', values.linkedin],
    ...splitLinks(values.links).map((url) => ['other', url])
  ]
    .filter(([, url]) => url)
    .map(([kind, url]) => ({ kind, url }));

  // Save existing profile through the existing database function.
  unwrap(
    await db.rpc('save_profile', {
      p_name: values.fullName,
      p_title: values.title,
      p_education: values.education,
      p_about: values.about,
      p_photo: values.photo ? path : null,
      p_links: links
    })
  );

  // Save public Gmail address.
  unwrap(
    await db.from('profiles')
      .update({ contact_email: values.contactEmail || null })
      .eq('user_id', userId)
  );

  // Save private mobile number separately.
  unwrap(
    await db.from('contact_settings')
      .upsert({
        user_id: userId,
        mobile_number: mobileNumber || null,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      })
  );

  // Remove old photograph if the user removed it.
  if (!values.photo) {
    unwrap(
      await db.storage.from('portraits').remove([path])
    );
  }

  return { ...values, mobileNumber };
}
