// Family-page round (migration 0008): statutory words, reading helpers, per-person
// layout, the 14-day undo log, and chat attachment decoration.
// File bytes live in the Workers KV namespace bound as FAMILY_FILES (R2 is not
// available on this account). Filename, type, size and uploader stay on the D1
// row and are also written as KV metadata. Every path still answers if the
// binding is missing (uploads say so; nothing else breaks).
import { RESOURCES, normalise, present } from './resources.js';
import { CONFIG, canonChild, readerInitial } from './config.js';

function bookScanEnabled(env) {
  return !!(CONFIG.features.bookPhotoAI && env && env.AI && typeof env.AI.run === 'function');
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const FILE_MAX_BYTES = 8 * 1024 * 1024;
export const FILE_KINDS = ['item', 'event', 'chat'];
const FILE_PER_TARGET = 8;
const ACTIVITY_DAYS = 14;
const UNDO_RESOURCES = ['events', 'items', 'kids', 'contacts', 'routines', 'notes', 'info', 'reading', 'links', 'blocks'];

// Next up and Every week were folded into the calendar. A saved order that still
// lists them is kept: those ids are dropped and any section added since is appended.
export const LAYOUT_SECTIONS = ['cal', 'learn', 'clubs', 'trips', 'pay', 'events', 'school', 'notes'];
const RETIRED_SECTIONS = new Set(['next', 'week']);
export const LEARN_TABS = ['read', 'spell', 'times', 'sounds', 'words', 'homework', 'challenges'];
export const PIN_MAX = 2;
const EXTRA_ID = /^x[a-z0-9]{4,16}$/;
const TITLE_MAX = 80;
// Free Workers AI vision model. Used only when the AI binding is present; the photo is never stored.
const COVER_MODEL = '@cf/llava-hf/llava-1.5-7b-hf';
const SCAN_MAX_BYTES = 1500 * 1024;

// Year 5–6 statutory list (English Appendix 1). The curriculum prints 100 entries;
// equip (–ped, –ment), immediate(ly) and sincere(ly) are stored as the separate
// spellings a child is asked to learn.
export const WORDS = [
  'accommodate', 'accompany', 'according', 'achieve', 'aggressive', 'amateur', 'ancient', 'apparent', 'appreciate', 'attached',
  'available', 'average', 'awkward', 'bargain', 'bruise', 'category', 'cemetery', 'committee', 'communicate', 'community',
  'competition', 'conscience', 'conscious', 'controversy', 'convenience', 'correspond', 'criticise', 'curiosity', 'definite', 'desperate',
  'determined', 'develop', 'dictionary', 'disastrous', 'embarrass', 'environment', 'equip', 'equipped', 'equipment', 'especially',
  'exaggerate', 'excellent', 'existence', 'explanation', 'familiar', 'foreign', 'forty', 'frequently', 'government', 'guarantee',
  'harass', 'hindrance', 'identity', 'immediate', 'immediately', 'individual', 'interfere', 'interrupt', 'language', 'leisure',
  'lightning', 'marvellous', 'mischievous', 'muscle', 'necessary', 'neighbour', 'nuisance', 'occupy', 'occur', 'opportunity',
  'parliament', 'persuade', 'physical', 'prejudice', 'privilege', 'profession', 'programme', 'pronunciation', 'queue', 'recognise',
  'recommend', 'relevant', 'restaurant', 'rhyme', 'rhythm', 'sacrifice', 'secretary', 'shoulder', 'signature', 'sincere',
  'sincerely', 'soldier', 'stomach', 'sufficient', 'suggest', 'symbol', 'system', 'temperature', 'thorough', 'twelfth',
  'variety', 'vegetable', 'vehicle', 'yacht',
].sort();
const WORD_SET = new Map(WORDS.map((w) => [w.toLowerCase(), w]));

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data, null, 2), { status, headers: { ...JSON_HEADERS, ...extra } });
const err = (status, message) => json({ error: message }, status);
const fail = (status, message) => Object.assign(new Error(message), { status });

function filesReady(env) {
  const b = env && env.FAMILY_FILES;
  return !!(b && typeof b.put === 'function' && typeof b.get === 'function');
}

export function pageCount(pages) {
  if (!pages) return null;
  const m = String(pages).match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 2000) return null;
  return b - a + 1;
}

/** Fill page_count from a range and canon the child. Mutates `values`. */
export function prepareReading(values, existing = {}) {
  const child = values.child !== undefined ? values.child : existing.child;
  if (values.child !== undefined || !existing.child) {
    const named = canonChild(child);
    if (!named) return { error: 'child must be one of: ' + CONFIG.kids.map((k) => k.name).join(', ') };
    values.child = named;
  }
  const pages = values.pages !== undefined ? values.pages : existing.pages;
  // A new page range replaces a stored count unless the caller sent one.
  const count = values.page_count !== undefined ? values.page_count : (values.pages !== undefined ? null : existing.page_count);
  if ((count === null || count === undefined) && pages) {
    const n = pageCount(pages);
    if (n) values.page_count = n;
  }
  return {};
}

export function versionInfo(env) {
  const full = String((env && env.CF_PAGES_COMMIT_SHA) || '').trim();
  return {
    sha: full ? full.slice(0, 7) : 'dev',
    sha_full: full || null,
    changes: null,
    changes_file: null,
  };
}

export function normaliseLayout(input, extraIds = []) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Body must be a JSON object' };
  const orderIn = input.order, hiddenIn = input.hidden || [];
  if (!Array.isArray(orderIn) || !Array.isArray(hiddenIn)) return { error: 'order and hidden must be arrays' };
  if (orderIn.some((x) => typeof x !== 'string') || hiddenIn.some((x) => typeof x !== 'string')) return { error: 'section ids must be strings' };
  const extras = new Set((extraIds || []).filter((id) => EXTRA_ID.test(id)));
  if ([...orderIn, ...hiddenIn].some((id) => !LAYOUT_SECTIONS.includes(id) && !EXTRA_ID.test(id))) return { error: 'unknown section' };
  // A custom section that has been deleted is dropped. Custom sections are not hidden here.
  const order = orderIn.filter((id) => LAYOUT_SECTIONS.includes(id) || extras.has(id));
  const hidden = hiddenIn.filter((id) => LAYOUT_SECTIONS.includes(id));
  const all = [...order, ...hidden];
  if (new Set(all).size !== all.length) return { error: 'list every section once' };
  for (const id of LAYOUT_SECTIONS) if (!all.includes(id)) return { error: 'missing section ' + id };
  return { order, hidden };
}

