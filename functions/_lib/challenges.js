// /family/challenges: shared challenges with a list of steps and per-child progress.
//   GET    /family/challenges[?status=active|completed&child=Name]   list
//   POST   /family/challenges                                        create
//   GET|PUT|PATCH|DELETE /family/challenges/{id}
//   PATCH  /family/challenges/{id}/progress   tick a step: {"child":"Name","step":3,"done":true}
//          ("step" = step id, "step_title" matches by title, "steps":[ids] or "done_steps" sets the full list for that girl)
// Steps keep a stable id, so reordering or renaming keeps each child's ticks.
import { json, readBody } from './http.js';
import { allKidNames } from './config.js';

const err = (status, message) => json({ error: message }, status);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (s) => { if (!DATE_RE.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
const parse = (s, fb) => { try { const v = JSON.parse(s); return v ?? fb; } catch { return fb; } };
const STATUS = ['active', 'completed'];
const STATUS_ALIAS = { done: 'completed', complete: 'completed', finished: 'completed', open: 'active', current: 'active' };
const TEXT = { title: 200, emoji: 16, description: 4000, prize: 500, source: 200 };
const ORDER = "CASE status WHEN 'active' THEN 0 ELSE 1 END, sort ASC, due_date IS NULL, due_date ASC, id ASC";
const FIELDS = ['title', 'emoji', 'description', 'prize', 'steps', 'kids', 'progress', 'due_date', 'status', 'source', 'sort'];

/** DB row -> API object */
export function presentChallenge(row) {
  const steps = parse(row.steps, []), kids = parse(row.kids, []), prog = parse(row.progress, {});
  const ids = new Set(steps.map((s) => s.id));
  const progress = {}, summary = {};
  for (const k of kids) {
    const done = (prog[k] || []).filter((id) => ids.has(id));
    progress[k] = done;
    summary[k] = { done: done.length, total: steps.length, percent: steps.length ? Math.round((done.length / steps.length) * 100) : 0, complete: steps.length > 0 && done.length === steps.length };
  }
  return {
    id: row.id, title: row.title, emoji: row.emoji, description: row.description, prize: row.prize,
    kids, steps: steps.map((s) => ({ id: s.id, title: s.title, done_by: kids.filter((k) => progress[k].includes(s.id)) })),
    progress, summary, due_date: row.due_date, status: row.status, source: row.source, sort: row.sort,
    created_by: row.created_by, created_at: row.created_at, updated_at: row.updated_at,
  };
}

function normKids(v) {
  const arr = (Array.isArray(v) ? v : String(v).split(/\s*(?:,|&|\+|\band\b)\s*/i)).map((x) => String(x).trim()).filter(Boolean);
  if (arr.some((x) => /^(both|all)$/i.test(x))) return { kids: allKidNames() };
  if (arr.length > 10 || arr.some((x) => x.length > 50)) return { error: 'kids: up to 10 names of max 50 characters' };
  const out = [];
  for (const x of arr) { const n = x.charAt(0).toUpperCase() + x.slice(1); if (!out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n); }
  if (!out.length) return { error: 'kids needs at least one name' };
  return { kids: out };
}

// steps: ["Book 1", ...] or [{id?, title}] (also a newline-separated string). Existing ids are kept; titles that
// match an existing step (case-insensitive) reuse its id; new steps get max(id)+1.
function normSteps(v, oldSteps) {
  let arr = Array.isArray(v) ? v : String(v).split(/\n+/);
  arr = arr.map((s) => (s && typeof s === 'object' ? { id: s.id, title: String(s.title ?? '').trim() } : { title: String(s ?? '').trim() })).filter((s) => s.title);
  if (arr.length > 100) return { error: 'steps: max 100' };
  if (arr.some((s) => s.title.length > 200)) return { error: 'steps: each title max 200 characters' };
  const old = oldSteps || [];
  let next = Math.max(0, ...old.map((s) => s.id), ...arr.map((s) => (Number.isInteger(s.id) ? s.id : 0))) + 1;
  const used = new Set(), out = [];
  for (const s of arr) {
    let id = Number.isInteger(s.id) && s.id > 0 && !used.has(s.id) ? s.id : null;
    if (id === null) { const m = old.find((o) => !used.has(o.id) && o.title.toLowerCase() === s.title.toLowerCase()); if (m) id = m.id; }
    if (id === null) id = next++;
    used.add(id); out.push({ id, title: s.title });
  }
  return { steps: out };
}

function normProgress(v, steps, kids) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { error: 'progress must be an object of child name to step id lists' };
  const ids = new Set(steps.map((s) => s.id)), out = {};
  for (const [k, list] of Object.entries(v)) {
    const kid = kids.find((x) => x.toLowerCase() === k.toLowerCase());
    if (!kid) return { error: `progress: ${k} is not taking part in this challenge` };
    if (!Array.isArray(list)) return { error: 'progress values must be lists of step ids' };
    const done = [...new Set(list.map(Number))];
    if (done.some((id) => !ids.has(id))) return { error: `progress: unknown step id for ${kid}` };
    out[kid] = done;
  }
  return { progress: out };
}

/** Validate input -> DB values. existing = current row (PUT/PATCH) or null. */
function normalise(body, existing, partial) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Body must be a JSON object' };
  const unknown = Object.keys(body).filter((k) => !FIELDS.includes(k) && !['id', 'summary', 'created_by', 'created_at', 'updated_at'].includes(k));
  if (unknown.length) return { error: `Unknown field(s): ${unknown.join(', ')}` };
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k) && !(partial && body[k] === undefined);
  const cur = existing ? { steps: parse(existing.steps, []), kids: parse(existing.kids, []), progress: parse(existing.progress, {}) } : { steps: [], kids: allKidNames(), progress: {} };
  const v = {};
  for (const [k, max] of Object.entries(TEXT)) {
    if (!has(k)) { if (!partial) v[k] = null; continue; }
    const s = body[k] === null || body[k] === '' ? null : String(body[k]).trim();
    if (s && s.length > max) return { error: `${k} is too long (max ${max})` };
    v[k] = s || null;
  }
  if (!partial || has('title')) if (!v.title) return { error: 'title is required' };
  if (has('due_date')) { const d = body.due_date; if (d === null || d === '') v.due_date = null; else if (!isRealDate(String(d))) return { error: 'due_date must be a date YYYY-MM-DD' }; else v.due_date = String(d); }
  else if (!partial) v.due_date = null;
  if (has('status') && body.status !== null && body.status !== '') {
    let s = String(body.status).toLowerCase(); s = STATUS_ALIAS[s] || s;
    if (!STATUS.includes(s)) return { error: 'status must be one of: active, completed' }; v.status = s;
  } else if (!partial) v.status = 'active';
  if (has('sort') && body.sort !== null) { const n = Number(body.sort); if (!Number.isInteger(n) || Math.abs(n) > 1000) return { error: 'sort must be an integer -1000..1000' }; v.sort = n; }
  else if (!partial) v.sort = 0;
  let kids = cur.kids, steps = cur.steps, progress = cur.progress;
  if (has('kids') && body.kids !== null) { const r = normKids(body.kids); if (r.error) return r; kids = r.kids; }
  else if (!partial) kids = allKidNames();
  if (has('steps') && body.steps !== null) { const r = normSteps(body.steps, cur.steps); if (r.error) return r; steps = r.steps; }
  else if (!partial) steps = [];
  if (has('progress') && body.progress !== null) { const r = normProgress(body.progress, steps, kids); if (r.error) return r; progress = r.progress; }
  // drop ticks for removed steps or children no longer taking part
  const clean = {};
  for (const k of kids) { const key = Object.keys(progress).find((x) => x.toLowerCase() === k.toLowerCase()); const got = new Set(key ? progress[key] : []); clean[k] = steps.map((st) => st.id).filter((id) => got.has(id)); }
  v.kids = JSON.stringify(kids); v.steps = JSON.stringify(steps); v.progress = JSON.stringify(clean);
  return { values: v };
}

