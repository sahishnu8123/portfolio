"""Dashboard to public page, with an in-memory FAKE Supabase. Does not test SQL or RLS."""
exec(open('tests/e2e.py').read().split('def image')[0])
FAKE = '''const db = () => JSON.parse(localStorage.fake || '{}');
export const createClient = () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
  storage: { from: () => ({ download: async () => ({ data: null }) }) },
  from: (t) => { let op = 'select', value, one = false; const filters = [];
    const q = { select: () => q, order: () => q, eq: (k, v) => (filters.push([k, v]), q), maybeSingle: () => (one = true, q),
      insert: (v) => (op = 'insert', value = v, q), update: (v) => (op = 'update', value = v, q), delete: () => (op = 'delete', q),
      then: (done, fail) => { const all = db(); let rows = all[t] || [];
        const hit = (r) => filters.every(([k, v]) => r[k] === v); const data = rows.filter(hit);
        if (op === 'insert') rows.push({ id: String(Date.now()), user_id: 'u', ...value });
        if (op === 'update') data.forEach((r) => Object.assign(r, value));
        if (op === 'delete') rows = rows.filter((r) => !hit(r));
        all[t] = rows; localStorage.fake = JSON.stringify(all);
        return Promise.resolve({ data: one ? data[0] ?? null : data, error: null }).then(done, fail); } };
    return q; } });'''
with sync_playwright() as p:
    page = p.chromium.launch().new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.route('**/js/config.js', lambda r: r.fulfill(content_type='text/javascript', body='export const config={supabaseUrl:"https://x.invalid",key:"k",ownerId:"u"}'))
    page.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'}, body=FAKE))
    page.goto(BASE + 'admin.html'); page.click('#add-achievements summary')
    form = page.locator('#add-achievements form')
    form.locator('[name=name]').fill('<img src=x> Test room'); form.locator('[name=completed_on]').fill('2026-01-02')
    form.locator('[name=is_published]').check(); form.locator('button').click()
    page.wait_for_selector('text=Saved.')
    check('achievement added', 'Test room' in page.inner_text('[data-tables]'))
    page.goto(BASE + 'index.html'); page.wait_for_selector('[data-timeline] h3')
    check('public page shows it as text', '<img src=x> Test room' in page.inner_text('[data-timeline]') and page.locator('[data-timeline] img').count() == 0)
    check('total is counted from entries', 'Room entries' in page.inner_text('[data-stats]'))
    page.goto(BASE + 'admin.html'); page.click('text=Delete'); page.wait_for_selector('text=Deleted.')
    page.goto(BASE + 'index.html'); page.wait_for_timeout(500)
    check('deleted entry leaves public page', page.locator('[data-timeline] li').count() == 0)
    check('no page errors ' + str(errors), not errors)
server.shutdown(); sys.exit(1 if failures else 0)