/** Keep a person's saved order when the section list changes. Retired ids drop out; new ones are appended. */
export function reconcileLayout(orderIn, hiddenIn, extraIds = []) {
  const extras = new Set((extraIds || []).filter((id) => EXTRA_ID.test(String(id))));
  const allow = (id) => LAYOUT_SECTIONS.includes(id) || extras.has(id);
  const hidden = [];
  const hiddenSeen = new Set();
  for (const id of Array.isArray(hiddenIn) ? hiddenIn : []) {
    if (typeof id !== 'string' || hiddenSeen.has(id) || !LAYOUT_SECTIONS.includes(id)) continue;
    hiddenSeen.add(id);
    hidden.push(id);
  }
  const order = [];
  const seen = new Set();
  for (const id of Array.isArray(orderIn) ? orderIn : []) {
    if (typeof id !== 'string' || seen.has(id) || hiddenSeen.has(id)) continue;
    if (RETIRED_SECTIONS.has(id) || !allow(id)) continue;
    seen.add(id);
    order.push(id);
  }
  for (const id of LAYOUT_SECTIONS) {
    if (seen.has(id) || hiddenSeen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }
  return { order, hidden };
}

function cleanTitle(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

function extraIdSet(extras) {
  return new Set((extras || []).map((e) => e && e.id).filter((id) => EXTRA_ID.test(id)));
}

function pinOk(pin, ids) {
  if (typeof pin !== 'string') return false;
  if (pin.startsWith('sec:')) {
    const id = pin.slice(4);
    return id !== 'cal' && (LAYOUT_SECTIONS.includes(id) || ids.has(id));
  }
  if (pin.startsWith('tab:')) return LEARN_TABS.includes(pin.slice(4));
  return false;
}

/** Merge a config PATCH onto the current shared page settings. */
export function normaliseConfigPatch(input, current) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Body must be a JSON object' };
  const known = ['title', 'titles', 'pins', 'hidden_tabs', 'removed', 'extras'];
  for (const key of Object.keys(input)) if (!known.includes(key)) return { error: 'unknown field ' + key };
  const base = current || {};
  const next = {
    title: base.title || null,
    titles: { ...(base.titles || {}) },
    pins: [...(base.pins || [])],
    hidden_tabs: [...(base.hidden_tabs || [])],
    removed: [...(base.removed || [])],
    extras: (base.extras || []).map((e) => ({ ...e })),
  };
  if (Object.prototype.hasOwnProperty.call(input, 'title')) {
    if (input.title === null || input.title === '') next.title = null;
    else {
      const title = cleanTitle(input.title);
      if (!title || title.length > TITLE_MAX) return { error: 'title must be 1–80 characters' };
      next.title = title;
    }
  }
  if (Object.prototype.hasOwnProperty.call(input, 'extras')) {
    if (!Array.isArray(input.extras)) return { error: 'extras must be an array' };
    if (input.extras.length > 8) return { error: 'too many sections' };
    const extras = [];
    const seen = new Set();
    for (const raw of input.extras) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'bad section' };
      const id = String(raw.id || '');
      if (!EXTRA_ID.test(id) || seen.has(id)) return { error: 'bad section id' };
      seen.add(id);
      const title = cleanTitle(raw.title);
      if (!title || title.length > TITLE_MAX) return { error: 'section title is required' };
      if (raw.kind && raw.kind !== 'notes') return { error: 'section kind must be notes' };
      extras.push({ id, title, kind: 'notes' });
    }
    next.extras = extras;
  }
  const ids = extraIdSet(next.extras);
  if (Object.prototype.hasOwnProperty.call(input, 'titles')) {
    if (!input.titles || typeof input.titles !== 'object' || Array.isArray(input.titles)) return { error: 'titles must be an object' };
    const map = {};
    const entries = Object.entries(input.titles);
    if (entries.length > 40) return { error: 'too many titles' };
    for (const [id, val] of entries) {
      if (!LAYOUT_SECTIONS.includes(id) && !ids.has(id)) return { error: 'unknown section ' + id };
      if (val === null || val === '') continue;
      const title = cleanTitle(val);
      if (!title || title.length > TITLE_MAX) return { error: 'a section title is too long' };
      map[id] = title;
    }
    next.titles = map;
  } else {
    next.titles = Object.fromEntries(Object.entries(next.titles).filter(([id]) => LAYOUT_SECTIONS.includes(id) || ids.has(id)));
  }
  if (Object.prototype.hasOwnProperty.call(input, 'removed')) {
    if (!Array.isArray(input.removed)) return { error: 'removed must be an array' };
    const removed = [];
    for (const id of input.removed) {
      if (typeof id !== 'string' || !LAYOUT_SECTIONS.includes(id)) return { error: 'unknown section ' + id };
      if (id === 'cal') return { error: 'the calendar stays on the page' };
      if (!removed.includes(id)) removed.push(id);
    }
    if (removed.length >= LAYOUT_SECTIONS.length - 1) return { error: 'keep at least the calendar' };
    next.removed = removed;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'hidden_tabs')) {
    if (!Array.isArray(input.hidden_tabs)) return { error: 'hidden_tabs must be an array' };
    const tabs = [];
    for (const id of input.hidden_tabs) {
      if (typeof id !== 'string' || !LEARN_TABS.includes(id)) return { error: 'unknown tab ' + id };
      if (!tabs.includes(id)) tabs.push(id);
    }
    if (tabs.length >= LEARN_TABS.length) return { error: 'keep at least one tab' };
    next.hidden_tabs = tabs;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'pins')) {
    if (!Array.isArray(input.pins)) return { error: 'pins must be an array' };
    if (input.pins.length > PIN_MAX) return { error: 'Only 2 pins allowed' };
    if (new Set(input.pins).size !== input.pins.length) return { error: 'duplicate pin' };
    for (const pin of input.pins) if (!pinOk(pin, ids)) return { error: 'unknown pin' };
    next.pins = input.pins.slice();
  } else {
    next.pins = next.pins.filter((pin) => pinOk(pin, ids));
  }
  return { value: next };
}

