import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHub } from '../scripts/demo-engine.mjs';
import { scan } from '../scripts/check-privacy.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test('demo store matches the Parker sample and edits stay local', () => {
  const hub = createHub(memoryStorage());
  const items = hub.handle('GET', '/api/family/items?limit=1000').data.items;
  assert.ok(items.some((row) => row.title === 'Football' && row.child === 'Leo' && row.weekdays.includes('tue')));
  assert.ok(items.some((row) => row.title === 'Town museum morning' && row.amount_gbp === 8.5));
  const events = hub.handle('GET', '/api/family/events').data.items;
  assert.ok(events.some((row) => row.title === 'Winter break' && row.category === 'holiday'));
  const notes = hub.handle('POST', '/api/family/notes', { title: 'Picnic', body: 'Bring a rug', pinned: true }).data;
  assert.equal(notes.title, 'Picnic');
  assert.equal(notes.pinned, true);
  assert.ok(hub.handle('GET', '/api/family/notes').data.items.some((row) => row.title === 'Picnic'));
  const wall = hub.handle('POST', '/api/family/wall', { body: 'See you at pickup.' }).data;
  assert.equal(wall.mine, true);
  assert.equal(wall.sender_name, 'Sam');
  const denied = hub.handle('DELETE', '/api/family/wall/2');
  assert.equal(denied.status, 403);
  const scan = hub.handle('POST', '/api/family/reading/scan', {});
  assert.equal(scan.status, 200);
  assert.match(scan.data.warning, /Type the title/);
  assert.equal(hub.handle('POST', '/api/family/files').status, 400);
  const me = hub.handle('GET', '/api/family/me').data;
  assert.equal(me.email, 'sam@family.example');
  assert.equal(hub.handle('GET', '/api/family/kids').data.items.some((row) => row.school === 'Oakwood Primary'), true);
  const store = memoryStorage();
  const editing = createHub(store);
  editing.handle('POST', '/api/family/notes', { title: 'Picnic', body: 'Bring a rug', pinned: true });
  editing.reset();
  const again = createHub(store);
  assert.equal(again.handle('GET', '/api/family/notes').data.items.some((row) => row.title === 'Picnic'), false);
  assert.equal(again.handle('GET', '/api/family/notes').data.items.some((row) => row.title === 'PE kit'), true);
});

test('challenge ticks and reset restore the sample', () => {
  const store = memoryStorage();
  const hub = createHub(store);
  const before = hub.handle('GET', '/api/family/challenges').data.items[0];
  assert.equal(before.title, 'Five storybooks');
  assert.deepEqual(before.progress.Maya, [1, 2]);
  const ticked = hub.handle('PATCH', '/api/family/challenges/' + before.id + '/progress', { child: 'Leo', step: 2, done: true });
  assert.equal(ticked.status, 200);
  assert.ok(ticked.data.progress.Leo.includes(2));
  hub.reset();
  const fresh = createHub(store);
  assert.deepEqual(fresh.handle('GET', '/api/family/challenges').data.items[0].progress.Leo, [1]);
});

test('demo build is static, self-contained, and private', () => {
  const built = spawnSync(process.execPath, ['scripts/build-demo.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr || built.stdout);
  const html = readFileSync(join(root, 'demo', 'index.html'), 'utf8');
  assert.match(html, /Interactive demo — changes stay in your browser/);
  assert.match(html, /id="demo-reset">Reset demo/);
  assert.match(html, /src="\/assets\/demo-runtime.js"/);
  assert.equal(html.includes('/cdn-cgi/access/logout'), false);
  assert.equal(html.includes('noindex'), false);
  const runtime = readFileSync(join(root, 'demo', 'assets', 'demo-runtime.js'), 'utf8');
  const checked = spawnSync(process.execPath, ['--check', join(root, 'demo', 'assets', 'demo-runtime.js')], { encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stderr);

  const storage = memoryStorage();
  let reloaded = false;
  const sandbox = {
    window: null,
    localStorage: storage,
    URL,
    Promise,
    JSON,
    FormData: class FormData {},
    console,
  };
  sandbox.window = {
    localStorage: storage,
    location: { href: 'https://family.example/', reload() { reloaded = true; } },
    document: { readyState: 'complete', getElementById: () => null, addEventListener() {} },
    fetch: () => { throw new Error('network should not be used'); },
  };
  const context = createContext(sandbox);
  runInContext(runtime + '\nthis.window = window;', context);
  const listed = sandbox.window.fetch('/api/family/items?limit=1000');
  return listed.then((res) => res.json()).then((data) => {
    assert.ok(data.items.some((row) => row.title === 'Art club' && row.child === 'Maya'));
    return sandbox.window.fetch('/api/family/reading/scan', { method: 'POST', body: new sandbox.FormData() });
  }).then((res) => res.json()).then((scanBody) => {
    assert.equal(scanBody.title, '');
    assert.match(scanBody.warning, /Type the title/);
    return sandbox.window.fetch('/api/family/files', { method: 'POST', body: new sandbox.FormData() });
  }).then((res) => {
    assert.equal(res.ok, false);
    return res.json();
  }).then((fileBody) => {
    assert.match(fileBody.error, /not uploaded/);
    const hits = scan(root);
    assert.deepEqual(hits, [], hits.join('\n'));
    assert.equal(reloaded, false);
  });
});
