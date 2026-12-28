import { github } from './github.js';
import { manualAdapter } from './manual.js';

// To add a platform, add an adapter here: { id, name, mark, mode,
// usernamePattern, connect({ username, note }) }.
export const adapters = [
  github,
  manualAdapter({ id: 'tryhackme', name: 'TryHackMe', mark: 'THM' }),
  manualAdapter({ id: 'hackthebox', name: 'Hack The Box', mark: 'HTB' }),
  manualAdapter({ id: 'portswigger', name: 'PortSwigger Web Security Academy', mark: 'PS' }),
  manualAdapter({ id: 'ctftime', name: 'CTFtime', mark: 'CTF' })
];