export function normalIsbn(value) {
  const raw = String(value || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (/^\d{13}$/.test(raw) || /^\d{9}[\dX]$/.test(raw)) return raw;
  return '';
}

/** Pull a title, author and ISBN out of a model's text. The raw text is not returned. */
export function parseCoverText(text) {
  const raw = String(text || '');
  let title = '', author = '', isbn = '';
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const data = JSON.parse(match[0]);
      title = cleanTitle(data.title);
      author = cleanTitle(data.author);
      isbn = normalIsbn(data.isbn);
    } catch { /* the model didn't return JSON */ }
  }
  if (!isbn) {
    const found = raw.match(/\b97[89][-\s]?\d[-\s\d]{8,14}\d\b/) || raw.match(/\b\d[-\s\d]{8,12}[\dXx]\b/);
    if (found) isbn = normalIsbn(found[0]);
  }
  return { title: title.slice(0, 200), author: author.slice(0, 200), isbn };
}

/** Open Library books API (`jscmd=data`) -> {title, author} or null. */
export function parseOpenLibrary(data, isbn) {
  if (!data || typeof data !== 'object') return null;
  const book = data['ISBN:' + isbn] || data[isbn] || null;
  if (!book || typeof book !== 'object' || !book.title) return null;
  const names = Array.isArray(book.authors) ? book.authors.map((a) => a && a.name).filter(Boolean) : [];
  return { title: cleanTitle(book.title).slice(0, 200), author: cleanTitle(names.join(', ')).slice(0, 200) };
}

function ascii(bytes, start, len) {
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(bytes[start + i] || 0);
  return s;
}

/** Sniff an upload. Trust the bytes, not the browser's type. */
export function sniffFile(name, bytes) {
  if (!bytes || !bytes.byteLength) return { error: 'File is empty' };
  if (bytes.byteLength > FILE_MAX_BYTES) return { error: 'File is too large (max 8 MB)' };
  const b = bytes;
  let mime = null, ext = null;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) { mime = 'image/png'; ext = 'png'; }
  else if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) { mime = 'image/jpeg'; ext = 'jpg'; }
  else if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) { mime = 'image/gif'; ext = 'gif'; }
  else if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') { mime = 'image/webp'; ext = 'webp'; }
  else if (b.length >= 5 && ascii(b, 0, 5) === '%PDF-') { mime = 'application/pdf'; ext = 'pdf'; }
  else return { error: 'File must be a JPEG, PNG, WEBP, GIF or PDF' };
  const base = String(name || 'file').split(/[/\\]/).pop().replace(/[^\w.\- ]+/g, '').replace(/^\.+/, '').slice(0, 80) || 'file';
  const filename = base.toLowerCase().endsWith('.' + ext) ? base : (base.replace(/\.[^.]+$/, '') || 'file') + '.' + ext;
  return { mime, filename, bytes: b.byteLength };
}

function fileView(row, who, env) {
  if (!row) return null;
  const path = `/api/family/files/${row.id}`;
  const base = String((env && env.PUBLIC_BASE_URL) || CONFIG.publicBaseUrl).replace(/\/$/, '');
  return {
    id: row.id,
    filename: row.filename,
    content_type: row.content_type,
    bytes: row.bytes,
    target_kind: row.target_kind,
    target_id: row.target_id,
    created_by: row.created_by,
    created_at: row.created_at,
    url: path,
    href: `${base}${path}`,
  };
}

function parseWordList(raw) {
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.map((w) => String(w)) : [];
  } catch { return []; }
}

async function readJson(request) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 100_000) throw fail(413, 'Body too large');
  const ct = request.headers.get('Content-Type') || '';
  if (!ct.includes('application/json')) throw fail(415, 'Content-Type must be application/json');
  const text = await request.text();
  if (text.length > 100_000) throw fail(413, 'Body too large');
  try { return JSON.parse(text || '{}'); } catch { throw fail(400, 'Invalid JSON'); }
}

export async function handleFamilyRoute(context, who, resource, idRaw, rest) {
  if (resource === 'version' && !idRaw) return version(context);
  if (resource === 'words' && !idRaw) return words(context, who);
  if (resource === 'layout' && !idRaw) return layout(context, who);
  if (resource === 'activity') return activity(context, who, idRaw, rest);
  if (resource === 'files') return files(context, who, idRaw, rest);
  if (resource === 'config' && !idRaw) return pageConfig(context, who);
  return null;
}

function version(context) {
  if (context.request.method !== 'GET') return err(405, 'Method not allowed');
  return json(versionInfo(context.env));
}

