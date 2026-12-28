"""Browser tests. GitHub and Supabase are FAKED; this proves UI behaviour only.
Run: python3 tests/e2e.py   (needs Python Playwright, Pillow and Chromium)"""
import functools, io, json, sys, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from PIL import Image
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='public'))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}/'
failures = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: failures.append(name)

def image(w, h, fmt='PNG'):
    b = io.BytesIO(); Image.new('RGB', (w, h), 'teal').save(b, fmt)
    return {'name': 'p.' + fmt.lower(), 'mimeType': 'image/' + fmt.lower(), 'buffer': b.getvalue()}

def fake_backend(page, mode):
    page.route('**/js/config.js', lambda r: r.fulfill(content_type='text/javascript',
        body='export const config={supabaseUrl:"https://x.invalid",key:"k",ownerId:"u"}'))
    result = {'empty': 'Promise.resolve({data: table === "profiles" ? null : [], error: null})',
              'error': 'Promise.resolve({data: null, error: {message: "boom"}})',
              'loading': 'new Promise(() => {})'}[mode]
    page.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(content_type='text/javascript',
        headers={'Access-Control-Allow-Origin': '*'}, body=f'''export const createClient = () => ({{
          auth: {{ getSession: async () => ({{data: {{session: null}}}}) }},
          from: (table) => {{ const q = {{ then: (a, b) => {result}.then(a, b) }};
            for (const m of ['select','eq','order','maybeSingle']) q[m] = () => q; return q; }} }});'''))

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors = []
    def new(width=1280):
        page = browser.new_context(viewport={'width': width, 'height': 800}).new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        return page

    # Setup form and photo
    page = new(); page.goto(BASE + 'setup.html'); page.wait_for_selector('[data-save]:visible')
    page.click('[data-save]')
    check('empty form shows required errors', page.inner_text('#fullName-error') != '' and page.inner_text('#about-error') != '')
    for k, v in {'fullName': 'Test User', 'title': 'Student', 'education': 'BSc', 'about': 'A test profile with enough characters.'}.items():
        page.fill('#' + k, v)
    page.fill('#github', 'javascript:alert(1)'); page.click('[data-save]')
    check('unsafe link rejected', page.inner_text('#github-error') != '')
    page.fill('#github', 'https://github.com/octocat')
    for name, file, text in [('wrong type', {'name': 'a.txt', 'mimeType': 'text/plain', 'buffer': b'x'}, 'JPEG'),
            ('oversize', {'name': 'a.png', 'mimeType': 'image/png', 'buffer': b'0' * (5 * 1024 * 1024 + 1)}, '5 MB'),
            ('corrupt', {'name': 'a.png', 'mimeType': 'image/png', 'buffer': b'nope'}, 'could not be read'),
            ('too small', image(50, 50), '200')]:
        page.set_input_files('#photo', file)
        page.wait_for_function('t => document.querySelector("#photo-error").textContent.includes(t)', arg=text)
        check('photo rejected: ' + name, True)
    for size in [(1600, 1200), (400, 500)]:
        before = page.get_attribute('[data-preview]', 'src')
        page.set_input_files('#photo', image(*size))
        page.wait_for_function('b => document.querySelector("[data-preview]").getAttribute("src") !== b', arg=before)
    check('photo preview and replace', page.get_attribute('[data-preview]', 'src').startswith('data:image/jpeg'))
    page.click('[data-save]'); page.wait_for_selector('[data-edit]:visible'); page.reload(); page.wait_for_selector('[data-edit]:visible')
    check('profile and photo survive reload', page.input_value('#fullName') == 'Test User' and page.get_attribute('[data-preview]', 'src').startswith('data:'))
    page.click('[data-edit]'); page.fill('#fullName', 'Changed'); page.click('[data-cancel]')
    check('cancel restores saved value', page.input_value('#fullName') == 'Test User')
    page.goto(BASE + 'index.html'); page.wait_for_selector('.projects li')
    check('saved profile appears on portfolio', page.inner_text('[data-title]') == 'Student')

    # Connection states (fake GitHub)
    page = new(); state = {'status': 200}
    page.route('https://api.github.com/**', lambda r: r.abort() if state['status'] == 0 else r.fulfill(
        status=state['status'], headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json',
        body=json.dumps({'login': 'octocat', 'public_repos': 3})))
    page.goto(BASE + 'connect.html'); page.wait_for_selector('#card-github')
    check('five platforms start disconnected', page.locator('.state', has_text='Not connected').count() == 5)
    for code, text in [(404, 'no user'), (403, 'limiting'), (0, 'Could not reach')]:
        state['status'] = code; page.fill('#github-username', 'octocat'); page.click('#card-github button')
        page.wait_for_function('t => document.querySelector("[data-status]").textContent.includes(t)', arg=text)
        check(f'GitHub error state {code}', 'Not connected' in page.inner_text('#card-github'))
    state['status'] = 200; page.click('#card-github button'); page.wait_for_selector('#card-github >> text=Linked')
    check('GitHub linked state', '3 public repositories' in page.inner_text('#card-github'))
    page.fill('#tryhackme-username', 'learner'); page.click('#card-tryhackme button'); page.wait_for_selector('#card-tryhackme >> text=Tracking manually')
    page.on('dialog', lambda d: d.accept()); page.click('#card-tryhackme >> text=Disconnect')
    page.wait_for_selector('#card-tryhackme >> text=Not connected'); check('manual connect and disconnect', True)

    # Dashboard states
    page = new(); page.goto(BASE + 'index.html'); page.wait_for_selector('.projects li')
    page.wait_for_timeout(500)
    check('local mode shows no invented data', 'No progress data' in page.inner_text('#progress .note') and page.locator('.stats div').count() == 0)
    for mode in ['empty', 'error', 'loading']:
        page = new(); fake_backend(page, mode); page.goto(BASE + 'index.html'); page.wait_for_timeout(1500)
        note = page.inner_text('#progress .note'); print(f'     {mode}: note="{note}" stats={page.locator(".stats div").count()}')
        expected = {'empty': 'No progress data', 'error': 'could not be loaded', 'loading': 'Loading'}[mode]
        check(f'dashboard {mode} state', expected in note)

    # Layout: no sideways scrolling, menu works on phones
    for width in [320, 768, 1280]:
        for name in ['index', 'setup', 'connect', 'binding', 'account', 'admin']:
            page = new(width); page.goto(BASE + name + '.html'); page.wait_for_timeout(500)
            check(f'{name} fits {width}px', page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            if name == 'index': page.screenshot(path=f'/tmp/s/{width}.png')
    page = new(360); page.goto(BASE + 'index.html'); page.wait_for_selector('.projects li'); page.click('.menu')
    check('mobile menu opens', page.is_visible('#nav a'))
    page.keyboard.press('Escape'); check('Escape closes menu', not page.is_visible('#nav a'))
    check('no uncaught page errors ' + str(errors), not errors)
    browser.close()
server.shutdown()
sys.exit(1 if failures else 0)
