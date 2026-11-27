// Parent chat wall. Sender name comes from family.config.json via the Access email.
import { json, readBody } from './http.js';
import { CONFIG, parentByEmail } from './config.js';

const MAX = 2000;
const err = (status, message) => json({ error: message }, status);

function cleanBody(v) {
  if (typeof v !== 'string') return { error: 'body is required (string)' };
  const body = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (!body) return { error: 'body must not be empty' };
  if (body.length > MAX) return { error: 'body is too long (max ' + MAX + ' characters)' };
  return { body };
}

function present(row, who) {
  const email = String(row.sender_email || '').toLowerCase();
  const parent = parentByEmail(email);
  return {
    id: row.id,
    sender_name: parent ? parent.name : row.sender_name,
    body: row.body,
    created_at: row.created_at,
    mine: !!(who && who.email && who.email === email),
  };
}

export async function handleWall(context, who, idRaw) {
  if (!CONFIG.features.parentChatWall) return err(404, 'Parent chat is turned off');
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const parent = parentByEmail(who.email);
  if (!parent) return err(403, 'Your email is not a parent on this hub');

  if (!idRaw) {
    if (method === 'GET') {
      const url = new URL(request.url);
      const afterRaw = url.searchParams.get('after_id');
      const limitRaw = url.searchParams.get('limit');
      let after = null;
      if (afterRaw) {
        if (!/^\d+$/.test(afterRaw)) return err(400, 'after_id must be an integer');
        after = Number(afterRaw);
      }
      let limit = 100;
      if (limitRaw) {
        if (!/^\d+$/.test(limitRaw)) return err(400, 'limit must be an integer');
        limit = Math.min(Math.max(Number(limitRaw), 1), 200);
      }
      const sql = after === null
        ? `SELECT * FROM (SELECT * FROM family_wall ORDER BY id DESC LIMIT ${limit}) ORDER BY id ASC`
        : `SELECT * FROM family_wall WHERE id > ? ORDER BY id ASC LIMIT ${limit}`;
      const stmt = env.DB.prepare(sql);
      const { results } = after === null ? await stmt.all() : await stmt.bind(after).all();
      const items = results.map((row) => present(row, who));
      return json({ items, count: items.length, last_id: items.length ? items[items.length - 1].id : (after || 0) });
    }
    if (method === 'POST') {
      const body = await readBody(request);
      const cleaned = cleanBody(body.body);
      if (cleaned.error) return err(400, cleaned.error);
      const row = await env.DB.prepare(
        `INSERT INTO family_wall (sender_email, sender_name, body) VALUES (?, ?, ?) RETURNING *`
      ).bind(parent.email, parent.name, cleaned.body).first();
      return json(present(row, who), 201);
    }
    return err(405, 'Method not allowed', { Allow: 'GET, POST' });
  }

  if (!/^\d+$/.test(idRaw)) return err(400, 'Invalid id');
  if (method !== 'DELETE') return err(405, 'Method not allowed', { Allow: 'DELETE' });
  const existing = await env.DB.prepare(`SELECT * FROM family_wall WHERE id = ?`).bind(Number(idRaw)).first();
  if (!existing) return err(404, 'Not found');
  if (String(existing.sender_email).toLowerCase() !== parent.email) return err(403, 'You can only delete your own messages');
  await env.DB.prepare(`DELETE FROM family_wall WHERE id = ?`).bind(existing.id).run();
  return json({ deleted: existing.id });
}