async function words(context, who) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT child, word FROM family_word_ticks WHERE known = 1`).all();
    const known = {};
    for (const kid of CONFIG.kids) known[kid.name] = [];
    for (const r of results) {
      const c = canonChild(r.child);
      if (c && WORD_SET.has(String(r.word).toLowerCase())) known[c].push(WORD_SET.get(String(r.word).toLowerCase()));
    }
    for (const name of Object.keys(known)) known[name].sort();
    return json({ list: WORDS, count: WORDS.length, known });
  }
  if (method === 'POST') return setWord(env, who, await readJson(request));
  return err(405, 'Method not allowed');
}

/** Tick or untick one statutory word and mirror it onto that child's word-list spellings. */
export async function setWord(env, who, data) {
  const child = canonChild(data && data.child);
  if (!child) return err(400, 'child must be one of: ' + CONFIG.kids.map((k) => k.name).join(', '));
  const word = WORD_SET.get(String((data && data.word) || '').trim().toLowerCase());
  if (!word) return err(400, 'word is not on the Year 5–6 statutory list');
  const known = !(data && (data.known === false || data.known === 0 || data.known === '0' || data.known === 'false'));
  let date = data && data.date ? String(data.date) : new Date().toISOString().slice(0, 10);
  if (!DATE_RE.test(date)) return err(400, 'date must be YYYY-MM-DD');

  await env.DB.prepare(
    `INSERT INTO family_word_ticks (child, word, known, updated_at) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
     ON CONFLICT(child, word) DO UPDATE SET known = excluded.known, updated_at = excluded.updated_at`
  ).bind(child, word, known ? 1 : 0).run();

  const item = await env.DB.prepare(
    `SELECT * FROM family_items WHERE type = 'homework' AND subject = 'spelling' AND source = 'word-list'
       AND child = ? COLLATE NOCASE AND status != 'cancelled' ORDER BY id DESC LIMIT 1`
  ).bind(child).first();
  let words = item ? parseWordList(item.words) : [];
  const has = words.some((w) => w.toLowerCase() === word.toLowerCase());
  if (known && !has) words = [...words, word];
  if (!known && has) words = words.filter((w) => w.toLowerCase() !== word.toLowerCase());
  const wordsJson = words.length ? JSON.stringify(words) : null;
  let spellingId = item ? item.id : null;
  if (item && (known ? !has : has)) {
    await env.DB.prepare(`UPDATE family_items SET words = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`).bind(wordsJson, item.id).run();
  } else if (!item && known) {
    const row = await env.DB.prepare(
      `INSERT INTO family_items (type, title, child, due_date, set_date, subject, words, status, source, recurrence, created_by)
       VALUES ('homework', 'Word list', ?, ?, ?, 'spelling', ?, 'todo', 'word-list', 'none', ?) RETURNING id`
    ).bind(child, date, date, JSON.stringify([word]), who.label).first();
    spellingId = row.id;
    words = [word];
  }
  return json({ child, word, known, spelling_id: spellingId, words });
}

async function layout(context, who) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (!who.email) return err(403, 'Layout is saved per signed-in person');
  const email = String(who.email).toLowerCase();
  if (method === 'GET') {
    const row = await env.DB.prepare(`SELECT sections, hidden FROM family_layout WHERE email = ?`).bind(email).first();
    if (!row) return json({ order: LAYOUT_SECTIONS, hidden: [], custom: false });
    let order = [], hidden = [];
    try { order = JSON.parse(row.sections); hidden = JSON.parse(row.hidden); } catch { /* fall through */ }
    const known = (Array.isArray(order) ? order : []).concat(Array.isArray(hidden) ? hidden : []);
    const recognised = known.some((id) => LAYOUT_SECTIONS.includes(id) || RETIRED_SECTIONS.has(id) || EXTRA_ID.test(String(id)));
    if (!recognised) return json({ order: LAYOUT_SECTIONS, hidden: [], custom: false });
    const check = reconcileLayout(order, hidden, await extraIdList(env));
    return json({ order: check.order, hidden: check.hidden, custom: true });
  }
  if (method === 'DELETE') {
    await env.DB.prepare(`DELETE FROM family_layout WHERE email = ?`).bind(email).run();
    return json({ order: LAYOUT_SECTIONS, hidden: [], custom: false });
  }
  if (method === 'PUT') {
    const body = await readJson(request);
    const check = normaliseLayout(body, await extraIdList(env));
    if (check.error) return err(400, check.error);
    await env.DB.prepare(
      `INSERT INTO family_layout (email, sections, hidden, updated_at) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
       ON CONFLICT(email) DO UPDATE SET sections = excluded.sections, hidden = excluded.hidden, updated_at = excluded.updated_at`
    ).bind(email, JSON.stringify(check.order), JSON.stringify(check.hidden)).run();
    return json({ order: check.order, hidden: check.hidden, custom: true });
  }
  return err(405, 'Method not allowed');
}

function checkUndo(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return 'undo must be an object';
  if (spec.op === 'word') {
    if (!canonChild(spec.body && spec.body.child) || !WORD_SET.has(String((spec.body && spec.body.word) || '').toLowerCase())) return 'undo word is not valid';
    return null;
  }
  if (!['patch', 'delete', 'insert'].includes(spec.op)) return 'undo op must be patch, delete, insert or word';
  if (!UNDO_RESOURCES.includes(spec.resource)) return 'undo resource is not allowed';
  if (spec.op === 'insert') {
    if (!spec.body || typeof spec.body !== 'object' || Array.isArray(spec.body)) return 'undo insert needs a body';
    return null;
  }
  const id = Number(spec.id);
  if (!Number.isInteger(id) || id < 1) return 'undo id is not valid';
  if (spec.op === 'patch' && (!spec.body || typeof spec.body !== 'object' || Array.isArray(spec.body))) return 'undo patch needs a body';
  return null;
}

async function runUndo(env, who, spec) {
  const problem = checkUndo(spec);
  if (problem) return err(400, problem);
  if (spec.op === 'word') return setWord(env, who, spec.body || {});
  const res = RESOURCES.family[spec.resource];
  if (res && res.table === 'family_notes' && (spec.op === 'delete' || spec.op === 'patch')) {
    try {
      const existing = await env.DB.prepare(`SELECT id, created_by, pin_scope FROM family_notes WHERE id = ?`).bind(Number(spec.id)).first();
      if (existing && existing.pin_scope === 'private' && !viewerOwns(who, existing.created_by)) return err(404, 'Not found');
    } catch (e) {
      if (!/no such column/i.test(String(e && e.message || e))) throw e;
    }
  }
  if (spec.op === 'delete') {
    const r = await env.DB.prepare(`DELETE FROM ${res.table} WHERE id = ?`).bind(Number(spec.id)).run();
    if (!(r.meta && r.meta.changes)) return err(404, 'Nothing to undo: that item has already gone');
    if (spec.resource === 'items' || spec.resource === 'events') await forgetFiles(env, spec.resource === 'items' ? 'item' : 'event', Number(spec.id));
    return json({ restored: true, deleted: Number(spec.id) });
  }
  if (spec.op === 'patch') {
    const existing = await env.DB.prepare(`SELECT * FROM ${res.table} WHERE id = ?`).bind(Number(spec.id)).first();
    if (!existing) return err(404, 'Nothing to undo: that item has already gone');
    const { values, error } = normalise(res, spec.body, true);
    if (error) return err(400, error);
    if (res.table === 'family_reading') {
      const p = prepareReading(values, existing);
      if (p.error) return err(400, p.error);
    }
    if (res.validate) { const v = res.validate({ ...existing, ...values }); if (v) return err(400, v); }
    const cols = Object.keys(values);
    if (cols.length) {
      await env.DB.prepare(`UPDATE ${res.table} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`)
        .bind(...cols.map((c) => values[c]), Number(spec.id)).run();
    }
    return json({ restored: true, id: Number(spec.id) });
  }
  const { values, error } = normalise(res, spec.body, false);
  if (error) return err(400, error);
  if (res.table === 'family_reading') {
    const p = prepareReading(values, {});
    if (p.error) return err(400, p.error);
  }
  if (res.validate) { const v = res.validate(values); if (v) return err(400, v); }
  values.created_by = who.label;
  const cols = Object.keys(values);
  const row = await env.DB.prepare(`INSERT INTO ${res.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`)
    .bind(...cols.map((c) => values[c])).first();
  return json({ restored: true, id: row.id });
}

function presentActivity(row) {
  let undo = null;
  try { undo = JSON.parse(row.undo_json); } catch { undo = null; }
  return { id: row.id, section: row.section, summary: row.summary, undo, created_at: row.created_at, undone: !!row.undone_at };
}

function viewerOwns(who, email) {
  const owned = String(email || '').trim().toLowerCase();
  if (!who || !owned) return false;
  const emailMatch = String(who.email || '').trim().toLowerCase();
  const labelMatch = String(who.label || '').trim().toLowerCase();
  return owned === emailMatch || owned === labelMatch;
}

function parseUndo(row) {
  try { return JSON.parse(row.undo_json); } catch { return null; }
}

// A "Just me" note stays out of the shared undo log. The owner is the note's created_by
// when the row is still there, otherwise the person who recorded the activity.
function notesActivityHidden(spec, live, activityEmail, who) {
  if (!spec || spec.resource !== 'notes') return false;
  if (live && live.pin_scope === 'private') return !viewerOwns(who, live.created_by);
  if (spec.body && spec.body.pin_scope === 'private') return !viewerOwns(who, activityEmail);
  return false;
}

async function privateNotesById(env, ids) {
  const unique = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))];
  if (!unique.length) return new Map();
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, created_by, pin_scope FROM family_notes WHERE id IN (${unique.map(() => '?').join(',')}) AND pin_scope = 'private'`
    ).bind(...unique).all();
    return new Map(results.map((row) => [row.id, row]));
  } catch (e) {
    if (/no such column/i.test(String(e && e.message || e))) return new Map();
    throw e;
  }
}

