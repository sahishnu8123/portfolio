import { getBackend, unwrap } from '../core/supabase.js';

export async function getPortfolio() {
  const empty = { projects: builtIn(), skills: [], achievements: [], connections: [], resume: '' };
  try {
    const backend = await getBackend();
    if (!backend?.ownerId) return { ...empty, status: 'ok' };
    const { db, ownerId } = backend;
    const query = (table) => db.from(table).select().eq('user_id', ownerId).eq('is_published', true);
    const load = async () => {
      const [projects, skills, achievements, connections] = (await Promise.all([
        query('projects').order('position'), query('skills').order('name'),
        query('achievements').order('completed_on', { ascending: false }), db.from('platform_connections').select('platform,username,profile_url,team_name,external_id,last_synced_at,snapshot')
          .eq('user_id', ownerId).eq('is_published', true).order('platform')
      ])).map(unwrap);
      const row = unwrap(await db.from('profiles').select().eq('user_id', ownerId).maybeSingle());
      const file = row?.resume_path ? (await db.storage.from('resumes').download(row.resume_path)).data : null;
      return { status: 'ok', projects: projects.length ? projects : empty.projects, skills: skills.map((k) => [k.name, k.level]),
        achievements, connections, resume: file ? URL.createObjectURL(file) : '' };
    };
    return await Promise.race([load(), timeout()]);
  } catch {
    return { ...empty, status: 'error' };
  }
}

const timeout = () => new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), 10000));

// Project names only. Add summaries in the dashboard.
function builtIn() {
  return ['MONVYA', 'Local Network Security Audit', 'Basic Network Sniffer', 'Image Steganography Web App']
    .map((name) => ({ name, summary: '' }));
}
