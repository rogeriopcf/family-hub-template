// Pure digest builder. No Cloudflare imports, so tests can run it in Node.

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function ymdInTimeZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function weekday(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return WEEKDAYS[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
}

function pretty(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function money(gbp) {
  if (gbp === null || gbp === undefined || gbp === '') return '';
  const n = Number(gbp);
  if (!Number.isFinite(n)) return '';
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(n);
}

function entry(row) {
  return {
    date: row.date,
    time: row.time || '',
    title: row.title,
    child: row.child || 'Both',
    kind: row.kind || 'event',
    detail: row.detail || '',
  };
}

/**
 * Calendar rows for today through `until` (inclusive), plus overdue homework
 * and payments from the previous 14 days.
 */
export function collectEntries({ events = [], items = [], notes = [], challenges = [], today, until }) {
  const out = [];
  const overdueFrom = addDays(today, -14);
  for (const e of events) {
    const start = e.start_date;
    const end = e.end_date || start;
    if (!start || end < today || start > until) continue;
    const date = start < today ? today : start;
    const detail = [e.location, end !== start ? 'until ' + pretty(end) : ''].filter(Boolean).join(' · ');
    out.push(entry({ date, time: e.time, title: e.title, child: e.child, kind: e.category || 'event', detail }));
  }
  for (const it of items) {
    if (it.status === 'cancelled') continue;
    if (it.recurrence === 'weekly' && it.date) {
      const last = it.until_date || '9999-12-31';
      if (it.date > until || last < today) continue;
      const days = it.weekdays && it.weekdays.length ? it.weekdays : [weekday(it.date)];
      if (it.any_day) {
        out.push(entry({ date: today, time: it.time, title: it.title, child: it.child, kind: it.type, detail: 'any day this week' }));
        continue;
      }
      for (let d = today; d <= until; d = addDays(d, 1)) {
        if (d < it.date || d > last) continue;
        if (!days.includes(weekday(d))) continue;
        out.push(entry({ date: d, time: it.time, title: it.title, child: it.child, kind: it.type, detail: it.location || '' }));
      }
      continue;
    }
    const when = it.due_date || it.date;
    if (!when) continue;
    const end = it.end_date || when;
    const openTask = (it.type === 'homework' || it.type === 'payment') && it.status === 'todo';
    const overdue = openTask && when < today && when >= overdueFrom;
    const inWindow = end >= today && (it.date || when) <= until;
    if (!overdue && !inWindow) continue;
    const date = when >= today && when <= until ? when : (it.date && it.date >= today && it.date <= until ? it.date : today);
    const bits = [];
    if (overdue) bits.push('overdue');
    if (it.type === 'payment') bits.push(money(it.amount_gbp));
    if (it.location) bits.push(it.location);
    out.push(entry({ date, time: it.time, title: it.title, child: it.child, kind: it.type, detail: bits.filter(Boolean).join(' · ') }));
  }
  for (const c of challenges) {
    if (!c.due_date || c.due_date < today || c.due_date > until) continue;
    out.push(entry({
      date: c.due_date, title: (c.emoji ? c.emoji + ' ' : '') + c.title, kind: 'challenge',
      detail: c.prize ? 'prize: ' + c.prize : '',
    }));
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '99').localeCompare(b.time || '99')));
  const pinned = (notes || []).filter((n) => n && n.title).map((n) => ({ title: n.title, body: n.body || '' }));
  return { entries: out, pinned };
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderDigest({ config, today, until, entries, pinned }) {
  const title = config.title || 'Family hub';
  const subject = entries.length
    ? `${title}: ${entries.length} thing${entries.length === 1 ? '' : 's'} coming up`
    : `${title}: nothing due in the next few days`;
  const range = pretty(today) + (until !== today ? ' – ' + pretty(until) : '');
  const lines = [title, range, ''];
  if (!entries.length) lines.push('Nothing on the calendar for these days.');
  else {
    let last = '';
    for (const e of entries) {
      if (e.date !== last) { lines.push(pretty(e.date)); last = e.date; }
      const who = e.child && e.child !== 'Both' ? ' (' + e.child + ')' : '';
      const when = e.time ? e.time + ' ' : '';
      const detail = e.detail ? ' — ' + e.detail : '';
      lines.push('  • ' + when + e.title + who + detail);
    }
  }
  if (pinned.length) {
    lines.push('', 'Pinned notes');
    for (const n of pinned) lines.push('  • ' + n.title + (n.body ? ' — ' + n.body.replace(/\s+/g, ' ') : ''));
  }
  lines.push('', 'Open the family hub to add or change anything.');
  const text = lines.join('\n');

  const items = entries.map((e) => {
    const who = e.child && e.child !== 'Both' ? ' (' + esc(e.child) + ')' : '';
    const when = e.time ? esc(e.time) + ' ' : '';
    const detail = e.detail ? ' <span style="color:#666">— ' + esc(e.detail) + '</span>' : '';
    return '<li><strong>' + esc(pretty(e.date)) + '</strong> ' + when + esc(e.title) + who + detail + '</li>';
  }).join('');
  const pins = pinned.map((n) => '<li><strong>' + esc(n.title) + '</strong>' + (n.body ? ' — ' + esc(n.body) : '') + '</li>').join('');
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#222;line-height:1.45">
<h1 style="font-size:1.25rem">${esc(title)}</h1>
<p style="color:#555">${esc(range)}</p>
${entries.length ? '<ul>' + items + '</ul>' : '<p>Nothing on the calendar for these days.</p>'}
${pins ? '<h2 style="font-size:1rem">Pinned notes</h2><ul>' + pins + '</ul>' : ''}
<p style="color:#555">Open the family hub to add or change anything.</p>
</body></html>`;
  return { subject, text, html };
}