async function hiddenActivityIds(env, rows, who) {
  const specs = rows.map((row) => ({ row, spec: parseUndo(row) }));
  const ids = specs.filter((item) => item.spec && item.spec.resource === 'notes' && (item.spec.op === 'delete' || item.spec.op === 'patch')).map((item) => Number(item.spec.id));
  const live = await privateNotesById(env, ids);
  const hidden = new Set();
  for (const item of specs) {
    const note = item.spec && item.spec.resource === 'notes' ? live.get(Number(item.spec.id)) : null;
    if (notesActivityHidden(item.spec, note, item.row.email, who)) hidden.add(item.row.id);
  }
  return hidden;
}

async function activity(context, who, idRaw, rest) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (!idRaw) {
    if (method === 'GET') {
      await env.DB.prepare(`DELETE FROM family_activity WHERE created_at < strftime('%Y-%m-%dT%H:%M:%SZ','now', ?)`).bind(`-${ACTIVITY_DAYS} days`).run();
      const section = new URL(request.url).searchParams.get('section');
      const where = [`created_at >= strftime('%Y-%m-%dT%H:%M:%SZ','now', ?)`, 'undone_at IS NULL'];
      const binds = [`-${ACTIVITY_DAYS} days`];
      if (section) {
        if (!/^[a-z0-9_-]{1,40}$/.test(section)) return err(400, 'bad section');
        where.push('section = ?'); binds.push(section);
      }
      const { results } = await env.DB.prepare(`SELECT * FROM family_activity WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 40`).bind(...binds).all();
      const hidden = await hiddenActivityIds(env, results, who);
      const items = results.filter((row) => !hidden.has(row.id)).map(presentActivity);
      return json({ items, count: items.length, days: ACTIVITY_DAYS });
    }
    if (method === 'POST') {
      const body = await readJson(request);
      const section = String(body.section || '');
      const summary = String(body.summary || '').replace(/\s+/g, ' ').trim();
      if (!/^[a-z0-9_-]{1,40}$/.test(section)) return err(400, 'section is required');
      if (!summary || summary.length > 180) return err(400, 'summary is required (max 180 characters)');
      const problem = checkUndo(body.undo);
      if (problem) return err(400, problem);
      const undoJson = JSON.stringify(body.undo);
      if (undoJson.length > 20_000) return err(413, 'undo is too large');
      const row = await env.DB.prepare(
        `INSERT INTO family_activity (email, section, summary, undo_json) VALUES (?, ?, ?, ?) RETURNING *`
      ).bind(who.email || who.label || '', section, summary, undoJson).first();
      return json(presentActivity(row), 201);
    }
    return err(405, 'Method not allowed');
  }
  if (!/^\d+$/.test(idRaw) || (rest.length && !(rest.length === 1 && rest[0] === 'restore'))) return err(404, 'Unknown resource');
  const id = Number(idRaw);
  if (method !== 'POST' || rest[0] !== 'restore') return err(405, 'Method not allowed');
  const row = await env.DB.prepare(`SELECT * FROM family_activity WHERE id = ?`).bind(id).first();
  if (!row) return err(404, 'Not found');
  if (row.undone_at) return err(409, 'Already restored');
  let spec; try { spec = JSON.parse(row.undo_json); } catch { return err(400, 'Stored undo is unreadable'); }
  const hidden = await hiddenActivityIds(env, [row], who);
  if (hidden.has(row.id)) return err(404, 'Not found');
  let before = null;
  if ((spec.op === 'delete' || spec.op === 'patch') && spec.resource && spec.id) {
    before = await loadResourceRow(env, spec.resource, Number(spec.id));
  }
  const result = await runUndo(env, who, spec);
  if (result.status !== 200) return result;
  await env.DB.prepare(`UPDATE family_activity SET undone_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`).bind(id).run();
  const payload = await result.json();
  const undoActivity = await recordReverse(env, who, row.section, spec, payload, before);
  return json({ ...payload, activity_id: id, undo_activity: undoActivity });
}

