// In-browser stand-in for the Family Hub API. No network, no database.
// The Parker sample matches seed-sample.sql. Visitors edit a copy in localStorage.

export const DEMO_KEY = 'family-hub-demo-v1';
export const DEMO_USER = { email: 'sam@family.example', name: 'Sam', initial: 'S' };

const WORDS = [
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

const LAYOUT = ['cal', 'learn', 'clubs', 'trips', 'pay', 'events', 'school', 'notes'];
const TABLES = ['items', 'events', 'notes', 'info', 'kids', 'contacts', 'routines', 'reading', 'links', 'blocks'];
const FILE_MESSAGE = 'This demo keeps everything in your browser. Pictures and PDFs are not uploaded.';
const SCAN_WARNING = 'Book photos need Workers AI on the full hub. Type the title. The photo was not kept.';

const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

function row(extra) {
  return Object.assign({ created_by: 'seed', created_at: '2026-11-26T12:00:00Z', updated_at: '2026-11-26T12:00:00Z' }, extra);
}

export function sampleState() {
  return {
    seq: 21,
    items: [
      row({ id: 1, type: 'club', title: 'Football', child: 'Leo', date: '2026-11-24', time: '16:00', end_time: '17:00', recurrence: 'weekly', weekdays: ['tue'], until_date: null, due_date: null, amount_gbp: null, status: 'todo', location: 'Oakwood field', notes: null, url: null, source: null, words: [], set_date: null, subject: null, any_day: false }),
      row({ id: 2, type: 'club', title: 'Art club', child: 'Maya', date: '2026-11-26', time: '15:30', end_time: '16:30', recurrence: 'weekly', weekdays: ['thu'], until_date: null, due_date: null, amount_gbp: null, status: 'todo', location: 'Art room', notes: null, url: null, source: null, words: [], set_date: null, subject: null, any_day: false }),
      row({ id: 3, type: 'homework', title: 'Spellings', child: 'Leo', date: null, time: null, end_time: null, recurrence: 'none', weekdays: [], until_date: null, due_date: '2026-12-02', amount_gbp: null, status: 'todo', location: null, notes: null, url: null, source: null, words: ['planet', 'orbit', 'rocket', 'gravity'], set_date: null, subject: 'spelling', any_day: false }),
      row({ id: 4, type: 'homework', title: 'Spellings', child: 'Maya', date: null, time: null, end_time: null, recurrence: 'none', weekdays: [], until_date: null, due_date: '2026-12-03', amount_gbp: null, status: 'todo', location: null, notes: null, url: null, source: null, words: ['ship', 'shop', 'fish', 'shell'], set_date: null, subject: 'spelling', any_day: false }),
      row({ id: 5, type: 'trip', title: 'Town museum morning', child: 'Both', date: '2026-12-10', time: '09:15', end_time: null, recurrence: 'none', weekdays: [], until_date: null, due_date: '2026-12-05', amount_gbp: 8.5, status: 'todo', location: 'Town museum', notes: 'Packed lunch. Form is on the kitchen shelf.', url: null, source: null, words: [], set_date: null, subject: null, any_day: false }),
    ],
    events: [
      row({ id: 6, title: 'Inset day', start_date: '2026-12-07', end_date: null, time: null, category: 'school', child: 'Both', location: 'Oakwood Primary', notes: 'No school.' }),
      row({ id: 7, title: 'Winter fair', start_date: '2026-12-12', end_date: null, time: null, category: 'school', child: 'Both', location: 'School hall', notes: 'Cakes from home welcome.' }),
      row({ id: 8, title: 'Winter break', start_date: '2026-12-19', end_date: '2027-01-04', time: null, category: 'holiday', child: 'Both', location: null, notes: 'Back on the first Monday of January.' }),
      row({ id: 9, title: 'Spring term starts', start_date: '2027-01-05', end_date: null, time: null, category: 'term', child: 'Both', location: 'Oakwood Primary', notes: null }),
    ],
    notes: [
      row({ id: 10, title: 'PE kit', body: 'Fridays: kit stays at school. Spare socks are in the blue bag.', pinned: true, pin_scope: 'shared' }),
      row({ id: 11, title: 'Museum form', body: 'Sign the permission slip on the kitchen shelf before Thursday.', pinned: true, pin_scope: 'shared' }),
    ],
    info: [
      row({ id: 12, category: 'school', label: 'School', value: 'Oakwood Primary', notes: 'Main entrance, ask at reception.' }),
      row({ id: 13, category: 'contact', label: 'Office', value: 'office@family.example', notes: 'Term-time, weekday mornings.' }),
    ],
    kids: [
      row({ id: 14, child: 'Leo', year: 'Year 4', class_name: 'Oak', teacher: 'Ms Green', staff: [], school: 'Oakwood Primary', class_url: null, notes: 'Likes space facts and football.', source: null }),
      row({ id: 15, child: 'Maya', year: 'Year 2', class_name: 'Willow', teacher: 'Mr Brooks', staff: [], school: 'Oakwood Primary', class_url: null, notes: 'Working on telling the time.', source: null }),
    ],
    contacts: [
      row({ id: 16, name: 'School office', role: 'Reception', email: 'office@family.example', phone: null, child: 'Both', class_url: null, notes: null, source: null, sort: 0 }),
    ],
    routines: [
      row({ id: 17, title: 'PE kit', kind: 'rule', child: 'Both', weekdays: ['fri'], frequency: 'weekly', time: null, details: 'Kit stays at school on Fridays.', url: null, links: [], source: null, active: true, sort: 0 }),
    ],
    challenges: [
      row({
        id: 18, title: 'Five storybooks', emoji: '📚', description: 'Read five books together before the winter break.', prize: 'A picnic in the park',
        steps: [{ id: 1, title: 'Book 1' }, { id: 2, title: 'Book 2' }, { id: 3, title: 'Book 3' }, { id: 4, title: 'Book 4' }, { id: 5, title: 'Book 5' }],
        kids: ['Leo', 'Maya'], progress: { Leo: [1], Maya: [1, 2] }, due_date: '2026-12-18', status: 'active', source: null, sort: 0,
      }),
    ],
    reading: [
      row({ id: 19, child: 'Leo', date: '2026-11-26', book: 'The Wild Robot', pages: '1-18', page_count: 18, comment: 'Read the first chapter together.', reader: 'S', author: 'Peter Brown', read_time: '19:10' }),
      row({ id: 20, child: 'Maya', date: '2026-11-25', book: 'A Dog Called Bear', pages: '1-12', page_count: 12, comment: 'Maya read the names of the animals.', reader: 'A', author: 'Helen Dunmore', read_time: '18:40' }),
    ],
    links: [
      row({ id: 21, title: 'Oakwood Primary', url: 'https://family.example/oakwood', sort: 0 }),
    ],
    blocks: [],
    wall: [
      { id: 1, sender_email: 'sam@family.example', sender_name: 'Sam', body: 'Museum form is on the kitchen shelf.', created_at: '2026-11-26T18:05:00Z' },
      { id: 2, sender_email: 'alex@family.example', sender_name: 'Alex', body: 'I will sign it after dinner.', created_at: '2026-11-26T18:12:00Z' },
    ],
    wallSeq: 2,
    files: [],
    activity: [],
    activitySeq: 0,
    known: { Leo: ['ancient'], Maya: [] },
    layout: null,
    config: { title: null, titles: {}, pins: [], hidden_tabs: [], removed: [], extras: [] },
  };
}

function clone(v) { return JSON.parse(JSON.stringify(v)); }

function listOf(value) {
  if (Array.isArray(value)) return value.map((x) => String(x).trim()).filter(Boolean);
  return String(value || '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
}

function weekdaysOf(value) {
  const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const raw = Array.isArray(value) ? value : String(value || '').split(/[\s,;]+/);
  const picked = raw.map((d) => String(d).trim().toLowerCase().slice(0, 3)).filter((d) => days.includes(d));
  return days.filter((d) => picked.includes(d));
}

function flag(value) {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'on';
}

function applyFields(row, body) {
  const next = Object.assign({}, row);
  for (const [key, value] of Object.entries(body || {})) {
    if (key === 'id' || key === 'created_at' || key === 'created_by') continue;
    if (key === 'amount_gbp') { next.amount_gbp = value === null || value === '' ? null : Number(value); continue; }
    if (key === 'words' || key === 'staff' || key === 'links') { next[key] = listOf(value); continue; }
    if (key === 'weekdays') { next[key] = weekdaysOf(value); continue; }
    if (key === 'any_day' || key === 'pinned' || key === 'active') { next[key] = flag(value); continue; }
    if (key === 'kids' && Array.isArray(value)) { next.kids = value.map((k) => String(k)); continue; }
    next[key] = value === '' ? null : value;
  }
  next.updated_at = stamp();
  return next;
}

function presentChallenge(c) {
  const steps = c.steps || [];
  const kids = c.kids || [];
  const progress = {};
  const summary = {};
  for (const kid of kids) {
    const done = (c.progress && c.progress[kid] || []).filter((id) => steps.some((s) => s.id === id));
    progress[kid] = done;
    summary[kid] = {
      done: done.length,
      total: steps.length,
      percent: steps.length ? Math.round((done.length / steps.length) * 100) : 0,
      complete: steps.length > 0 && done.length === steps.length,
    };
  }
  return Object.assign({}, c, {
    progress,
    summary,
    steps: steps.map((s) => ({ id: s.id, title: s.title, done_by: kids.filter((k) => progress[k].includes(s.id)) })),
  });
}

function normaliseSteps(steps, previous) {
  const prev = previous || [];
  let nextId = Math.max(0, ...prev.map((s) => s.id), ...steps.map((s) => Number(s.id) || 0)) + 1;
  const used = new Set();
  return steps.map((s) => {
    const title = String((s && s.title) || '').trim();
    let id = Number(s && s.id);
    if (!id || used.has(id)) {
      const match = prev.find((p) => !used.has(p.id) && p.title.toLowerCase() === title.toLowerCase());
      id = match ? match.id : nextId++;
    }
    used.add(id);
    return { id, title };
  }).filter((s) => s.title);
}

export function createHub(storage) {
  let state = readState(storage);

  function readState(store) {
    const raw = store.getItem(DEMO_KEY);
    if (!raw) return sampleState();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) return sampleState();
      return parsed;
    } catch { return sampleState(); }
  }

  function persist() { storage.setItem(DEMO_KEY, JSON.stringify(state)); }

  function reset() {
    storage.removeItem(DEMO_KEY);
    state = sampleState();
    persist();
  }

  function nextId() { state.seq += 1; return state.seq; }

  function scanResult() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date());
    const g = (t) => parts.find((p) => p.type === t).value;
    return {
      title: '', author: '', isbn: null,
      date: g('year') + '-' + g('month') + '-' + g('day'),
      time: g('hour') + ':' + g('minute'),
      reader: DEMO_USER.initial, source: null, warning: SCAN_WARNING,
    };
  }

  function handle(method, url, body) {
    const parsed = new URL(url, 'https://family.example');
    const segs = parsed.pathname.split('/').filter(Boolean);
    if (segs[0] === 'api') segs.shift();
    const m = method.toUpperCase();
    const result = route(m, segs, parsed, body || {});
    if (m !== 'GET' && m !== 'HEAD') persist();
    return result;
  }

  function route(method, segs, url, body) {
    if (segs[0] !== 'family') return fail(404, 'Unknown section');
    const resource = segs[1];
    const idRaw = segs[2];
    const extra = segs.slice(3);
    if (!resource || resource === 'me') {
      if (method !== 'GET') return fail(405, 'Method not allowed');
      return ok({ type: 'human', id: DEMO_USER.email, email: DEMO_USER.email, name: DEMO_USER.name, sections: ['family'], dev: true });
    }
    if (resource === 'version' && method === 'GET') return ok({ sha: 'demo', sha_full: null, changes: null, changes_file: null });
    if (resource === 'config') return configRoute(method, body);
    if (resource === 'layout') return layoutRoute(method, body);
    if (resource === 'words') return wordsRoute(method, body);
    if (resource === 'files') return filesRoute(method);
    if (resource === 'activity') return activityRoute(method, idRaw, extra, url, body);
    if (resource === 'wall') return wallRoute(method, idRaw, url, body);
    if (resource === 'reading' && idRaw === 'scan') {
      if (method !== 'POST') return fail(405, 'Method not allowed');
      return ok(scanResult());
    }
    if (resource === 'challenges') return challengeRoute(method, idRaw, extra, url, body);
    if (resource === 'kids' && idRaw && !/^\d+$/.test(idRaw)) return kidByName(method, decodeURIComponent(idRaw), body);
    if (!TABLES.includes(resource)) return fail(404, 'Unknown resource');
    return collection(resource, method, idRaw, url, body);
  }

  function collection(name, method, idRaw, url, body) {
    const rows = state[name];
    if (!idRaw) {
      if (method === 'GET') {
        let items = rows.slice();
        if (name === 'notes') items = items.filter((n) => n.pin_scope !== 'private' || n.created_by === DEMO_USER.email);
        const limit = Math.min(Number(url.searchParams.get('limit')) || items.length || 1, 1000);
        items = items.slice(0, limit);
        return ok({ items, count: items.length });
      }
      if (method === 'POST') return ok(insert(name, body), 201);
      return fail(405, 'Method not allowed');
    }
    const id = Number(idRaw);
    const index = rows.findIndex((r) => r.id === id);
    if (index < 0) return fail(404, 'Not found');
    if (method === 'GET') return ok(clone(rows[index]));
    if (method === 'PATCH' || method === 'PUT') {
      rows[index] = applyFields(rows[index], body);
      return ok(clone(rows[index]));
    }
    if (method === 'DELETE') { rows.splice(index, 1); return ok({ deleted: id }); }
    return fail(405, 'Method not allowed');
  }

  function insert(name, body) {
    const base = {
      id: nextId(),
      created_by: DEMO_USER.email,
      created_at: stamp(),
      updated_at: stamp(),
    };
    if (name === 'items') Object.assign(base, { type: 'event', status: 'todo', recurrence: 'none', weekdays: [], words: [], any_day: false, amount_gbp: null });
    if (name === 'notes') Object.assign(base, { pinned: false, pin_scope: 'shared' });
    if (name === 'routines') Object.assign(base, { active: true, weekdays: [], links: [], frequency: 'weekly', kind: 'routine', sort: 0 });
    const saved = applyFields(base, body);
    state[name].push(saved);
    return clone(saved);
  }

  function kidByName(method, name, body) {
    const rows = state.kids;
    const index = rows.findIndex((r) => String(r.child).toLowerCase() === name.toLowerCase());
    if (method === 'GET') return index < 0 ? fail(404, 'Not found') : ok(clone(rows[index]));
    if (method === 'DELETE') {
      if (index < 0) return fail(404, 'Not found');
      const id = rows[index].id;
      rows.splice(index, 1);
      return ok({ deleted: id });
    }
    if (method === 'PUT' || method === 'PATCH') {
      if (index >= 0) { rows[index] = applyFields(rows[index], Object.assign({}, body, { child: rows[index].child })); return ok(clone(rows[index])); }
      return ok(insert('kids', Object.assign({}, body, { child: name })), 201);
    }
    return fail(405, 'Method not allowed');
  }

  function configRoute(method, body) {
    if (method === 'GET') return ok(Object.assign({ can_edit: true, can_scan: true }, state.config));
    if (method !== 'PATCH' && method !== 'PUT') return fail(405, 'Method not allowed');
    const next = Object.assign({}, state.config);
    for (const key of ['title', 'titles', 'pins', 'hidden_tabs', 'removed', 'extras']) {
      if (Object.prototype.hasOwnProperty.call(body, key)) next[key] = body[key];
    }
    if (Array.isArray(next.pins)) next.pins = next.pins.slice(0, 2);
    state.config = next;
    return ok(Object.assign({ can_edit: true, can_scan: true }, next));
  }

  function layoutRoute(method, body) {
    const fresh = { order: LAYOUT.slice(), hidden: [], custom: false };
    if (method === 'GET') return ok(state.layout || fresh);
    if (method === 'DELETE') { state.layout = null; return ok(fresh); }
    if (method === 'PUT' || method === 'PATCH') {
      state.layout = { order: body.order || LAYOUT.slice(), hidden: body.hidden || [], custom: true };
      return ok(state.layout);
    }
    return fail(405, 'Method not allowed');
  }

  function wordsRoute(method, body) {
    if (method === 'GET') return ok({ list: WORDS.slice(), count: WORDS.length, known: clone(state.known) });
    if (method !== 'POST') return fail(405, 'Method not allowed');
    const child = ['Leo', 'Maya'].find((k) => k.toLowerCase() === String(body.child || '').toLowerCase());
    const word = WORDS.find((w) => w.toLowerCase() === String(body.word || '').trim().toLowerCase());
    if (!child) return fail(400, 'child must be one of: Leo, Maya');
    if (!word) return fail(400, 'word is not on the word list');
    const known = flag(body.known === undefined ? true : body.known);
    const list = new Set(state.known[child] || []);
    if (known) list.add(word); else list.delete(word);
    state.known[child] = [...list].sort();
    return ok({ child, word, known, words: state.known[child] });
  }

  function filesRoute(method) {
    if (method === 'GET') return ok({ items: state.files, count: state.files.length });
    return fail(400, FILE_MESSAGE);
  }

  function wallRoute(method, idRaw, url, body) {
    if (!idRaw) {
      if (method === 'GET') {
        let items = state.wall.slice();
        const after = Number(url.searchParams.get('after_id') || 0);
        if (after) items = items.filter((m) => m.id > after);
        const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 200);
        items = items.slice(-limit);
        return ok({ items: items.map(presentWall), count: items.length, last_id: items.length ? items[items.length - 1].id : after });
      }
      if (method === 'POST') {
        const text = String(body.body || '').trim();
        if (!text) return fail(400, 'body must not be empty');
        if (text.length > 2000) return fail(400, 'body is too long (max 2000 characters)');
        state.wallSeq += 1;
        const message = { id: state.wallSeq, sender_email: DEMO_USER.email, sender_name: DEMO_USER.name, body: text, created_at: stamp() };
        state.wall.push(message);
        return ok(presentWall(message), 201);
      }
      return fail(405, 'Method not allowed');
    }
    if (method !== 'DELETE') return fail(405, 'Method not allowed');
    const index = state.wall.findIndex((m) => m.id === Number(idRaw));
    if (index < 0) return fail(404, 'Not found');
    if (state.wall[index].sender_email !== DEMO_USER.email) return fail(403, 'You can only delete your own messages');
    state.wall.splice(index, 1);
    return ok({ deleted: Number(idRaw) });
  }

  function presentWall(m) {
    return { id: m.id, sender_name: m.sender_name, sender_email: m.sender_email, body: m.body, created_at: m.created_at, mine: m.sender_email === DEMO_USER.email };
  }

  function challengeRoute(method, idRaw, extra, url, body) {
    if (!idRaw) {
      if (method === 'GET') {
        const items = state.challenges.map(presentChallenge);
        return ok({ items, count: items.length });
      }
      if (method === 'POST') return ok(presentChallenge(saveChallenge(null, body)), 201);
      return fail(405, 'Method not allowed');
    }
    const index = state.challenges.findIndex((c) => c.id === Number(idRaw));
    if (index < 0) return fail(404, 'Not found');
    const current = state.challenges[index];
    if (extra[0] === 'progress') {
      if (method !== 'PATCH' && method !== 'POST' && method !== 'PUT') return fail(405, 'Method not allowed');
      const kid = current.kids.find((k) => k.toLowerCase() === String(body.child || '').toLowerCase());
      if (!kid) return fail(400, 'child must be one of: ' + current.kids.join(', '));
      const step = current.steps.find((s) => s.id === Number(body.step));
      if (!step) return fail(400, 'step (id) or step_title must match a step of this challenge');
      const done = new Set(current.progress[kid] || []);
      if (body.done === false) done.delete(step.id); else done.add(step.id);
      current.progress[kid] = current.steps.map((s) => s.id).filter((id) => done.has(id));
      current.updated_at = stamp();
      return ok(presentChallenge(current));
    }
    if (method === 'GET') return ok(presentChallenge(current));
    if (method === 'PATCH' || method === 'PUT') {
      state.challenges[index] = saveChallenge(current, body);
      return ok(presentChallenge(state.challenges[index]));
    }
    if (method === 'DELETE') { state.challenges.splice(index, 1); return ok({ deleted: current.id }); }
    return fail(405, 'Method not allowed');
  }

  function saveChallenge(existing, body) {
    const kids = Array.isArray(body.kids) && body.kids.length ? body.kids.map(String) : (existing ? existing.kids : ['Leo', 'Maya']);
    const steps = Array.isArray(body.steps) ? normaliseSteps(body.steps, existing && existing.steps) : (existing ? existing.steps : []);
    const progress = {};
    const prev = existing ? existing.progress : {};
    for (const kid of kids) progress[kid] = (prev[kid] || []).filter((id) => steps.some((s) => s.id === id));
    return applyFields(Object.assign({
      id: existing ? existing.id : nextId(),
      created_by: existing ? existing.created_by : DEMO_USER.email,
      created_at: existing ? existing.created_at : stamp(),
      emoji: '⚡', status: 'active', kids, steps, progress, sort: 0,
    }, existing || {}), Object.assign({}, body, { kids, steps, progress }));
  }

  function activityRoute(method, idRaw, extra, url, body) {
    if (!idRaw) {
      if (method === 'GET') {
        const items = state.activity.filter((a) => !a.undone);
        return ok({ items, count: items.length, days: 14 });
      }
      if (method === 'POST') {
        const summary = String(body.summary || '').trim();
        if (!summary) return fail(400, 'summary is required');
        state.activitySeq += 1;
        const rec = { id: state.activitySeq, section: body.section || 'notes', summary, undo: body.undo || null, created_at: stamp(), undone: false };
        state.activity.unshift(rec);
        return ok(clone(rec), 201);
      }
      return fail(405, 'Method not allowed');
    }
    if (method !== 'POST' || extra[0] !== 'restore') return fail(405, 'Method not allowed');
    const rec = state.activity.find((a) => a.id === Number(idRaw));
    if (!rec) return fail(404, 'Not found');
    if (rec.undone) return fail(409, 'Already restored');
    applyUndo(rec.undo);
    rec.undone = true;
    return ok({ restored: true, id: rec.id, undo_activity: null });
  }

  function applyUndo(undo) {
    if (!undo || !undo.op) return;
    if (undo.op === 'word' && undo.body) { wordsRoute('POST', undo.body); return; }
    const table = state[undo.resource];
    if (!Array.isArray(table)) return;
    if (undo.op === 'delete') {
      const index = table.findIndex((r) => r.id === undo.id);
      if (index >= 0) table.splice(index, 1);
    } else if (undo.op === 'patch') {
      const row = table.find((r) => r.id === undo.id);
      if (row) Object.assign(row, undo.body || {}, { updated_at: stamp() });
    } else if (undo.op === 'insert') {
      table.push(Object.assign({ id: nextId(), created_by: DEMO_USER.email, created_at: stamp(), updated_at: stamp() }, undo.body || {}));
    }
  }

  // Seed on first use so Reset and a fresh browser match.
  if (!storage.getItem(DEMO_KEY)) persist();

  return { handle, reset, scanResult, fileMessage: FILE_MESSAGE };
}

function ok(data, status = 200) { return { status, data }; }
function fail(status, message) { return { status, data: { error: message } }; }
