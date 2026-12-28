export const PLATFORMS = { github: 'GitHub', tryhackme: 'TryHackMe', hackthebox: 'Hack The Box', portswigger: 'PortSwigger', ctftime: 'CTFtime', other: 'Other' };
export const CATEGORIES = ['Room', 'Machine', 'Web security lab', 'CTF challenge', 'CTF competition', 'Certification', 'Milestone'];

export const count = (items, key) => items.reduce((map, i) => (i[key] ? map.set(i[key], (map.get(i[key]) ?? 0) + 1) : map), new Map());

// Consecutive days with a logged achievement, ending today or yesterday (UTC).
export function streak(items, now = new Date()) {
  const days = new Set(items.map((i) => i.completed_on));
  const day = new Date(now);
  const key = () => day.toISOString().slice(0, 10);
  const back = () => day.setUTCDate(day.getUTCDate() - 1);
  if (!days.has(key())) back();
  let total = 0;
  while (days.has(key())) { total += 1; back(); }
  return total;
}

export function status(row) {
  if (!row) return 'Unavailable';
  if (row.error_message) return 'Error';
  if (['github', 'ctftime'].includes(row.platform) && row.last_synced_at) return 'Connected';
  return row.profile_url ? 'Public Profile Linked' : 'Manual Tracking';
}