function apiSnapshot(resource, row) {
  const res = RESOURCES.family[resource];
  if (!res || !row) return null;
  const view = present(res, row);
  for (const key of ['id', 'created_by', 'created_at', 'updated_at', 'amount_cents']) delete view[key];
  return view;
}

async function loadResourceRow(env, resource, id) {
  const res = RESOURCES.family[resource];
  if (!res || !Number.isInteger(id) || id < 1) return null;
  return env.DB.prepare(`SELECT * FROM ${res.table} WHERE id = ?`).bind(id).first();
}

function labelOf(body) {
  if (!body || typeof body !== 'object') return 'item';
  return cleanTitle(body.title || body.book || body.name || body.label || 'item').slice(0, 80) || 'item';
}

/** After a restore, store the opposite action so that restore has its own Undo. */
async function recordReverse(env, who, section, spec, payload, before) {
  let reverse = null;
  let summary = 'Restored';
  if (spec.op === 'insert' && payload && payload.id) {
    reverse = { op: 'delete', resource: spec.resource, id: payload.id };
    summary = 'Restored ' + labelOf(spec.body);
  } else if (spec.op === 'delete' && before) {
    const body = apiSnapshot(spec.resource, before);
    if (body) reverse = { op: 'insert', resource: spec.resource, body };
    summary = 'Undid restore';
  } else if (spec.op === 'patch' && before && spec.body) {
    const snap = apiSnapshot(spec.resource, before) || {};
    const body = {};
    for (const key of Object.keys(spec.body)) if (Object.prototype.hasOwnProperty.call(snap, key)) body[key] = snap[key];
    if (Object.keys(body).length) reverse = { op: 'patch', resource: spec.resource, id: Number(spec.id), body };
  }
  if (!reverse || checkUndo(reverse)) return null;
  try {
    const saved = await env.DB.prepare(
      `INSERT INTO family_activity (email, section, summary, undo_json) VALUES (?, ?, ?, ?) RETURNING *`
    ).bind(who.email || who.label || '', section || 'notes', summary.slice(0, 180), JSON.stringify(reverse)).first();
    return presentActivity(saved);
  } catch { return null; }
}

async function files(context, who, idRaw, rest) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (rest.length) return err(404, 'Unknown resource');
  if (!idRaw) {
    if (method === 'GET') {
      const url = new URL(request.url);
      const kind = url.searchParams.get('target_kind');
      const target = url.searchParams.get('target_id');
      const where = [], binds = [];
      if (kind) {
        if (!FILE_KINDS.includes(kind)) return err(400, 'target_kind must be item, event or chat');
        where.push('target_kind = ?'); binds.push(kind);
      }
      if (target) {
        if (!/^\d+$/.test(target)) return err(400, 'target_id must be an id');
        where.push('target_id = ?'); binds.push(Number(target));
      }
      const { results } = await env.DB.prepare(`SELECT * FROM family_files${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY id ASC LIMIT 500`).bind(...binds).all();
      return json({ items: results.map((r) => fileView(r, who, env)), count: results.length });
    }
    if (method === 'POST') return uploadFile(context, who);
    return err(405, 'Method not allowed');
  }
  if (!/^\d+$/.test(idRaw)) return err(400, 'Invalid id');
  const id = Number(idRaw);
  const row = await env.DB.prepare(`SELECT * FROM family_files WHERE id = ?`).bind(id).first();
  if (method === 'GET') return sendFile(env, row);
  if (method === 'DELETE') {
    if (!row) return err(404, 'Not found');
    // Only the uploader may delete. A parent delete still clears its files (forgetFiles).
    if (row.created_by && who && who.label && row.created_by !== who.label) return err(403, 'You can only delete files you uploaded');
    await forgetObject(env, row.r2_key);
    await env.DB.prepare(`DELETE FROM family_files WHERE id = ?`).bind(id).run();
    return json({ deleted: id });
  }
  return err(405, 'Method not allowed');
}

