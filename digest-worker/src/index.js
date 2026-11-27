// Daily family digest. Cron sends it; HTTP is a dry-run unless you pass send=1
// with the DIGEST_TEST_TOKEN bearer secret.
import rawConfig from '../family.config.json';
import { ymdInTimeZone, addDays, collectEntries, renderDigest } from './digest.js';
import { sendOne } from './mail.js';

const enc = new TextEncoder();

function timingSafeEqual(a, b) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function authorized(request, env) {
  const token = String(env.DIGEST_TEST_TOKEN || '');
  if (token.length < 16) return false;
  const h = request.headers.get('Authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return !!(m && timingSafeEqual(m[1].trim(), token));
}

async function loadRows(env, today, until) {
  const [events, items, notes, challenges] = await env.DB.batch([
    env.DB.prepare(`SELECT title, start_date, end_date, time, child, category, location
      FROM family_events WHERE COALESCE(end_date, start_date) >= ? AND start_date <= ?`).bind(today, until),
    env.DB.prepare(`SELECT type, title, child, date, end_date, time, due_date, status, recurrence,
      until_date, weekdays, any_day, location, amount_cents FROM family_items WHERE status != 'cancelled'`),
    env.DB.prepare(`SELECT title, body FROM family_notes
      WHERE pinned = 1 AND COALESCE(pin_scope, 'shared') != 'private' ORDER BY updated_at DESC LIMIT 8`),
    env.DB.prepare(`SELECT title, due_date, emoji, prize FROM family_challenges
      WHERE status = 'active' AND due_date IS NOT NULL AND due_date >= ? AND due_date <= ?`).bind(today, until),
  ]);
  return {
    events: events.results,
    items: items.results.map((row) => ({
      ...row,
      weekdays: row.weekdays ? String(row.weekdays).split(',').filter(Boolean) : [],
      any_day: row.any_day === 1 || row.any_day === true,
      amount_gbp: row.amount_cents == null ? null : row.amount_cents / 100,
    })),
    notes: notes.results,
    challenges: challenges.results,
  };
}

async function alreadySent(env, today) {
  try {
    const row = await env.DB.prepare(`SELECT id FROM family_digest_log WHERE sent_on = ?`).bind(today).first();
    return !!row;
  } catch {
    return false;
  }
}

async function markSent(env, today, recipients) {
  try {
    await env.DB.prepare(`INSERT INTO family_digest_log (sent_on, recipients) VALUES (?, ?)`).bind(today, recipients).run();
  } catch (e) {
    console.error('digest log', e && e.message);
  }
}

export async function build(env, { force = false } = {}) {
  const config = rawConfig;
  const zone = config.timezone || 'UTC';
  const today = ymdInTimeZone(new Date(), zone);
  const days = Number(config.digest && config.digest.lookAheadDays) || 3;
  const until = addDays(today, days);
  if (!env.DB) throw Object.assign(new Error('Database binding DB is not configured'), { status: 500 });
  const rows = await loadRows(env, today, until);
  const { entries, pinned } = collectEntries({ ...rows, today, until });
  const rendered = renderDigest({ config, today, until, entries, pinned });
  const sent = await alreadySent(env, today);
  return { config, today, until, entries, pinned, ...rendered, alreadySent: sent && !force };
}

async function deliver(env, digest, { force = false, dry = false } = {}) {
  if (dry) return { ok: true, dry_run: true, alreadySent: digest.alreadySent, subject: digest.subject, text: digest.text, html: digest.html, recipients: digest.config.parents.map((p) => p.email) };
  if (digest.alreadySent && !force) return { ok: true, skipped: true, reason: 'already sent today', subject: digest.subject };
  if (!digest.entries.length && !digest.pinned.length && !force) {
    await markSent(env, digest.today, '');
    return { ok: true, skipped: true, reason: 'nothing to send', subject: digest.subject };
  }
  const from = String((env.FROM_ADDRESS || digest.config.digest.fromEmail || '')).trim();
  const fromName = String(env.FROM_NAME || digest.config.digest.fromName || digest.config.title);
  if (!from || !env.EMAIL) throw Object.assign(new Error('EMAIL binding or FROM_ADDRESS is not configured'), { status: 500 });
  const parents = digest.config.parents || [];
  const results = [];
  for (const parent of parents) {
    try {
      await sendOne(env.EMAIL, { from, fromName, to: parent.email, subject: digest.subject, text: digest.text, html: digest.html });
      results.push({ to: parent.email, ok: true });
    } catch (e) {
      results.push({ to: parent.email, ok: false, error: String(e && e.message || e).slice(0, 300) });
    }
  }
  const failed = results.filter((r) => !r.ok);
  if (!failed.length) await markSent(env, digest.today, parents.map((p) => p.email).join(','));
  return { ok: failed.length === 0, dry_run: false, subject: digest.subject, results };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async () => {
      const dry = String(env.DIGEST_DRY_RUN || '') === '1';
      const digest = await build(env);
      const result = await deliver(env, digest, { dry, force: false });
      console.log(JSON.stringify({ scheduled: true, ...result, text: undefined, html: undefined }));
    })());
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return json({ ok: true, service: 'family-hub-digest' });
    }
    if (url.pathname !== '/digest') return json({ error: 'Not found' }, 404);
    if (!authorized(request, env)) return json({ error: 'Missing or invalid bearer token' }, 401);
    const send = url.searchParams.get('send') === '1';
    const force = url.searchParams.get('force') === '1';
    let body = {};
    if (request.method === 'POST') {
      try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
    } else if (request.method !== 'GET') {
      return json({ error: 'Method not allowed' }, 405);
    }
    try {
      const digest = await build(env, { force: force || body.force === true });
      const dry = !(send || body.send === true);
      const result = await deliver(env, digest, { dry, force: force || body.force === true });
      return json(result, result.ok === false ? 502 : 200);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, e.status || 500);
    }
  },
};
