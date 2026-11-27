import { authenticate, SECTIONS } from './auth.js';
import { RESOURCES, normalise, present } from './resources.js';
import { handleChallenges, presentChallenge } from './challenges.js';
import { handleFamilyRoute, prepareReading, forgetFiles, scanReading } from './family-round.js';
import { handleWall } from './wall.js';
import { json, readBody } from './http.js';

export { json, readBody };

const err = (status, message, extra) => json({ error: message }, status, extra);

export async function handleApi(context) {
  const { request, env, params } = context;
  const segs = (Array.isArray(params.path) ? params.path : [params.path]).filter(Boolean);
  const method = request.method.toUpperCase();

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) return err(403, 'Cross-origin request refused');
  }

  const who = await authenticate(request, env);
  if (!who) return err(401, 'Not authenticated', { 'WWW-Authenticate': 'Bearer realm="family-hub"' });
  if (!env.DB) return err(500, 'Database binding DB is not configured');

  if (segs.length === 0 || (segs[0] === 'me' && segs.length === 1)) {
    if (method !== 'GET') return err(405, 'Method not allowed');
    return json(whoView(who));
  }

  const [section, resource, idRaw, ...rest] = segs;
  if (!SECTIONS.includes(section)) return err(404, 'Unknown section');
  if (!who.sections.includes(section)) return err(403, 'Not allowed');

  if (!resource) {
    if (method !== 'GET') return err(405, 'Method not allowed');
    return json({
      section,
      resources: Object.keys(RESOURCES.family),
      extra: ['upcoming', 'challenges', 'wall', 'words', 'layout', 'activity', 'files', 'version', 'config'],
    });
  }

  if (resource === 'me' && !idRaw) {
    if (method !== 'GET') return err(405, 'Method not allowed');
    return json(whoView(who));
  }
  if (resource === 'upcoming' && !idRaw) return familyUpcoming(context);
  if (resource === 'wall') {
    if (rest.length) return err(404, 'Unknown resource');
    try { return await handleWall(context, who, idRaw); }
    catch (e) { return fail(e); }
  }
  if (resource === 'challenges') {
    try { return await handleChallenges(context, who, idRaw, rest); }
    catch (e) { return fail(e); }
  }
  if (['version', 'words', 'layout', 'activity', 'files', 'config'].includes(resource)) {
    try { return await handleFamilyRoute(context, who, resource, idRaw, rest); }
    catch (e) { return fail(e); }
  }
  if (resource === 'reading' && idRaw === 'scan' && !rest.length) {
    try { return await scanReading(context, who); }
    catch (e) { return fail(e); }
  }

  const res = RESOURCES.family[resource];
  if (!res || rest.length) return err(404, 'Unknown resource');

  try {
    if (!idRaw) {
      if (method === 'GET') return await list(context, res, who);
      if (method === 'POST') return await create(context, res, who);
      return err(405, 'Method not allowed', { Allow: 'GET, POST' });
    }
    if (resource === 'kids' && !/^\d+$/.test(idRaw)) return await kidByName(context, res, decodeURIComponent(idRaw), who);
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id < 1) return err(400, 'Invalid id');
    if (method === 'GET') return await getOne(context, res, id, who);
    if (method === 'PUT') return await update(context, res, id, false, who);
    if (method === 'PATCH') return await update(context, res, id, true, who);
    if (method === 'DELETE') return await remove(context, res, id, who);
    return err(405, 'Method not allowed', { Allow: 'GET, PUT, PATCH, DELETE' });
  } catch (e) {
    return fail(e);
  }
}

function whoView(who) {
  return { type: who.type, id: who.id, email: who.email, name: who.name, sections: who.sections, dev: !!who.dev };
}

function fail(e) {
  if (e && e.status) return err(e.status, e.message);
  const msg = String(e && e.message || e);
  if (/CHECK constraint|FOREIGN KEY|UNIQUE constraint/i.test(msg)) return err(400, 'Constraint failed: ' + msg.replace(/^.*?:\s*/, ''));
  console.error(e);
  return err(500, 'Internal error');
}