async function uploadFile(context, who) {
  const { request, env } = context;
  if (!filesReady(env)) return err(503, "File storage isn't set up yet");
  const ct = request.headers.get('Content-Type') || '';
  if (!/multipart\/form-data/i.test(ct)) return err(415, 'Content-Type must be multipart/form-data');
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > FILE_MAX_BYTES + 50_000) return err(413, 'File is too large (max 8 MB)');
  let form;
  try { form = await request.formData(); } catch { return err(400, 'Could not read the upload'); }
  const kind = String(form.get('target_kind') || '');
  if (!FILE_KINDS.includes(kind)) return err(400, 'target_kind must be item, event or chat');
  let targetId = null;
  const rawTarget = form.get('target_id');
  if (rawTarget !== null && String(rawTarget) !== '') {
    if (!/^\d+$/.test(String(rawTarget)) || Number(rawTarget) < 1) return err(400, 'target_id must be an id');
    targetId = Number(rawTarget);
    const table = kind === 'item' ? 'family_items' : kind === 'event' ? 'family_events' : null;
    if (table) {
      const parent = await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ?`).bind(targetId).first();
      if (!parent) return err(400, 'That ' + kind + ' does not exist');
    }
  } else if (kind !== 'chat') return err(400, 'target_id is required');
  const file = form.get('file');
  if (!file || typeof file !== 'object' || typeof file.arrayBuffer !== 'function') return err(400, 'file is required');
  if (file.size > FILE_MAX_BYTES) return err(413, 'File is too large (max 8 MB)');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffFile(file.name, bytes);
  if (sniffed.error) return err(400, sniffed.error);
  if (targetId) {
    const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM family_files WHERE target_kind = ? AND target_id = ?`).bind(kind, targetId).first();
    if (n >= FILE_PER_TARGET) return err(400, 'That already has the maximum of ' + FILE_PER_TARGET + ' files');
  }
  const key = `family/${kind}/${crypto.randomUUID()}`;
  try {
    await env.FAMILY_FILES.put(key, bytes, {
      metadata: { filename: sniffed.filename, content_type: sniffed.mime, bytes: sniffed.bytes, created_by: who.label || '' },
    });
  } catch (e) {
    console.error('family file put failed', e && e.message);
    return err(503, "File storage isn't set up yet");
  }
  try {
    const row = await env.DB.prepare(
      `INSERT INTO family_files (target_kind, target_id, filename, content_type, bytes, r2_key, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
    ).bind(kind, targetId, sniffed.filename, sniffed.mime, sniffed.bytes, key, who.label).first();
    return json(fileView(row, who, env), 201);
  } catch (e) {
    await forgetObject(env, key);
    throw e;
  }
}

async function sendFile(env, row) {
  if (!row) return err(404, 'Not found');
  if (!filesReady(env)) return err(503, "File storage isn't set up yet");
  const bytes = await env.FAMILY_FILES.get(row.r2_key, { type: 'arrayBuffer' });
  if (!bytes) return err(404, 'File contents are missing');
  const filename = String(row.filename || 'file').replace(/[^\w.\- ]+/g, '_') || 'file';
  const headers = {
    'Content-Type': row.content_type || 'application/octet-stream',
    'Content-Length': String(row.bytes || bytes.byteLength || ''),
    'Content-Disposition': `inline; filename="${filename}"`,
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (!headers['Content-Length']) delete headers['Content-Length'];
  return new Response(bytes, { status: 200, headers });
}

async function forgetObject(env, key) {
  if (!key || !filesReady(env) || typeof env.FAMILY_FILES.delete !== 'function') return;
  try { await env.FAMILY_FILES.delete(key); } catch (e) { console.error('family file delete failed', e && e.message); }
}

/** Drop file rows (and the KV values, when the namespace is there) for a deleted parent. Never throws. */
export async function forgetFiles(env, kind, id) {
  if (!kind || !id || !env || !env.DB) return;
  try {
    const { results } = await env.DB.prepare(`SELECT id, r2_key FROM family_files WHERE target_kind = ? AND target_id = ?`).bind(kind, id).all();
    for (const r of results) await forgetObject(env, r.r2_key);
    if (results.length) await env.DB.prepare(`DELETE FROM family_files WHERE target_kind = ? AND target_id = ?`).bind(kind, id).run();
  } catch (e) { console.error('forget files', e && e.message); }
}

/** Link a staged chat upload onto a new message. Returns the file row, or an error Response. */
export async function takeChatAttachment(env, who, fileId) {
  const id = Number(fileId);
  if (!Number.isInteger(id) || id < 1) return err(400, 'attachment_id must be a file id');
  const row = await env.DB.prepare(`SELECT * FROM family_files WHERE id = ?`).bind(id).first();
  if (!row || row.target_kind !== 'chat' || row.target_id) return err(400, 'attachment not found');
  if (row.created_by && who && row.created_by !== who.label && who.type !== 'bot') return err(403, 'That attachment belongs to someone else');
  return row;
}

export async function linkChatAttachment(env, fileId, messageId) {
  await env.DB.prepare(`UPDATE family_files SET target_id = ? WHERE id = ? AND target_kind = 'chat' AND target_id IS NULL`).bind(messageId, fileId).run();
}

/** Add `attachment` (or null) to each chat message. Safe when the files table is missing. */
export async function decorateChat(env, who, items) {
  const blank = items.map((m) => ({ ...m, attachment: null }));
  if (!items.length || !env || !env.DB) return blank;
  try {
    const ids = items.map((m) => m.id).filter((id) => Number.isInteger(id));
    if (!ids.length) return blank;
    const { results } = await env.DB.prepare(
      `SELECT * FROM family_files WHERE target_kind = 'chat' AND target_id IN (${ids.map(() => '?').join(',')})`
    ).bind(...ids).all();
    const byMsg = new Map(results.map((r) => [r.target_id, r]));
    return items.map((m) => ({ ...m, attachment: fileView(byMsg.get(m.id), who, env) }));
  } catch (e) {
    console.error('decorate chat', e && e.message);
    return blank;
  }
}

function ownerEmail() {
  return CONFIG.parents[0] ? CONFIG.parents[0].email : '';
}

export function isPageOwner(env, who) {
  const owner = ownerEmail();
  return !!(owner && who && who.type === 'human' && String(who.email || '').toLowerCase() === owner);
}

async function extraIdList(env) {
  try {
    const row = await env.DB.prepare(`SELECT extras FROM family_config WHERE id = 1`).first();
    const extras = row && row.extras ? JSON.parse(row.extras) : [];
    return Array.isArray(extras) ? extras.map((e) => e && e.id).filter(Boolean) : [];
  } catch { return []; }
}

function readJsonCol(raw, fallback) {
  try {
    const value = JSON.parse(raw);
    return value == null ? fallback : value;
  } catch { return fallback; }
}

function configView(row, env, who) {
  const current = {
    title: row && row.title ? row.title : null,
    titles: readJsonCol(row && row.titles, {}),
    pins: readJsonCol(row && row.pins, []),
    hidden_tabs: readJsonCol(row && row.hidden_tabs, []),
    removed: readJsonCol(row && row.removed, []),
    extras: readJsonCol(row && row.extras, []),
  };
  const checked = normaliseConfigPatch({}, current);
  const value = checked.error ? { title: null, titles: {}, pins: [], hidden_tabs: [], removed: [], extras: [] } : checked.value;
  return { ...value, can_edit: isPageOwner(env, who), can_scan: bookScanEnabled(env) };
}

async function pageConfig(context, who) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (method === 'GET') {
    const row = await env.DB.prepare(`SELECT * FROM family_config WHERE id = 1`).first();
    return json(configView(row, env, who));
  }
  if (method !== 'PATCH' && method !== 'PUT') return err(405, 'Method not allowed');
  if (!who.email) return err(403, 'Page settings are changed by a signed-in person');
  const body = await readJson(request);
  const structural = ['title', 'titles', 'removed', 'extras'].filter((key) => Object.prototype.hasOwnProperty.call(body, key));
  if (structural.length && !isPageOwner(env, who)) return err(403, 'Only the page owner can change the page name and sections');
  let row = await env.DB.prepare(`SELECT * FROM family_config WHERE id = 1`).first();
  if (!row) {
    await env.DB.prepare(`INSERT INTO family_config (id) VALUES (1)`).run();
    row = await env.DB.prepare(`SELECT * FROM family_config WHERE id = 1`).first();
  }
  const current = configView(row, env, who);
  const check = normaliseConfigPatch(body, current);
  if (check.error) return err(400, check.error);
  const value = check.value;
  await env.DB.prepare(
    `UPDATE family_config SET title = ?, titles = ?, pins = ?, hidden_tabs = ?, removed = ?, extras = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = 1`
  ).bind(
    value.title, JSON.stringify(value.titles), JSON.stringify(value.pins),
    JSON.stringify(value.hidden_tabs), JSON.stringify(value.removed), JSON.stringify(value.extras),
  ).run();
  return json({ ...value, can_edit: isPageOwner(env, who), can_scan: bookScanEnabled(env) });
}

function londonNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: CONFIG.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function readerCode(who) {
  return readerInitial(who && who.email);
}

export async function lookupIsbn(isbn) {
  const url = 'https://openlibrary.org/api/books?bibkeys=ISBN:' + encodeURIComponent(isbn) + '&format=json&jscmd=data';
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Family hub reading lookup' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return parseOpenLibrary(await res.json(), isbn);
  } catch { return null; }
}

async function readCover(env, bytes) {
  if (!env.AI || typeof env.AI.run !== 'function') return { unavailable: true };
  try {
    const result = await env.AI.run(COVER_MODEL, {
      image: [...bytes],
      prompt: 'This is a photo of a book cover or title page. Reply with JSON only: {"title":"","author":"","isbn":""}. Use empty strings when a field is not readable. Do not add any other text.',
      max_tokens: 240,
    });
    const text = typeof result === 'string' ? result : String((result && (result.description || result.response || result.output)) || '');
    return parseCoverText(text);
  } catch {
    console.error('reading scan failed');
    return { unavailable: true };
  }
}

/**
 * Read a book photo or an ISBN. The picture is never written to D1 or KV.
 * `POST` JSON `{isbn}` or multipart field `file`.
 */
export async function scanReading(context, who) {
  const { request, env } = context;
  if (request.method !== 'POST') return err(405, 'Method not allowed');
  const when = londonNow();
  const reader = readerCode(who);
  const ct = request.headers.get('Content-Type') || '';
  let title = '', author = '', isbn = '', source = null, warning = null;
  if (ct.includes('application/json')) {
    const body = await readJson(request);
    isbn = normalIsbn(body.isbn);
    if (!isbn) return err(400, 'isbn must be 10 or 13 digits');
    const found = await lookupIsbn(isbn);
    if (found && found.title) { title = found.title; author = found.author || ''; source = 'openlibrary'; }
    else warning = 'No book found for that number. Type the title instead. Nothing was saved.';
  } else if (/multipart\/form-data/i.test(ct)) {
    if (!CONFIG.features.bookPhotoAI) {
      return json({ title: '', author: '', isbn: null, date: when.date, time: when.time, reader, source: null, warning: 'Book-photo fill-in is turned off. Type the title. The photo was not kept.' });
    }
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > SCAN_MAX_BYTES + 80_000) return err(413, 'Photo is too large');
    let form;
    try { form = await request.formData(); } catch { return err(400, 'Could not read the photo'); }
    const file = form.get('file');
    if (!file || typeof file !== 'object' || typeof file.arrayBuffer !== 'function') return err(400, 'file is required');
    if (file.size > SCAN_MAX_BYTES) return err(413, 'Photo is too large');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniffed = sniffFile(file.name || 'cover.jpg', bytes);
    if (sniffed.error || sniffed.mime === 'application/pdf') return err(400, 'Photo must be a JPEG, PNG or WEBP');
    const ai = await readCover(env, bytes);
    // `bytes` is not stored. It falls out of scope when this function returns.
    if (ai && ai.title) { title = ai.title; author = ai.author || ''; source = 'workers-ai'; }
    const fromModel = ai && normalIsbn(ai.isbn);
    if (fromModel) {
      const found = await lookupIsbn(fromModel);
      if (found && found.title) { title = found.title; author = found.author || author; isbn = fromModel; source = 'openlibrary'; }
    }
    if (!title) {
      warning = ai && ai.unavailable
        ? 'Book-photo reading is not switched on yet. Type the title. The photo was not kept.'
        : 'Could not read a title on that photo. Type it in. The photo was not kept.';
    }
  } else return err(415, 'Send a photo or an ISBN');
  return json({ title, author, isbn: isbn || null, date: when.date, time: when.time, reader, source, warning });
}
