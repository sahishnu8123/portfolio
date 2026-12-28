import { getBackend, unwrap } from '../core/supabase.js';
import { splitLinks, validateProfile } from './profile-validation.js';

// Public profile data only. Never put passwords, keys or tokens here.
// Uses Supabase when configured, and this browser otherwise.
const KEY = 'tcp.profile.v1';
const storage = {
  read: () => localStorage.getItem(KEY),
  write: (text) => localStorage.setItem(KEY, text)
};

function checked(profile) {
  const { values, errors } = validateProfile(profile);
  if (Object.keys(errors).length) throw new Error('Profile is invalid');
  return values;
}

export function getLocalProfile() {
  const text = storage.read();
  return text === null ? null : checked(JSON.parse(text));
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([blob], { type: 'image/jpeg' }));
});

// Resolves to null when nothing is saved; rejects if saved data cannot be read.
export async function getProfile() {
  const backend = await getBackend();
  if (!backend) return getLocalProfile();
  const { db } = backend;
  const id = backend.userId ?? backend.ownerId;
  if (!id) return null;
  const row = unwrap(await db.from('profiles').select().eq('user_id', id).maybeSingle());
  if (!row) return null;
  const links = unwrap(await db.from('social_links').select().eq('user_id', id).eq('is_published', true).order('position'));
  const find = (kind) => links.find((l) => l.kind === kind)?.url ?? '';
  let photo = '';
  if (row.photo_path) {
    const { data } = await db.storage.from('portraits').download(row.photo_path);
    if (data) photo = await toDataUrl(data);
  }
  return checked({
    fullName: row.full_name, title: row.title, education: row.education, about: row.about,
    github: find('github'), linkedin: find('linkedin'),
    links: links.filter((l) => l.kind === 'other').map((l) => l.url).join('\n'), photo
  });
}

export async function saveProfile(profile) {
  const values = checked(profile);
  const backend = await getBackend();
  if (!backend) {
    storage.write(JSON.stringify(values));
    return values;
  }
  const { db, userId } = backend;
  if (!userId) throw new Error('Sign in on the Account page first.');
  const path = `${userId}/portrait.jpg`;
  if (values.photo) {
    const blob = await (await fetch(values.photo)).blob();
    unwrap(await db.storage.from('portraits').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '0' }));
  }
  const links = [['github', values.github], ['linkedin', values.linkedin],
    ...splitLinks(values.links).map((url) => ['other', url])]
    .filter(([, url]) => url).map(([kind, url]) => ({ kind, url }));
  unwrap(await db.rpc('save_profile', {
    p_name: values.fullName, p_title: values.title, p_education: values.education,
    p_about: values.about, p_photo: values.photo ? path : null, p_links: links
  }));
  if (!values.photo) unwrap(await db.storage.from('portraits').remove([path]));
  return values;
}