function samePerson(a, b) {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  return !!left && left === right;
}

function privateNoteHidden(row, who) {
  if (!row || row.pin_scope !== 'private') return false;
  if (!who) return true;
  return !(samePerson(row.created_by, who.label) || samePerson(row.created_by, who.email));
}

async function insertReturning(env, table, values) {
  const cols = Object.keys(values);
  return env.DB.prepare(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`
  ).bind(...cols.map((c) => values[c])).first();
}

async function list({ request, env }, res, who) {
  const url = new URL(request.url);
  const where = [], binds = [];
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const startCol = res.dateExpr || res.dateField;
  const endCol = res.endExpr || (res.endField ? `COALESCE(${res.endField}, ${res.dateField})` : startCol);
  if (startCol) {
    if (from) {
      if (!dateRe.test(from)) return err(400, 'from must be YYYY-MM-DD');
      where.push(`${endCol} >= ?`);
      binds.push(from);
    }
    if (to) { if (!dateRe.test(to)) return err(400, 'to must be YYYY-MM-DD'); where.push(`${startCol} <= ?`); binds.push(to); }
  }
  for (const k of res.filters || ['status', 'category', 'type']) {
    let v = url.searchParams.get(k);
    if (v && res.fields[k]) {
      const f = res.fields[k];
      if (f.type === 'enum') { v = v.toLowerCase(); if (f.aliases && f.aliases[v]) v = f.aliases[v]; }
      where.push(f.type === 'enum' ? `${k} = ?` : `${k} = ? COLLATE NOCASE`);
      binds.push(v);
    }
  }
  const q = url.searchParams.get('q');
  if (q) {
    const textCols = Object.entries(res.fields).filter(([, f]) => f.type === 'text' || f.type === 'longtext').map(([n]) => n);
    where.push('(' + textCols.map((c) => `${c} LIKE ?`).join(' OR ') + ')');
    textCols.forEach(() => binds.push(`%${q}%`));
  }
  let limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '200', 10) || 200, 1), 1000);
  const sql = `SELECT * FROM ${res.table}${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY ${res.order} LIMIT ${limit}`;
  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  const rows = res.table === 'family_notes' ? results.filter((r) => !privateNoteHidden(r, who)) : results;
  return json({ items: rows.map((r) => present(res, r)), count: rows.length });
}

async function getOne({ env }, res, id, who) {
  const row = await env.DB.prepare(`SELECT * FROM ${res.table} WHERE id = ?`).bind(id).first();
  if (!row || (res.table === 'family_notes' && privateNoteHidden(row, who))) return err(404, 'Not found');
  return json(present(res, row));
}

async function create({ request, env }, res, who) {
  const body = await readBody(request);
  const { values, error } = normalise(res, body, false);
  if (error) return err(400, error);
  if (res.table === 'family_reading') { const p = prepareReading(values, {}); if (p.error) return err(400, p.error); }
  if (res.validate) { const v = res.validate(values); if (v) return err(400, v); }
  values.created_by = who.label;
  const row = await insertReturning(env, res.table, values);
  return json(present(res, row), 201);
}

async function update({ request, env }, res, id, partial, who) {
  const existing = await env.DB.prepare(`SELECT * FROM ${res.table} WHERE id = ?`).bind(id).first();
  if (!existing || (res.table === 'family_notes' && privateNoteHidden(existing, who))) return err(404, 'Not found');
  const body = await readBody(request);
  const { values, error } = normalise(res, body, partial);
  if (error) return err(400, error);
  if (res.table === 'family_reading') { const p = prepareReading(values, existing); if (p.error) return err(400, p.error); }
  if (res.validate) { const v = res.validate({ ...existing, ...values }); if (v) return err(400, v); }
  const cols = Object.keys(values);
  if (!cols.length) return json(present(res, existing));
  const editor = who && who.label && (res.table === 'family_items' || res.table === 'family_events') ? who.label : null;
  const row = await writeUpdate(env, res, id, values, editor);
  return json(present(res, row));
}

async function writeUpdate(env, res, id, values, editor) {
  const set = Object.keys(values).map((c) => `${c} = ?`);
  const binds = Object.keys(values).map((c) => values[c]);
  if (editor) { set.push('updated_by = ?'); binds.push(editor); }
  binds.push(id);
  return env.DB.prepare(
    `UPDATE ${res.table} SET ${set.join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ? RETURNING *`
  ).bind(...binds).first();
}

async function remove({ env }, res, id, who) {
  if (res.table === 'family_notes') {
    const existing = await env.DB.prepare(`SELECT * FROM ${res.table} WHERE id = ?`).bind(id).first();
    if (existing && privateNoteHidden(existing, who)) return err(404, 'Not found');
  }
  const r = await env.DB.prepare(`DELETE FROM ${res.table} WHERE id = ?`).bind(id).run();
  if (!(r.meta && r.meta.changes)) return err(404, 'Not found');
  const kind = res.table === 'family_items' ? 'item' : res.table === 'family_events' ? 'event' : null;
  if (kind) await forgetFiles(env, kind, id);
  return json({ deleted: id });
}

async function kidByName(context, res, name, who) {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  if (!name || name.length > 50) return err(400, 'Invalid child name');
  const row = await env.DB.prepare(`SELECT * FROM ${res.table} WHERE child = ? COLLATE NOCASE`).bind(name).first();
  if (method === 'GET') return row ? json(present(res, row)) : err(404, 'Not found');
  if (method === 'DELETE') return row ? remove(context, res, row.id, who) : err(404, 'Not found');
  if (method === 'PUT' || method === 'PATCH') {
    if (row) return update(context, res, row.id, method === 'PATCH', who);
    const body = await readBody(request);
    const { values, error } = normalise(res, { ...body, child: body.child || name }, false);
    if (error) return err(400, error);
    values.created_by = who.label;
    const created = await insertReturning(env, res.table, values);
    return json(present(res, created), 201);
  }
  return err(405, 'Method not allowed', { Allow: 'GET, PUT, PATCH, DELETE' });
}

async function familyUpcoming({ request, env }) {
  if (request.method !== 'GET') return err(405, 'Method not allowed');
  const url = new URL(request.url);
  const days = Math.min(Math.max(parseInt(url.searchParams.get('days') || '60', 10) || 60, 1), 366);
  const K = RESOURCES.family.items;
  const R = RESOURCES.family;
  const [ev, kids, profiles, routines, challenges] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM family_events WHERE COALESCE(end_date, start_date) >= date('now')
       AND start_date <= date('now', ?) ORDER BY start_date, time, id`).bind(`+${days} days`),
    env.DB.prepare(`SELECT * FROM family_items WHERE status != 'cancelled'
       AND ((${K.endExpr} >= date('now') AND ${K.dateExpr} <= date('now', ?))
            OR (status = 'todo' AND type IN ('homework','payment') AND ${K.dateExpr} < date('now')))
       ORDER BY ${K.order}`).bind(`+${days} days`),
    env.DB.prepare(`SELECT * FROM family_kids ORDER BY ${R.kids.order}`),
    env.DB.prepare(`SELECT * FROM family_routines WHERE active = 1 ORDER BY ${R.routines.order}`),
    env.DB.prepare(`SELECT * FROM family_challenges WHERE status = 'active' ORDER BY sort ASC, due_date IS NULL, due_date ASC, id ASC`),
  ]);
  return json({
    days,
    items: ev.results.map((r) => present(R.events, r)),
    kids: kids.results.map((r) => present(K, r)),
    profiles: profiles.results.map((r) => present(R.kids, r)),
    routines: routines.results.map((r) => present(R.routines, r)),
    challenges: challenges.results.map(presentChallenge),
  });
}