export async function handleChallenges(context, who, idRaw, rest) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const T = 'family_challenges';
  if (!idRaw) {
    if (method === 'GET') {
      const url = new URL(request.url);
      const where = [], binds = [];
      let st = url.searchParams.get('status');
      if (st) { st = STATUS_ALIAS[st.toLowerCase()] || st.toLowerCase(); if (!STATUS.includes(st)) return err(400, 'status must be active or completed'); where.push('status = ?'); binds.push(st); }
      const { results } = await env.DB.prepare(`SELECT * FROM ${T}${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY ${ORDER} LIMIT 200`).bind(...binds).all();
      let items = results.map(presentChallenge);
      const child = url.searchParams.get('child');
      if (child) items = items.filter((c) => c.kids.some((k) => k.toLowerCase() === child.toLowerCase()));
      return json({ items, count: items.length });
    }
    if (method === 'POST') {
      const { values, error } = normalise(await readBody(request), null, false);
      if (error) return err(400, error);
      values.created_by = who.label;
      const cols = Object.keys(values);
      const row = await env.DB.prepare(`INSERT INTO ${T} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`).bind(...cols.map((c) => values[c])).first();
      return json(presentChallenge(row), 201, { Location: new URL(request.url).pathname.replace(/\/$/, '') + '/' + row.id });
    }
    return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
  }
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id < 1) return err(400, 'Invalid id');
  if (rest.length > 1 || (rest.length === 1 && rest[0] !== 'progress')) return err(404, 'Unknown resource');
  const existing = await env.DB.prepare(`SELECT * FROM ${T} WHERE id = ?`).bind(id).first();
  if (!existing) return err(404, 'Not found');
  const save = async (values) => presentChallenge(await env.DB.prepare(
    `UPDATE ${T} SET ${Object.keys(values).map((c) => `${c} = ?`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ? RETURNING *`
  ).bind(...Object.values(values), id).first());

  if (rest[0] === 'progress') {
    if (method === 'GET') { const c = presentChallenge(existing); return json({ id, progress: c.progress, summary: c.summary }); }
    if (method !== 'PATCH' && method !== 'POST' && method !== 'PUT') return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, PATCH' });
    const b = await readBody(request);
    const kids = parse(existing.kids, []), steps = parse(existing.steps, []), prog = parse(existing.progress, {});
    const kid = kids.find((k) => k.toLowerCase() === String(b.child || '').toLowerCase());
    if (!kid) return err(400, `child must be one of: ${kids.join(', ')}`);
    let done = [...(prog[kid] || [])];
    const full = b.steps !== undefined ? b.steps : b.done_steps;
    if (full !== undefined) {
      if (!Array.isArray(full)) return err(400, 'steps must be a list of step ids');
      const ids = full.map(Number);
      if (ids.some((x) => !steps.some((s) => s.id === x))) return err(400, 'unknown step id');
      done = [...new Set(ids)];
    } else {
      let step = null;
      if (b.step !== undefined && b.step !== null) step = steps.find((s) => s.id === Number(b.step));
      else if (b.step_title) step = steps.find((s) => s.title.toLowerCase() === String(b.step_title).trim().toLowerCase());
      if (!step) return err(400, 'step (id) or step_title must match a step of this challenge');
      const on = b.done === undefined ? !done.includes(step.id) : !!b.done;
      done = done.filter((x) => x !== step.id); if (on) done.push(step.id);
    }
    prog[kid] = steps.map((s) => s.id).filter((x) => done.includes(x));
    return json(await save({ progress: JSON.stringify(prog) }));
  }
  if (method === 'GET') return json(presentChallenge(existing));
  if (method === 'PUT' || method === 'PATCH') {
    const { values, error } = normalise(await readBody(request), existing, method === 'PATCH');
    if (error) return err(400, error);
    return json(await save(values));
  }
  if (method === 'DELETE') { await env.DB.prepare(`DELETE FROM ${T} WHERE id = ?`).bind(id).run(); return json({ deleted: id }); }
  return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, PUT, PATCH, DELETE' });
}
