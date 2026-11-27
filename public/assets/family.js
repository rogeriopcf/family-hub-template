/* Family hub: calendar, reading, clubs, homework, challenges and a parent chat wall. Vanilla JS, no build step. */
(function () {
  'use strict';
  const S = window.Site, el = S.el;
  S.lang = 'en';
  S.dict.en = { confirmDelete: 'Delete this item?', delete: 'Delete', cancel: 'Cancel', save: 'Save', required: 'required',
    empty: 'Nothing here yet.', actions: 'Actions', edit: 'Edit', noAccess: 'Your account does not have access to the Family area.' };

  S.today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: Hub.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const g = (type) => parts.find((p) => p.type === type).value;
    return g('year') + '-' + g('month') + '-' + g('day');
  };

  /* ---------- Types, labels, forms ---------- */
  const TYPES = {
    club: { emoji: '🎨', label: 'Club' }, trip: { emoji: '🚌', label: 'Trip' }, homework: { emoji: '📚', label: 'Homework' },
    payment: { emoji: '💷', label: 'Payment' }, event: { emoji: '🎉', label: 'Event' }, other: { emoji: '⭐', label: 'Other' },
  };
  const TYPE_OPTS = Object.entries(TYPES).map(([k, v]) => [k, `${v.emoji} ${v.label}`]);
  // Older "dates" (family_events) keep their own categories; map them onto the colour scheme.
  const CATS = [['school', 'School'], ['term', 'Term dates'], ['holiday', 'Holiday'], ['activity', 'Activity / club'], ['medical', 'Medical'], ['birthday', 'Birthday'], ['other', 'Other']];
  const CAT_LOOK = { school: ['event', '🏫'], term: ['term', '📅'], holiday: ['holiday', '🏖️'], activity: ['club', '🎨'], medical: ['other', '🩺'], birthday: ['event', '🎂'], other: ['other', '⭐'] };
  const INFO_CATS = [['contact', 'Contacts'], ['term_dates', 'Term dates'], ['school', 'School'], ['medical', 'Medical'], ['other', 'Other']];

  const f = (name, label, type, extra) => Object.assign({ name, label, type }, extra || {});
  const TYPE_F = f('type', 'Type', 'select', { options: TYPE_OPTS, required: true });
  const TITLE_F = f('title', 'What', 'text', { required: true, full: true });
  const CHILD_F = f('child', 'Who', 'select', { options: Hub.childOptions(), required: true, default: 'Both' });
  const kidKey = (c) => Hub.kidKey(c);
  const kidCls = (c) => Hub.kidCls(c);
  const withChild = (fields, v) => (!v || Hub.knownNames().includes(v)) ? fields
    : fields.map((x) => (x.name === 'child' ? { ...x, options: [...x.options, [v, v]] } : x));
  const NOTES_F = f('notes', 'Notes', 'textarea');
  const URL_F = f('url', 'Link (optional)', 'url', { full: true });
  const SOURCE_F = f('source', 'Source (optional)', 'text');
  const WD = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const WD_NAME = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  const WEEKDAYS_F = f('weekdays', 'On which days (e.g. tue, thu)', 'text');
  const FORMS = {
    club: [TYPE_F, TITLE_F, CHILD_F, f('location', 'Where', 'text'), f('date', 'First session', 'date', { required: true }),
      f('until_date', 'Last session (optional)', 'date'), f('time', 'Starts', 'time'), f('end_time', 'Ends', 'time'),
      f('recurrence', 'Repeats', 'select', { options: [['weekly', 'Every week'], ['none', 'Just once']], required: true }),
      f('amount_gbp', 'Fee £ (optional)', 'money'), WEEKDAYS_F, f('any_day', 'Any day that week (no fixed day)', 'checkbox'), URL_F, SOURCE_F, NOTES_F],
    trip: [TYPE_F, TITLE_F, CHILD_F, f('location', 'Where', 'text'), f('date', 'Date', 'date', { required: true }), f('end_date', 'Back on (optional)', 'date'),
      f('time', 'Leaves at', 'time'), f('end_time', 'Back at', 'time'), f('amount_gbp', 'Cost £', 'money'), f('due_date', 'Pay / consent by', 'date'),
      f('status', 'Status', 'select', { options: [['todo', 'To pay / sign'], ['done', 'All sorted ✅'], ['cancelled', 'Cancelled']], required: true }), URL_F, SOURCE_F, NOTES_F],
    homework: [TYPE_F, TITLE_F, CHILD_F, f('subject', 'Subject', 'select', { options: [['spelling', '🔤 Spelling'], ['maths', '➗ Maths'], ['reading', '📖 Reading'], ['other', 'Other']] }),
      f('set_date', 'Set on / week of', 'date'), f('due_date', 'Due', 'date', { required: true }),
      f('words', 'Spelling words (comma separated)', 'textarea'),
      f('status', 'Status', 'select', { options: [['todo', 'To do'], ['done', 'Done ✅'], ['cancelled', 'Not needed']], required: true }), URL_F, SOURCE_F, NOTES_F],
    payment: [TYPE_F, TITLE_F, CHILD_F, f('amount_gbp', 'Amount £', 'money', { required: true }), f('due_date', 'Due', 'date', { required: true }),
      f('status', 'Status', 'select', { options: [['todo', 'Unpaid'], ['done', 'Paid ✅'], ['cancelled', 'Cancelled']], required: true }), URL_F, SOURCE_F, NOTES_F],
    event: [TYPE_F, TITLE_F, CHILD_F, f('location', 'Where', 'text'), f('date', 'Date', 'date', { required: true }), f('end_date', 'End date (optional)', 'date'),
      f('time', 'Starts', 'time'), f('end_time', 'Ends', 'time'), URL_F, SOURCE_F, NOTES_F],
  };
  FORMS.other = FORMS.event;
  const EVENT_FIELDS = [
    f('title', 'Title', 'text', { required: true, full: true }), f('start_date', 'Date', 'date', { required: true }), f('end_date', 'End date (optional)', 'date'),
    f('time', 'Time', 'time'), f('category', 'Category', 'select', { options: CATS, required: true }), CHILD_F, f('location', 'Location', 'text'), NOTES_F,
  ];
  function noteFields(seed) {
    let scope = seed && seed.pin_scope === 'private' ? 'private' : 'shared';
    return [
      f('title', 'Title', 'text', { required: true, full: true }),
      f('body', 'Details', 'textarea'),
      f('pinned', 'Show as a post-it', 'checkbox'),
      {
        name: 'pin_scope', label: 'Who can see this note', type: 'custom',
        render() {
          const box = el('div', { class: 'pin-scope', role: 'radiogroup', 'aria-label': 'Who can see this note' });
          for (const [v, label] of [['shared', 'Both of us'], ['private', 'Just me']]) {
            const id = 'scope-' + v;
            const input = el('input', { type: 'radio', id, name: 'pin_scope_ui', value: v });
            input.checked = scope === v;
            input.addEventListener('change', () => { scope = v; });
            box.append(el('label', { class: 'check', for: id }, input, label));
          }
          return box;
        },
        read: () => scope,
      },
    ];
  }
  const KID_FIELDS = [f('year', 'Year', 'text'), f('class_name', 'Class', 'text'), f('teacher', 'Teacher', 'text'),
    f('staff', 'Other staff (comma separated)', 'textarea'), f('school', 'School', 'text'), f('class_url', 'Class page link', 'url', { full: true }), SOURCE_F, NOTES_F];
  const CONTACT_FIELDS = [f('name', 'Name', 'text', { required: true }), f('role', 'Role', 'text'), f('email', 'Email', 'email'), f('phone', 'Phone', 'tel'),
    CHILD_F, f('class_url', 'Class / page link', 'url'), SOURCE_F, NOTES_F];
  const ROUTINE_FIELDS = [f('title', 'What', 'text', { required: true, full: true }),
    f('kind', 'Kind', 'select', { options: [['routine', '🔁 Weekly routine'], ['rule', '📋 Rule / good to know']], required: true, default: 'routine' }), CHILD_F,
    f('frequency', 'When', 'select', { options: [['weekly', 'On set days'], ['any_day', 'Any day that week'], ['daily', 'Every school day'], ['none', 'No set day (rule)']], required: true, default: 'weekly' }),
    WEEKDAYS_F, f('time', 'Time', 'time'), f('details', 'Details', 'textarea'), URL_F, SOURCE_F];
  const INFO_FIELDS = [f('category', 'Category', 'select', { options: INFO_CATS, required: true }), f('label', 'Label', 'text', { required: true }),
    f('value', 'Value', 'text', { full: true }), f('notes', 'Notes', 'textarea')];

  /* ---------- Date helpers ---------- */
  const wdIdx = (s) => (S.parseDate(s).getDay() + 6) % 7; // Mon = 0
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (s, n) => { const d = S.parseDate(s); d.setDate(d.getDate() + n); return iso(d); };
  const diffDays = (a, b) => Math.round((S.parseDate(b) - S.parseDate(a)) / 86400000);
  const gbp = (v) => (v === null || v === undefined) ? '' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: v % 1 ? 2 : 0 }).format(v);
  const chipNarrow = () => window.matchMedia('(max-width: 480px)').matches;
  const poundsChip = (v) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(Math.trunc(Number(v) || 0));
  const dayName = (s) => S.fmtDate(s, { weekday: 'short' });
  const rel = (s) => {
    const n = diffDays(S.today(), s);
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    if (n > 1 && n < 7) return S.fmtDate(s, { weekday: 'long' });
    return S.fmtDate(s, { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const timeRange = (a, b) => a ? (b ? `${a}–${b}` : a) : '';
  const dueTag = (s, done) => {
    if (done || !s) return null;
    const n = diffDays(S.today(), s);
    if (n < 0) return el('span', { class: 'tag late' }, n === -1 ? 'overdue 1 day' : `overdue ${-n} days`);
    if (n === 0) return el('span', { class: 'tag soon' }, 'today!');
    if (n === 1) return el('span', { class: 'tag soon' }, 'tomorrow');
    if (n <= 3) return el('span', { class: 'tag soon' }, `in ${n} days`);
    return null;
  };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; } };
  const linkA = (u, label) => u ? el('a', { class: 'lnk', href: u, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => e.stopPropagation() }, '🔗 ' + (label || host(u))) : null;
  // Spelling words: the words field, or (older rows) a comma list at the start of notes, e.g. "information, sensation, ... . Posted 19 Oct ..."
  const isSpelling = (r) => r.type === 'homework' && ((r.words && r.words.length) || r.subject === 'spelling' || /spelling/i.test(r.title || ''));
  function spellWords(r) {
    if (r.words && r.words.length) return r.words;
    if (!isSpelling(r) || !r.notes) return [];
    const head = String(r.notes).split(/\.\s|\n/)[0];
    const parts = head.split(/\s*,\s*/).map((w) => w.trim().replace(/\.$/, '')).filter(Boolean);
    return parts.length >= 3 && parts.every((w) => w.length <= 25 && !/\s{1}\S+\s\S+/.test(w)) ? parts : [];
  }
  const spellRest = (r) => (r.words && r.words.length) ? r.notes : (spellWords(r).length ? String(r.notes).split(/\.\s|\n/).slice(1).join('. ').trim() : r.notes);
  const kidTag = (c) => c ? el('span', { class: 'tag kid' + kidCls(c) }, c) : null;
  const sep = (...parts) => parts.filter(Boolean).join(' · ');

  /* ---------- State ---------- */
  let items = [], events = [], notes = [], info = [], profiles = [], contacts = [], routines = [], challenges = [];
  let readings = [], links = [], files = [], activities = [], blocks = [], layoutState = null;
  let pageConfig = { title: null, titles: {}, pins: [], hidden_tabs: [], removed: [], extras: [], can_edit: false, can_scan: false };
  let wordState = { list: [], known: {} };
  let learnKid = localStorage.getItem('fam-learn-kid') || '';
  let learnTab = localStorage.getItem('fam-learn-tab') || 'read';
  let schoolTab = localStorage.getItem('fam-school-tab') || 'kids';
  if (schoolTab === 'girls') schoolTab = 'kids';
  let schoolQ = '';
  let meName = '';
  let selChal = Number(localStorage.getItem('fam-chal') || 0), showDoneChal = false;
  let kid = localStorage.getItem('fam-kid') || '';
  let showPast = false;
  let month = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  let view = 'month';
  let selDay = null;

  const forKid = (r) => { if (!kid) return true; const k = kidKey(r.child); return k === 'both' || k === Hub.kidKey(kid) || (!k && String(r.child).toLowerCase().includes(kid.toLowerCase())); };
  const live = (r) => r.status !== 'cancelled';
  const isDone = (r) => r.status === 'done';

  /* ---------- Editors ---------- */
  function editItem(row, type) {
    const t = row ? row.type : type;
    const values = row ? { ...row, words: (row.words || []).join(', ') || null, weekdays: (row.weekdays || []).join(', ') || null } : { type: t, recurrence: t === 'club' ? 'weekly' : 'none', status: 'todo', ...(t === 'homework' || t === 'payment' ? { due_date: selDay || null } : { date: selDay || null }) };
    S.openForm({
      title: `${TYPES[t].emoji} ${row ? 'Edit' : 'Add'} ${TYPES[t].label.toLowerCase()}`, fields: withChild(FORMS[t] || FORMS.event, row && row.child), values,
      onSubmit: async (body) => {
        if (body.type !== 'club' && !body.recurrence) body.recurrence = 'none';
        const creating = !row;
        const sec = sectionForItem(creating ? body : row);
        const title = body.title || (row && row.title) || 'item';
        await changed(sec, creating ? `Added ${title}` : `Updated ${title}`, async () => {
          const saved = await S.api('family/items' + (row ? '/' + row.id : ''), { method: row ? 'PATCH' : 'POST', body });
          const undo = creating ? { op: 'delete', resource: 'items', id: saved.id } : { op: 'patch', resource: 'items', id: row.id, body: snapshot(row) };
          return { result: saved, undo };
        });
        load();
      },
      onDelete: row ? async () => {
        await changed(sectionForItem(row), `Removed ${row.title}`, async () => {
          await S.api('family/items/' + row.id, { method: 'DELETE' });
          return { result: null, undo: { op: 'insert', resource: 'items', body: snapshot(row) } };
        });
        load();
      } : null,
    });
  }
  const flat = (row) => { if (!row) return {}; const o = { ...row }; for (const k of ['staff', 'links', 'weekdays', 'words']) if (Array.isArray(o[k])) o[k] = o[k].join(', ') || null; return o; };
  // New (0004) resources are saved with PATCH so fields the form doesn't show (links, sort...) are kept.
  function editor(resource, fields, title, row, opts) {
    const o = opts || {};
    S.openForm({
      title: (row ? 'Edit ' : 'Add ') + title, fields: withChild(fields, row && row.child), values: row ? flat(row) : (o.defaults || {}),
      onSubmit: async (body) => {
        const creating = !row;
        const sec = o.section || { notes: 'notes', events: 'events', contacts: 'school', info: 'school', kids: 'school', routines: 'week' }[resource] || 'notes';
        const title = body.title || body.name || body.label || (row && (row.title || row.name || row.label)) || resource;
        await changed(sec, (creating ? 'Added ' : 'Updated ') + title, async () => {
          const saved = await S.api(`family/${resource}${row ? '/' + (o.key || row.id) : (o.key ? '/' + o.key : '')}`, { method: row || o.key ? (o.patch || o.key ? 'PATCH' : 'PUT') : 'POST', body });
          const undo = creating ? { op: 'delete', resource, id: saved.id } : { op: 'patch', resource, id: row.id, body: snapshot(row) };
          return { result: saved, undo };
        });
        load();
      },
      onDelete: row ? async () => {
        const sec = o.section || { notes: 'notes', events: 'events', contacts: 'school', info: 'school', kids: 'school', routines: 'week' }[resource] || 'notes';
        await changed(sec, 'Removed ' + (row.title || row.name || row.label || 'item'), async () => {
          await S.api(`family/${resource}/${row.id}`, { method: 'DELETE' });
          return { result: null, undo: { op: 'insert', resource, body: snapshot(row) } };
        });
        load();
      } : null,
    });
  }
  function sectionForItem(row) {
    if (row.type === 'homework') return 'homework';
    if (row.type === 'payment') return 'pay';
    if (row.type === 'club') return 'clubs';
    if (row.type === 'trip') return 'trips';
    return 'events';
  }
  function snapshot(row) {
    const o = { ...row };
    for (const k of ['id', 'created_by', 'created_at', 'updated_at', 'updated_by', 'amount_cents']) delete o[k];
    return o;
  }
  async function changed(section, summary, fn) {
    const out = await fn();
    if (out && out.undo) {
      try {
        const rec = await S.api('family/activity', { method: 'POST', body: { section, summary: String(summary).slice(0, 180), undo: out.undo } });
        activities.unshift(rec);
        if (S.famUI) S.famUI.toast(rec);
      } catch { /* the edit is saved; undo is best-effort */ }
    }
    return out && out.result;
  }
  async function restore(rec) {
    try {
      const wasRemoval = rec.undo && rec.undo.op === 'insert';
      const res = await S.api('family/activity/' + rec.id + '/restore', { method: 'POST', body: {} });
      const t = document.getElementById('undo-toast'); if (t) t.hidden = true;
      await load();
      if (wasRemoval && res.undo_activity && S.famUI) S.famUI.toast(res.undo_activity, 'Restored, Undo');
    } catch (e) { S.notice(e.message, true); }
  }
  async function restoreDone(row) {
    const rec = activities.find((a) => a.undo && a.undo.op === 'patch' && a.undo.id === row.id && a.undo.body && a.undo.body.status && a.undo.body.status !== 'done');
    if (rec) return restore(rec);
    return setStatus(row, 'todo');
  }
  async function setStatus(row, status) {
    try {
      const label = status === 'done' ? 'done' : status === 'todo' ? 'to do' : status;
      await changed(sectionForItem(row), `${row.title} marked ${label}`, async () => {
        const saved = await S.api('family/items/' + row.id, { method: 'PATCH', body: { status } });
        return { result: saved, undo: { op: 'patch', resource: 'items', id: row.id, body: { status: row.status } } };
      });
      await load();
    } catch (e) { S.notice(e.message, true); }
  }
  const editBtn = (label, fn) => el('button', { class: 'edit', type: 'button', 'aria-label': 'Edit ' + label, title: 'Edit', onclick: fn }, '✏️');

  /* ---------- Occurrences (for Next up and the calendar) ---------- */
  // -> [{ date, end, time, endTime, type, emoji, title, child, done, row, kind: 'item'|'event', note }]
  function occurrences(from, to) {
    const out = [];
    for (const r of items) {
      if (!live(r) || !forKid(r)) continue;
      const base = { type: TYPES[r.type] ? r.type : 'other', emoji: (TYPES[r.type] || TYPES.other).emoji, title: r.title, child: r.child, row: r, kind: 'item', time: r.time, endTime: r.end_time, done: isDone(r) };
      if (r.recurrence === 'weekly' && r.date) {
        const last = r.until_date && r.until_date < to ? r.until_date : to;
        // weekdays: ["tue","thu"] = several sessions a week; otherwise the weekday of `date`
        const offs = (r.weekdays && r.weekdays.length && !r.any_day) ? r.weekdays.map((w) => (WD.indexOf(w) - wdIdx(r.date) + 7) % 7) : [0];
        let d = r.date;
        if (d < addDays(from, -6)) d = addDays(d, Math.floor(diffDays(d, from) / 7) * 7);
        for (; d <= last; d = addDays(d, 7)) for (const off of offs) {
          const x = addDays(d, off);
          if (x >= from && x <= last && x >= r.date) out.push({ ...base, date: x, done: false, note: r.any_day ? 'any day this week' : null });
        }
      } else if (r.type === 'homework' || r.type === 'payment') {
        const d = r.due_date || r.date;
        if (d >= from && d <= to) out.push({ ...base, date: d, note: r.type === 'homework' ? 'due' : gbp(r.amount_gbp) });
      } else if (r.date) {
        const end = r.end_date || r.date;
        if (end >= from && r.date <= to) out.push({ ...base, date: r.date, end, done: false });
        if (r.type === 'trip' && r.due_date && r.status === 'todo' && r.due_date >= from && r.due_date <= to)
          out.push({ ...base, type: 'payment', emoji: '✍️', title: `${r.title}: pay / sign by`, date: r.due_date, time: null, endTime: null, note: gbp(r.amount_gbp) });
      }
    }
    for (const e of events) {
      if (!forKid(e)) continue;
      const end = e.end_date || e.start_date;
      if (end < from || e.start_date > to) continue;
      const [type, emoji] = CAT_LOOK[e.category] || CAT_LOOK.other;
      out.push({ date: e.start_date, end, time: e.time, type, emoji, title: e.title, child: e.child, row: e, kind: 'event' });
    }
    return dedupe(out).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '99') < (b.time || '99') ? -1 : 1));
  }
  // Display-only merge: an older family "date" on the same day as a kids' item with a similar title
  // (e.g. the same school day stored twice) is shown once, as "also: …".
  const STOP = new Set(['example', 'school', 'after', 'before', 'term', 'year', 'club', 'with', 'from', 'this', 'that', 'week', 'class', 'evening', 'morning', 'both', 'and', 'the', 'for']);
  const words = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]+/g, ' ').split(' ').map((w) => w.replace(/s$/, '')).filter((w) => w.length >= 4 && !STOP.has(w) && !STOP.has(w + 's')));
  const similar = (a, b) => { const A = words(a), B = words(b); for (const w of A) if (B.has(w)) return true; return false; };
  function dedupe(list) {
    const drop = new Set();
    for (const e of list) {
      if (e.kind !== 'event') continue;
      const twin = list.find((o) => o.kind === 'item' && o.date === e.date && !drop.has(o) && similar(o.title, e.title));
      if (twin) { drop.add(e); twin.also = [...(twin.also || []), e.title]; }
    }
    return list.filter((o) => !drop.has(o));
  }
  function authorOf(by) { return Hub.authorOf(by); }
  function byBadge(row) {
    if (row && String(row.created_by || '').toLowerCase() === 'seed') return null;
    const who = authorOf(row && row.created_by);
    if (!who) return null;
    return el('span', { class: 'by by-' + who.initial.toLowerCase(), title: 'Added by ' + who.name }, who.initial);
  }
  function londonHM() {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: Hub.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    return parts.find((p) => p.type === 'hour').value + ':' + parts.find((p) => p.type === 'minute').value;
  }
  function whenPhrase(o) {
    const today = S.today(), tomorrow = addDays(today, 1);
    const day = o.date === today ? 'Today' : o.date === tomorrow ? 'Tomorrow' : S.fmtDate(o.date, { weekday: 'short', day: 'numeric', month: 'short' });
    const who = o.child ? ' (' + o.child + ')' : '';
    return [day, o.time].filter(Boolean).join(' ') + ' · ' + o.title + who;
  }
  function nextUpcoming() {
    const today = S.today(), end = addDays(today, 7), now = londonHM();
    const list = occurrences(today, end).filter((o) => !o.done);
    return list.find((o) => o.date > today || (o.date === today && (!o.time || o.time >= now))) || null;
  }
  let comingOcc = null;
  function renderComing() {
    const btn = document.getElementById('coming');
    if (!btn) return;
    const o = nextUpcoming();
    comingOcc = o;
    btn.hidden = o ? null : true;
    const text = document.getElementById('coming-text');
    if (o && text) text.textContent = '⏰ ' + whenPhrase(o);
  }
  function mondayOf(s) {
    const d = S.parseDate(s);
    return addDays(s, -((d.getDay() + 6) % 7));
  }
  function nextOfType(type) {
    const today = S.today();
    return occurrences(today, addDays(today, 21)).find((o) => !o.done && (o.type === type || (type === 'event' && o.kind === 'event')));
  }
  function paintPinLines() {
    const today = S.today();
    const start = mondayOf(today), weekEnd = addDays(start, 6);
    const days = new Set(readings.filter((r) => (!kid || r.child === kid) && r.date >= start && r.date <= weekEnd && !/^no reading/i.test(r.book || '')).map((r) => r.date));
    const lines = {
      learn: days.size + '/7 days this week',
      clubs: (nextOfType('club') && whenPhrase(nextOfType('club'))) || '',
      trips: (nextOfType('trip') && whenPhrase(nextOfType('trip'))) || '',
      pay: (nextOfType('payment') && whenPhrase(nextOfType('payment'))) || '',
      events: (nextOfType('event') && whenPhrase(nextOfType('event'))) || '',
      notes: notes[0] ? notes[0].title : '',
      school: (document.getElementById('school-sum') && document.getElementById('school-sum').textContent) || '',
    };
    document.querySelectorAll('.card[data-sec]').forEach((card) => {
      const text = lines[card.dataset.sec] || '';
      card.dataset.pinLine = text;
      const line = card.querySelector('.pin-line');
      if (line) line.textContent = text;
    });
  }
  const openOcc = (o) => (o.kind === 'item' ? editItem(o.row) : editor('events', EVENT_FIELDS, 'date', o.row));
  const spans = (o, day) => o.date <= day && (o.end || o.date) >= day;

  /* ---------- Challenges (family/challenges, 0005) ---------- */
  const chalKids = (c) => (kid ? c.kids.filter((k) => k.toLowerCase() === kid.toLowerCase()) : c.kids);
  const activeChals = () => challenges.filter((c) => c.status === 'active' && (!kid || chalKids(c).length));
  // steps editor for the challenge form: add / remove / reorder; keeps step ids so the girls' ticks survive
  // CSP is style-src 'self': set widths through CSSOM, never a style="" attribute
  function fill(pct, bg) { const i = el('i'); i.style.width = Math.max(0, Math.min(100, pct || 0)) + '%'; if (bg) i.style.background = bg; return i; }
  function stepsField(initial) {
    let list = (initial || []).map((s) => ({ id: s.id, title: s.title }));
    const ol = el('ol');
    const paint = () => ol.replaceChildren(...list.map((s, i) => el('li', null, el('span', { class: 'no' }, i + 1 + '.'),
      el('input', { type: 'text', value: s.title, 'aria-label': `Step ${i + 1}`, maxlength: 200, oninput: (e) => { s.title = e.target.value; } }),
      el('button', { type: 'button', 'aria-label': `Move step ${i + 1} up`, disabled: i === 0 ? true : null, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; paint(); } }, '↑'),
      el('button', { type: 'button', 'aria-label': `Move step ${i + 1} down`, disabled: i === list.length - 1 ? true : null, onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; paint(); } }, '↓'),
      el('button', { type: 'button', 'aria-label': `Remove step ${i + 1}`, onclick: () => { list.splice(i, 1); paint(); } }, '✕'))));
    const add = el('button', { type: 'button', class: 'addstep', onclick: () => { list.push({ title: '' }); paint(); const ins = ol.querySelectorAll('input'); ins[ins.length - 1].focus(); } }, '+ Add step');
    paint();
    return { render: () => el('div', { class: 'steped', id: 'f-steps' }, ol, add), read: () => list.map((s) => ({ ...(s.id ? { id: s.id } : {}), title: (s.title || '').trim() })).filter((s) => s.title) };
  }
  function editChallenge(row) {
    const sf = stepsField(row ? row.steps : []);
    const keyOf = (name) => 'k_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const taking = (name) => (row ? row.kids : Hub.names).some((k) => k.toLowerCase() === name.toLowerCase());
    const kidFields = Hub.kids.map((k) => f(keyOf(k.name), (k.emoji || '⭐') + ' ' + k.name + ' takes part', 'checkbox'));
    const fields = [f('title', 'Challenge', 'text', { required: true, full: true }), f('emoji', 'Icon (emoji)', 'text'),
      f('status', 'Status', 'select', { options: [['active', '⚡ Active'], ['completed', '🏁 Completed']], required: true, default: 'active' }),
      f('description', 'Description', 'textarea'), f('prize', 'Prize', 'text', { full: true }),
      ...kidFields,
      f('due_date', 'Finish by (optional)', 'date'),
      { name: 'steps', label: 'Steps (books, tasks…) — reorder with the arrows', type: 'custom', render: sf.render, read: sf.read }];
    const values = { status: 'active', emoji: '⚡' };
    if (row) Object.assign(values, row);
    for (const k of Hub.kids) values[keyOf(k.name)] = row ? taking(k.name) : (!kid || kid === k.name);
    S.openForm({
      title: row ? '⚡ Edit challenge' : '⚡ New challenge', fields, values,
      onSubmit: async (b) => {
        const kids = Hub.kids.filter((k) => b[keyOf(k.name)]).map((k) => k.name);
        if (!kids.length) throw new Error('Pick at least one child.');
        const body = { title: b.title, emoji: b.emoji, status: b.status, description: b.description, prize: b.prize, due_date: b.due_date, kids, steps: b.steps };
        const saved = await S.api('family/challenges' + (row ? '/' + row.id : ''), { method: row ? 'PATCH' : 'POST', body });
        selChal = saved.id; localStorage.setItem('fam-chal', String(selChal)); load();
      },
      onDelete: row ? async () => { await S.api('family/challenges/' + row.id, { method: 'DELETE' }); load(); } : null,
    });
  }

  async function tickStep(c, child, step, btn) {
    btn.disabled = true;
    try {
      const done = !(c.progress[child] || []).includes(step.id);
      const upd = await S.api(`family/challenges/${c.id}/progress`, { method: 'PATCH', body: { child, step: step.id, done } });
      challenges = challenges.map((x) => (x.id === upd.id ? upd : x)); renderChallenges();
    } catch (e) { S.notice(e.message, true); btn.disabled = false; }
  }
  function renderChallenges(into) {
    const box = into || document.getElementById('challenges');
    if (!box) return;
    const act = activeChals(), done = challenges.filter((c) => c.status !== 'active' && (!kid || chalKids(c).length));
    const pool = showDoneChal ? [...act, ...done] : act;
    let c = pool.find((x) => x.id === selChal) || pool[0];
    const parts = [];
    if (pool.length > 1) parts.push(el('div', { class: 'chal-switch', role: 'group', 'aria-label': 'Pick a challenge' }, pool.map((x) => el('button', { type: 'button', class: x.status !== 'active' ? 'done-c' : null, 'aria-pressed': String(x === c),
      onclick: () => { selChal = x.id; localStorage.setItem('fam-chal', String(x.id)); renderChallenges(); } }, `${x.emoji || '⚡'} ${x.title}`))));
    if (!c) parts.push(el('p', { class: 'fam-empty' }, challenges.length ? 'No active challenge right now. ' : 'No challenge yet. Tap ', challenges.length ? null : el('strong', null, '+ Challenge'), challenges.length ? null : ' to set one - e.g. read a book series for a special treat 🏆'));
    else {
      parts.push(el('div', { class: 'chal-h' }, el('h3', null, `${c.emoji || '⚡'} ${c.title}`), editBtn(c.title, () => editChallenge(c))));
      if (c.description) parts.push(el('p', { class: 'chal-desc' }, S.links(c.description)));
      if (c.prize) parts.push(el('div', { class: 'prize' }, `Finish all ${c.steps.length || ''} → ${c.prize} 🏆`.replace('all  →', 'all →')));
      const meta = [c.status !== 'active' ? el('span', { class: 'tag ok' }, 'completed 🏁') : null, c.due_date ? el('span', { class: 'tag soon' }, 'finish by ' + S.fmtDate(c.due_date, { day: 'numeric', month: 'short', year: 'numeric' })) : null].filter(Boolean);
      if (meta.length) parts.push(el('p', { class: 'chal-meta' }, meta));
      for (const k of chalKids(c)) {
        const sm = c.summary[k] || { done: 0, total: c.steps.length, percent: 0 }, key = kidKey(k), L = Hub.look(key);
        parts.push(el('div', { class: 'girl' + (key ? ' k-' + key : '') },
          el('div', { class: 'gh' }, el('span', { class: 'nm' }, (L && key !== 'both' ? L.emoji + ' ' : '') + k),
            el('span', { class: 'pbar', role: 'progressbar', 'aria-label': `${k}: ${sm.done} of ${sm.total}`, 'aria-valuemin': '0', 'aria-valuemax': String(sm.total), 'aria-valuenow': String(sm.done) }, fill(sm.percent)),
            el('span', { class: 'pn' }, `${sm.done}/${sm.total}`), sm.complete ? el('span', { class: 'tag ok' }, 'done! 🎉') : null),
          c.steps.length ? el('ul', { class: 'steps' }, c.steps.map((st, i) => { const on = (c.progress[k] || []).includes(st.id);
            const b = el('button', { type: 'button', class: 'step', 'aria-pressed': String(on), 'aria-label': `${k}: ${st.title}${on ? ' (done)' : ''}`, title: on ? 'Tap to untick' : 'Tap when finished' }, `${i + 1} ${st.title}`);
            b.addEventListener('click', () => tickStep(c, k, st, b)); return el('li', null, b); })) : el('p', { class: 'fam-empty' }, 'No steps yet - tap ✏️ to add them.')));
      }
      parts.push(el('p', { class: 'chal-foot' }, 'Tap a step when it\'s finished. ', done.length ? el('button', { type: 'button', onclick: () => { showDoneChal = !showDoneChal; renderChallenges(); } }, showDoneChal ? 'Hide completed' : `Show completed (${done.length})`) : null));
    }
    if (!c && done.length) parts.push(el('p', { class: 'chal-foot' }, el('button', { type: 'button', onclick: () => { showDoneChal = !showDoneChal; renderChallenges(); } }, showDoneChal ? 'Hide completed' : `Show completed (${done.length})`)));
    box.replaceChildren(...parts);
  }

  /* ---------- Collapsible sections (open/closed remembered per device) ---------- */
  const mobileQ = window.matchMedia('(max-width: 999px)');
  const secKey = () => 'fam-open-' + (mobileQ.matches ? 'm' : 'd');
  const DEFAULT_OPEN = { m: ['cal'], d: ['cal', 'learn', 'clubs', 'trips', 'pay', 'events', 'school', 'notes'] };
  function openSet() {
    try {
      const v = JSON.parse(localStorage.getItem(secKey()));
      if (v && typeof v === 'object') {
        if (!('learn' in v) && 'spell' in v) v.learn = v.spell;
        if (!('school' in v) && ('kids' in v || 'contacts' in v || 'info' in v)) v.school = !!(v.kids || v.contacts || v.info);
        return v;
      }
    } catch { /* default */ }
    return null;
  }
  function toggleCard(c) {
    if (document.body.classList.contains('editing')) return;
    const open = !c.classList.contains('is-open');
    c.classList.toggle('is-open', open);
    const btn = c.querySelector('.sec-toggle');
    if (btn) btn.setAttribute('aria-expanded', String(open));
    const body = c.querySelector(':scope > .sec-body');
    if (body) { body.inert = !open; body.setAttribute('aria-hidden', open ? 'false' : 'true'); }
    const cur = openSet() || Object.fromEntries(DEFAULT_OPEN[mobileQ.matches ? 'm' : 'd'].map((k) => [k, true]));
    cur[c.dataset.sec] = open;
    localStorage.setItem(secKey(), JSON.stringify(cur));
  }
  function applySections() {
    const saved = openSet(), def = DEFAULT_OPEN[mobileQ.matches ? 'm' : 'd'];
    document.querySelectorAll('.card[data-sec]').forEach((c) => { const k = c.dataset.sec, open = saved && k in saved ? !!saved[k] : def.includes(k);
      c.classList.toggle('is-open', open); const t = c.querySelector('.sec-toggle'); if (t) t.setAttribute('aria-expanded', String(open));
      const body = c.querySelector(':scope > .sec-body'); if (body) { body.inert = !open; body.setAttribute('aria-hidden', open ? 'false' : 'true'); } });
  }
  function setupCard(c) {
    if (c.dataset.ready) return;
    c.dataset.ready = '1';
    const h = c.querySelector(':scope > .card-h');
    const h2 = h && h.querySelector('h2');
    if (h && h2 && !h.querySelector('.sec-toggle')) {
      const btn = el('button', { type: 'button', class: 'sec-toggle', 'aria-expanded': 'false', 'aria-controls': c.id || null });
      h.insertBefore(btn, h2); btn.append(h2);
      btn.addEventListener('click', (e) => { e.stopPropagation(); toggleCard(c); });
    }
    if (h && !h.querySelector('.sec-chev')) {
      h.append(el('span', { class: 'sec-chev', 'aria-hidden': 'true' }, '▾'));
      h.addEventListener('click', (e) => {
        if (e.target.closest('button, a, input, label, select, textarea, .grip')) return;
        toggleCard(c);
      });
    }
    if (!c.querySelector(':scope > .sec-body')) {
      const body = el('div', { class: 'sec-body' });
      const inner = el('div', { class: 'sec-body-inner' });
      for (const n of [...c.children]) if (n !== h) inner.append(n);
      body.append(inner); c.append(body);
    }
  }
  function setupSections() {
    document.querySelectorAll('.card[data-sec]').forEach(setupCard);
    applySections();
    mobileQ.addEventListener('change', () => { applySections(); closeTiles(); });
  }
  // pinned tiles (phones): one panel open at a time
  const TILES = [['tile-hw', 'hw-body'], ['tile-ch', 'ch-body']];
  function closeTiles() {
    for (const [t, b] of TILES) {
      const tile = document.getElementById(t), body = document.getElementById(b);
      if (!tile || !body) continue;
      tile.setAttribute('aria-expanded', 'false'); body.classList.remove('open');
    }
  }
  function setupTiles() {
    for (const [t, b] of TILES) {
      const tile = document.getElementById(t), body = document.getElementById(b);
      if (!tile || !body) continue;
      tile.addEventListener('click', () => {
        const open = tile.getAttribute('aria-expanded') !== 'true';
        closeTiles(); if (open) { tile.setAttribute('aria-expanded', 'true'); body.classList.add('open'); }
      });
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) closeTiles(); });
  }
  function setSum(id, text, hot) { const e = document.getElementById(id); if (!e) return; e.hidden = false; e.textContent = text || ''; e.classList.toggle('hot', !!hot); }
  function fitSums() {
    document.querySelectorAll('.card[data-sec] > .card-h').forEach((head) => {
      const sum = head.querySelector(':scope > .sum');
      if (!sum) return;
      sum.hidden = false;
      if (!sum.textContent.trim()) return;
      if (head.scrollWidth > head.clientWidth + 1) sum.hidden = true;
    });
  }
  function renderBadges() {
    const today = S.today();
    const narrow = chipNarrow();
    const nx = occurrences(today, addDays(today, 13)).filter((o) => !o.done);
    setSum('next-sum', nx.length ? (narrow ? String(nx.length > 9 ? '9+' : nx.length) : `${nx.length > 9 ? '9+' : nx.length} · next 2 weeks`) : (narrow ? '' : 'all quiet'));
    const first = iso(new Date(month.getFullYear(), month.getMonth(), 1)), last = iso(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    const mo = occurrences(first, last);
    setSum('cal-sum', narrow ? String(mo.length) : `${month.toLocaleDateString('en-GB', { month: 'short' })} · ${mo.length} date${mo.length === 1 ? '' : 's'}`);
    const wd = WD[wdIdx(today)];
    const tw = routines.filter((r) => r.active !== false && r.kind === 'routine' && forKid(r) && (r.weekdays || []).includes(wd)).length
      + items.filter((r) => r.recurrence === 'weekly' && r.date && live(r) && forKid(r) && !r.any_day && (r.weekdays && r.weekdays.length ? r.weekdays : [WD[wdIdx(r.date)]]).includes(wd) && (!r.until_date || r.until_date >= today)).length;
    setSum('week-sum', narrow ? String(tw || '') : `${WD_NAME[wd].slice(0, 3)}: ${tw || 'nothing'}`);
    const sp = items.filter((r) => isSpelling(r) && live(r) && !isDone(r) && forKid(r) && r.source !== 'word-list' && r.due_date && r.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    const testDay = sp ? rel(sp.due_date).replace(/^(\w{3})\w*day$/, '$1') : '';
    setSum('learn-sum', sp ? (narrow ? testDay : 'test ' + testDay) : '');
    const pay = items.filter((r) => r.type === 'payment' && r.status === 'todo' && forKid(r));
    const owed = pay.reduce((a, r) => a + (r.amount_gbp || 0), 0);
    setSum('pay-sum', pay.length ? (narrow ? poundsChip(owed) : `${gbp(owed)} to pay`) : (narrow ? '' : 'all paid'), pay.some((r) => (r.due_date || '') <= addDays(today, 3)));
    const ev = [...events.filter((e) => forKid(e) && (e.end_date || e.start_date) >= today).map((e) => e.start_date), ...items.filter((r) => (r.type === 'event' || r.type === 'other') && live(r) && r.date && forKid(r) && (r.end_date || r.date) >= today).map((r) => r.date)].sort()[0];
    const evDay = ev ? S.fmtDate(ev, { day: 'numeric', month: 'short' }) : '';
    setSum('events-sum', ev ? (narrow ? evDay : 'next ' + evDay) : '');
    setSum('notes-sum', notes.length ? String(notes.length) : '');
    const pr = profiles.filter((p) => !kid || String(p.child).toLowerCase() === kid.toLowerCase());
    const years = [...new Set(pr.map((p) => p.year).filter(Boolean))];
    setSum('school-sum', pr.length ? (narrow ? (years[0] && String(years[0]).length <= 6 ? String(years[0]) : String(pr.length)) : (years.join(' · ') || `${pr.length}`)) : '');
    fitSums();
  }

  /* ---------- Renderers ---------- */
  const emptyMsg = (what) => el('p', { class: 'fam-empty' }, `No ${what} yet. Use + Add.`);

  function renderProfiles() {
    const box = document.getElementById('profiles');
    if (!box) return;
    const show = kid ? [kid] : Hub.names.slice();
    const prof = (n) => profiles.find((p) => String(p.child).toLowerCase() === n.toLowerCase());
    let shared = [];
    if (!kid && show.length > 1 && show.every((n) => prof(n))) {
      const lists = show.map((n) => prof(n).staff || []);
      shared = lists[0].filter((x) => lists.every((list) => list.some((y) => y.toLowerCase() === x.toLowerCase())));
    }
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();
    const card = (n) => {
      const p = prof(n), L = Hub.look(Hub.kidKey(n));
      const staff = p ? (p.staff || []).filter((x) => !shared.some((s) => same(s, x))) : [];
      return el('div', { class: 'kidcard' + Hub.kidCls(n) },
        el('div', { class: 'kc-top' }, el('span', { class: 'kc-emoji', 'aria-hidden': 'true' }, L.emoji),
          el('div', { class: 'kc-name' }, el('strong', null, n), el('span', null, p ? sep(p.year, p.class_name ? p.class_name + ' class' : '') : 'No profile yet')),
          editBtn(n + "'s profile", () => editor('kids', KID_FIELDS, n + "'s profile", p || null, { key: n }))),
        p ? el('dl', { class: 'kc-dl' },
          p.teacher ? [el('dt', null, 'Teacher'), el('dd', null, p.teacher)] : null,
          staff.length ? [el('dt', null, 'Also'), el('dd', null, staff.join(', '))] : null,
          p.school ? [el('dt', null, 'School'), el('dd', null, p.school)] : null) : el('p', { class: 'fam-empty' }, 'Tap the pencil to add the class and teacher.'),
        p && (p.notes || p.class_url) ? el('p', { class: 'kc-notes' }, p.notes || '', ' ', linkA(p.class_url, 'class page')) : null);
    };
    const out = show.map(card);
    if (shared.length) out.push(el('div', { class: 'kidcard k-both' }, el('div', { class: 'kc-top' }, el('span', { class: 'kc-emoji', 'aria-hidden': 'true' }, '👭'),
      el('div', { class: 'kc-name' }, el('strong', null, 'Both'), el('span', null, 'work with'))), el('p', { class: 'kc-notes' }, shared.join(', '))));
    box.replaceChildren(el('div', { class: 'kidcards' }, out));
    const sum = document.getElementById('school-sum');
    if (sum && !sum.textContent && profiles.length && profiles[0].school) sum.textContent = profiles[0].school;
  }

    // "Every week": routines (family/routines) + weekly kids' items (clubs etc.), by weekday; rules underneath.
  function renderWeek() {
    const box = document.getElementById('week');
    const today = S.today();
    const rs = routines.filter((r) => r.active !== false && forKid(r));
    const weekly = items.filter((r) => r.recurrence === 'weekly' && r.date && live(r) && forKid(r) && (!r.until_date || r.until_date >= today));
    const days = Object.fromEntries(WD.map((d) => [d, []])); const anyDay = [], daily = [];
    const chip = (o) => el('li', { class: 'wk' + kidCls(o.child) + (o.t ? ' t-' + o.t : ''), role: 'button', tabindex: '0', title: o.details || '', onclick: o.edit, onkeydown: (e) => { if (e.key === 'Enter') o.edit(); } },
      el('span', { class: 'wk-t' }, o.emoji + ' ' + o.title), el('span', { class: 'wk-m' }, sep(o.time, kid ? '' : (Hub.kidKey(o.child) === 'both' ? '' : (Hub.look(Hub.kidKey(o.child)).name || o.child)), o.starts)), linkA(o.url));
    for (const r of rs.filter((r) => r.kind === 'routine')) {
      const o = { title: r.title, child: r.child, time: r.time, details: r.details, url: r.url, emoji: '🔁', edit: () => editor('routines', ROUTINE_FIELDS, 'routine', r, { patch: true }) };
      if (r.frequency === 'daily') daily.push(o);
      else if (r.frequency === 'any_day' || !(r.weekdays || []).length) anyDay.push(o);
      else for (const d of r.weekdays) days[d].push(o);
    }
    for (const r of weekly) {
      const o = { title: r.title, child: r.child, time: timeRange(r.time, r.end_time), url: r.url, details: r.notes, emoji: (TYPES[r.type] || TYPES.other).emoji, t: r.type,
        starts: r.date > today ? 'from ' + S.fmtDate(r.date, { day: 'numeric', month: 'short' }) : '', edit: () => editItem(r) };
      if (r.any_day) anyDay.push(o); else for (const d of (r.weekdays && r.weekdays.length ? r.weekdays : [WD[wdIdx(r.date)]])) days[d].push(o);
    }
    const used = WD.filter((d, i) => i < 5 || days[d].length);
    const todayWd = WD[wdIdx(today)];
    const rules = rs.filter((r) => r.kind === 'rule');
    const parts = [];
    if (!rs.length && !weekly.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, 'No weekly routines yet. Tap + Routine.')); return; }
    parts.push(el('div', { class: 'wkgrid cols-' + used.length }, used.map((d) => el('div', { class: 'wkday' + (d === todayWd ? ' today' : '') },
      el('h3', null, el('span', { class: 'long' }, WD_NAME[d]), el('span', { class: 'short' }, WD_NAME[d].slice(0, 3))),
      days[d].length ? el('ul', null, days[d].map(chip)) : el('p', { class: 'wk-free' }, '—')))));
    if (anyDay.length || daily.length) parts.push(el('div', { class: 'wkany' }, el('h3', null, '🗓️ Any day this week'), el('ul', null, [...daily.map((o) => ({ ...o, starts: 'every day' })), ...anyDay].map(chip))));
    if (rules.length) parts.push(el('div', { class: 'wkrules' }, el('h3', null, '📋 Good to know'), el('ul', { class: 'rows' }, rules.map((r) => el('li', null,
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)), r.details ? el('div', { class: 'meta pre' }, S.links(r.details)) : null, r.url ? el('div', { class: 'meta' }, linkA(r.url)) : null),
      editBtn(r.title, () => editor('routines', ROUTINE_FIELDS, 'rule', r, { patch: true })))))));
    box.replaceChildren(...parts);
  }

  // Open spelling lists for the girl selected in Reading & learning: the newest ordinary list, plus the Word list.
  function renderSpellings() {
    const box = document.getElementById('spellings');
    if (!box) return;
    const g = Hub.names.includes(learnKid) ? learnKid : (Hub.names.includes(kid) ? kid : (Hub.names[0] || ''));
    const gSlot = Hub.kidKey(g);
    const mine = (r) => { const k = kidKey(r.child); return k === 'both' || k === gSlot; };
    const today = S.today();
    const when = (r) => r.set_date || r.date || r.due_date || '';
    const lists = items.filter((r) => isSpelling(r) && live(r) && !isDone(r) && spellWords(r).length && mine(r) && when(r) <= addDays(today, 7));
    const fromWords = lists.filter((r) => r.source === 'word-list');
    const latest = {};
    for (const r of lists.filter((r) => r.source !== 'word-list').sort((a, b) => when(b).localeCompare(when(a)))) {
      const k = kidKey(r.child) || 'both'; if (!latest[k]) latest[k] = r;
    }
    const order = ['both', ...Hub.names.map((n) => Hub.kidKey(n))];
    const show = [...order.filter((k) => latest[k]).map((k) => latest[k]), ...fromWords];
    const card = (r) => {
      const k = kidKey(r.child) || 'both', L = Hub.look(k);
      return el('div', { class: 'spell k-' + k },
        el('div', { class: 'sp-h' }, el('span', { class: 'sp-who' }, L.emoji + ' ' + L.name), el('span', { class: 'sp-t' }, r.title), editBtn(r.title, () => editItem(r))),
        el('ul', { class: 'words' }, spellWords(r).map((w) => el('li', null, el('button', { type: 'button', class: 'word', onclick: () => S.famUI && S.famUI.speak(w) }, w)))),
        el('p', { class: 'meta' }, sep(when(r) ? 'set ' + S.fmtDate(when(r), { weekday: 'short', day: 'numeric', month: 'short' }) : '', r.due_date ? 'due ' + rel(r.due_date) : '', r.source === 'word-list' ? 'from the word list' : r.source), ' ', linkA(r.url)),
        spellRest(r) ? el('p', { class: 'meta faint' }, S.links(spellRest(r))) : null);
    };
    box.replaceChildren(
      el('div', { class: 'panel-add' }, el('button', { type: 'button', class: 'btn small', id: 'add-spelling', onclick: () => addSpelling() }, '+ Spellings')),
      ...(show.length ? show.map(card) : [el('p', { class: 'fam-empty' }, 'No spelling list yet. Tap + Spellings.')]));
  }
  function addSpelling() {
    S.openForm({
      title: '🔤 Add spellings', values: { child: learnKid || kid || 'Both', set_date: S.today(), subject: 'spelling', status: 'todo', type: 'homework' },
      fields: [f('title', 'Title', 'text', { required: true, full: true, default: 'Spellings' }), CHILD_F, f('set_date', 'Week of', 'date', { required: true }), f('due_date', 'Test / due', 'date', { required: true }),
        f('words', 'Words (comma or one per line)', 'textarea'), URL_F, SOURCE_F],
      onSubmit: async (body) => {
        await changed('learn', `Added spellings ${body.title || ''}`.trim(), async () => {
          const saved = await S.api('family/items', { method: 'POST', body: { ...body, type: 'homework', subject: 'spelling', recurrence: 'none' } });
          return { result: saved, undo: { op: 'delete', resource: 'items', id: saved.id } };
        });
        load();
      },
    });
  }

  function renderContacts() {
    const box = document.getElementById('contacts');
    if (!box) return;
    const list = contacts.filter(forKid);
    if (!list.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, contacts.length ? 'No contacts for this filter.' : 'No school contacts yet - teachers, office, clubs… (older ones are under Key info).')); return; }
    box.replaceChildren(el('ul', { class: 'rows contacts' }, list.map((c) => el('li', null,
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, c.name, ' ', kidTag(c.child)),
        el('div', { class: 'meta' }, sep(c.role, c.source)),
        (c.email || c.phone || c.class_url) ? el('div', { class: 'meta' }, c.email ? el('a', { href: 'mailto:' + c.email }, '✉️ ' + c.email) : null, ' ', c.phone ? el('a', { href: 'tel:' + c.phone.replace(/\s+/g, '') }, '📞 ' + c.phone) : null, ' ', linkA(c.class_url)) : null,
        c.notes ? el('div', { class: 'meta faint pre' }, S.links(c.notes)) : null),
      editBtn(c.name, () => editor('contacts', CONTACT_FIELDS, 'contact', c, { patch: true }))))));
  }

  function renderStats() {
    const today = S.today();
    const hw = items.filter((r) => r.type === 'homework' && r.status === 'todo' && forKid(r));
    const pay = items.filter((r) => r.type === 'payment' && r.status === 'todo' && forKid(r));
    const owed = pay.reduce((s, r) => s + (r.amount_gbp || 0), 0);
    const trips = items.filter((r) => r.type === 'trip' && live(r) && forKid(r) && (r.end_date || r.date) >= today && diffDays(today, r.date) <= 30);
    const late = [...hw, ...pay].filter((r) => (r.due_date || r.date) < today).length;
    document.getElementById('stats').replaceChildren(
      el('span', { class: 'pill t-homework' }, `📚 ${hw.length} to do`),
      el('span', { class: 'pill t-payment' }, `💷 ${gbp(owed)} to pay`),
      el('span', { class: 'pill t-trip' }, `🚌 ${trips.length} trip${trips.length === 1 ? '' : 's'} this month`),
      ...(late ? [el('span', { class: 'pill' }, `⏰ ${late} overdue`)] : []), ...termPills());
  }

  // Holiday now / next, and the next term date, within 3 weeks
  function termPills() {
    const today = S.today(), soon = addDays(today, 21), out = [];
    const ev = events.filter((e) => (e.category === 'holiday' || e.category === 'term') && forKid(e)).sort((a, b) => a.start_date.localeCompare(b.start_date));
    const hol = ev.find((e) => e.category === 'holiday' && (e.end_date || e.start_date) >= today && e.start_date <= soon);
    if (hol) out.push(el('span', { class: 'pill t-holiday' }, `🏖️ ${hol.title} ${hol.start_date <= today ? 'until ' + S.fmtDate(hol.end_date || hol.start_date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'from ' + rel(hol.start_date)}`));
    const term = ev.find((e) => e.category === 'term' && e.start_date >= today && e.start_date <= soon);
    if (term) out.push(el('span', { class: 'pill t-term' }, `🏫 ${/back/i.test(term.title) ? 'Back to school' : term.title} ${rel(term.start_date)}`));
    return out;
  }

  function whenBox(d) {
    return el('span', { class: 'when' + (d === S.today() ? ' today' : ''), 'aria-hidden': 'true' },
      el('span', { class: 'd' }, d === S.today() ? 'today' : dayName(d)), el('span', { class: 'n' }, S.parseDate(d).getDate()));
  }

  function renderNext() {
    const box = document.getElementById('next');
    if (!box) return;
    const today = S.today();
    const list = occurrences(today, addDays(today, 13)).filter((o) => !o.done).slice(0, 9);
    if (!list.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, 'Nothing in the next two weeks 🎈 Use + Add.')); return; }
    box.replaceChildren(el('ul', { class: 'next-grid' }, list.map((o) => el('li', { role: 'button', tabindex: '0', 'aria-label': `${o.title}, ${rel(o.date)}`, onclick: () => openOcc(o), onkeydown: (e) => { if (e.key === 'Enter') openOcc(o); } },
      whenBox(o.date), el('span', { class: 'ico t-' + o.type + kidCls(o.child), 'aria-hidden': 'true' }, o.emoji),
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, o.title), el('div', { class: 'meta' }, sep(rel(o.date), timeRange(o.time, o.endTime), o.note, o.child, o.also ? 'also: ' + o.also.join(', ') : '')))))));
  }

  function fresh(resource, id) {
    return S.famUI && S.famUI.wasJustAdded(resource, id) ? el('div', { class: 'just-added' }, 'Just added') : null;
  }
  function holdOn(node, date, occ) {
    if (S.famHub) S.famHub.bindHold(node, () => S.famHub.openHold({ date, occ, x: 24, y: 120 }));
  }
  function openDetail(o, ev) {
    if (ev) ev.stopPropagation();
    if (S.famHub) S.famHub.openDetail(o);
    else openOcc(o);
  }
  function openDay(list, index, ev) {
    if (ev) ev.stopPropagation();
    const start = list[index] || list[0];
    if (!start) return;
    if (S.famHub) S.famHub.openDetail(start, { list, index: list.indexOf(start) });
    else openOcc(start);
  }

  function renderClubs() {
    const today = S.today();
    const clubs = items.filter((r) => r.type === 'club' && live(r) && forKid(r) && (!r.until_date || r.until_date >= today))
      .sort((a, b) => ((S.parseDate(a.date).getDay() + 6) % 7) - ((S.parseDate(b.date).getDay() + 6) % 7) || (a.time || '').localeCompare(b.time || ''));
    const box = document.getElementById('clubs');
    document.getElementById('clubs-sum').textContent = clubs.length ? (chipNarrow() ? String(clubs.length) : `${clubs.length} a week`) : '';
    if (!clubs.length) { box.replaceChildren(emptyMsg('clubs', '🎨 + Club')); return; }
    box.replaceChildren(el('ul', { class: 'rows' }, clubs.map((r) => {
      const weekly = r.recurrence === 'weekly';
      return el('li', null, el('span', { class: 'when' }, el('span', { class: 'd' }, weekly ? 'every' : 'once'), el('span', { class: 'n' }, dayName(r.date))),
        el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)), fresh('items', r.id),
          el('div', { class: 'meta' }, sep(timeRange(r.time, r.end_time), r.location, weekly ? (r.date > today ? 'starts ' + S.fmtDate(r.date, { day: 'numeric', month: 'short' }) : (r.until_date ? 'until ' + S.fmtDate(r.until_date, { day: 'numeric', month: 'short' }) : '')) : S.fmtDate(r.date)))),
        editBtn(r.title, () => editItem(r)));
    })));
  }

  function renderHomework(into) {
    const today = S.today();
    const all = items.filter((r) => r.type === 'homework' && live(r) && forKid(r));
    const todo = all.filter((r) => !isDone(r)).sort((a, b) => (a.due_date || a.date || '').localeCompare(b.due_date || b.date || ''));
    const done = all.filter((r) => isDone(r) && (r.updated_at || r.due_date || '').slice(0, 10) >= addDays(today, -14)).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    const sum = document.getElementById('hw-sum'); if (sum) sum.textContent = all.length ? `${todo.length} to do` : '';
    const box = into || document.getElementById('homework');
    if (!box) return;
    const row = (r) => el('li', null,
      el('button', { class: 'tick', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Mark done: ' + r.title, onclick: () => setStatus(r, 'done') }, '✓'),
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)), fresh('items', r.id),
        el('div', { class: 'meta' }, sep(r.due_date ? 'due ' + rel(r.due_date) : (r.set_date || r.date) ? 'set ' + rel(r.set_date || r.date) : '', spellWords(r).length ? `🔤 ${spellWords(r).length} words` : '', r.subject && r.subject !== 'spelling' ? r.subject : ''), ' ', dueTag(r.due_date, false), ' ', linkA(r.url))),
      editBtn(r.title, () => editItem(r)));
    const recent = done.length ? el('details', { class: 'recent', open: true },
      el('summary', null, `Recently done (${done.length})`),
      el('ul', { class: 'rows' }, done.map((r) => el('li', { class: 'done' },
        el('button', { type: 'button', class: 'restore', onclick: () => restoreDone(r) }, 'Restore'),
        el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)),
          el('div', { class: 'meta' }, r.due_date ? 'due ' + rel(r.due_date) : '')),
        editBtn(r.title, () => editItem(r)))))) : null;
    if (!todo.length && !done.length) { box.replaceChildren(all.length ? el('p', { class: 'fam-empty' }, 'All done! 🌟') : emptyMsg('homework', '📚 + Homework')); return; }
    box.replaceChildren(...[todo.length ? el('ul', { class: 'rows' }, todo.map(row)) : el('p', { class: 'fam-empty' }, 'All done! 🌟'), recent].filter(Boolean));
  }

  function renderPayments() {
    const today = S.today();
    const all = items.filter((r) => r.type === 'payment' && live(r) && forKid(r));
    const todo = all.filter((r) => !isDone(r)).sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
    const paid = all.filter((r) => isDone(r) && r.updated_at.slice(0, 10) >= addDays(today, -14)).slice(0, 3);
    const owed = todo.reduce((s, r) => s + (r.amount_gbp || 0), 0);
    document.getElementById('pay-sum').textContent = todo.length ? (chipNarrow() ? poundsChip(owed) : `${gbp(owed)} to pay`) : '';
    const box = document.getElementById('payments');
    if (!todo.length && !paid.length) { box.replaceChildren(all.length ? el('p', { class: 'fam-empty' }, 'All paid up! 🎉') : emptyMsg('payments', '💷 + Payment')); return; }
    box.replaceChildren(el('ul', { class: 'rows' }, [...todo, ...paid].map((r) => el('li', { class: isDone(r) ? 'done' : null },
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)),
        el('div', { class: 'meta' }, el('span', { class: 'amt' }, gbp(r.amount_gbp)), ' · due ' + rel(r.due_date), ' ', dueTag(r.due_date, isDone(r)))),
      el('button', { class: 'paybtn', type: 'button', 'aria-pressed': String(isDone(r)), 'aria-label': (isDone(r) ? 'Mark unpaid: ' : 'Mark paid: ') + r.title, onclick: () => setStatus(r, isDone(r) ? 'todo' : 'done') }, isDone(r) ? 'Paid ✓' : 'Mark paid'),
      editBtn(r.title, () => editItem(r))))));
  }

  function renderTrips() {
    const today = S.today();
    const trips = items.filter((r) => r.type === 'trip' && forKid(r) && (r.end_date || r.date) >= today);
    document.getElementById('trips-sum').textContent = trips.length ? (chipNarrow() ? `${trips.length} trip${trips.length === 1 ? '' : 's'}` : `${trips.length} coming up`) : '';
    const box = document.getElementById('trips');
    if (!trips.length) { box.replaceChildren(emptyMsg('school trips', '🚌 + Trip')); return; }
    box.replaceChildren(el('ul', { class: 'rows' }, trips.slice(0, 6).map((r) => {
      const sorted = r.status === 'done', cancelled = r.status === 'cancelled';
      const state = cancelled ? el('span', { class: 'tag late' }, 'cancelled')
        : sorted ? el('span', { class: 'tag ok' }, 'sorted ✓')
          : (r.amount_gbp || r.due_date) ? el('span', { class: 'tag soon' }, sep(r.amount_gbp ? 'pay ' + gbp(r.amount_gbp) : 'sign form', r.due_date ? 'by ' + S.fmtDate(r.due_date, { day: 'numeric', month: 'short' }) : '')) : null;
      return el('li', { class: cancelled ? 'done' : null }, whenBox(r.date),
        el('span', { class: 'main' }, el('div', { class: 'ttl' }, r.title, ' ', kidTag(r.child)),
          el('div', { class: 'meta' }, sep(rel(r.date) + (r.end_date && r.end_date !== r.date ? ' → ' + S.fmtDate(r.end_date, { day: 'numeric', month: 'short' }) : ''), timeRange(r.time, r.end_time), r.location), ' ', state)),
        editBtn(r.title, () => editItem(r)));
    })), ...(trips.length > 6 ? [el('p', { class: 'more' }, `+${trips.length - 6} more in the calendar`)] : []));
  }

  function renderEvents() {
    const today = S.today();
    // Older family "dates" plus kids' items of type event/other, in one list.
    let rows = [
      ...events.map((e) => { const [type, emoji] = CAT_LOOK[e.category] || CAT_LOOK.other;
        return { id: e.id, start: e.start_date, end: e.end_date || e.start_date, time: e.time, endTime: null, type, emoji, title: e.title, child: e.child, location: e.location, notes: e.notes, kind: 'event', edit: () => editor('events', EVENT_FIELDS, 'date', e) }; }),
      ...items.filter((r) => (r.type === 'event' || r.type === 'other') && live(r) && r.date).map((r) => ({ id: r.id, start: r.date, end: r.end_date || r.date, time: r.time, endTime: r.end_time,
        type: r.type, emoji: TYPES[r.type].emoji, title: r.title, child: r.child, location: r.location, notes: r.notes, kind: 'item', url: r.url, edit: () => editItem(r) })),
    ];
    // hide an older "date" when a kids' item on the same day has a similar title (display only)
    for (const e of rows) if (e.kind === 'event') { const t = rows.find((o) => o.kind === 'item' && o.start === e.start && similar(o.title, e.title)); if (t) { e.hide = true; t.also = [...(t.also || []), e.title]; } }
    rows = rows.filter((e) => !e.hide).filter(forKid).filter((e) => showPast || e.end >= today).sort((a, b) => a.start.localeCompare(b.start) || (a.time || '99').localeCompare(b.time || '99'));
    const box = document.getElementById('events');
    if (!rows.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, showPast ? 'No dates yet.' : 'No events, term dates, holidays or birthdays coming up. Use + Add.')); return; }
    const shown = rows.slice(0, 6);
    box.replaceChildren(el('ul', { class: 'rows' }, shown.map((e) => {
      const range = e.end !== e.start ? `${S.fmtDate(e.start, { day: 'numeric', month: 'short' })} – ${S.fmtDate(e.end, { day: 'numeric', month: 'short' })}` : rel(e.start);
      return el('li', { class: e.end < today ? 'done' : null }, el('span', { class: 'ico t-' + e.type + kidCls(e.child), 'aria-hidden': 'true' }, e.emoji),
        el('span', { class: 'main' }, el('div', { class: 'ttl' }, e.title, ' ', kidTag(e.child)),
          el('div', { class: 'meta' }, sep(range, timeRange(e.time, e.endTime), e.location, e.also ? 'also: ' + e.also.join(', ') : ''), ' ', linkA(e.url)),
          e.notes ? el('div', { class: 'meta' }, S.links(e.notes)) : null,
          S.famUI ? S.famUI.attachments(e.kind === 'item' ? 'item' : 'event', e.id) : null),
        editBtn(e.title, e.edit));
    })), ...(rows.length > 6 ? [el('p', { class: 'more' }, `+${rows.length - 6} more in the calendar`)] : []));
  }

  function noteWhen(iso) {
    if (!iso) return '';
    const day = String(iso).slice(0, 10);
    if (day === S.today()) return 'Today';
    if (day === addDays(S.today(), -1)) return 'Yesterday';
    return S.fmtDate(day, { day: 'numeric', month: 'short' });
  }
  function openNote(row, defaults) {
    editor('notes', noteFields(row || defaults || {}), 'note', row || null, defaults ? { defaults } : undefined);
  }
  async function unpinNote(n) {
    await changed('notes', 'Unpinned ' + (n.title || 'note'), async () => {
      const saved = await S.api('family/notes/' + n.id, { method: 'PATCH', body: { pinned: false } });
      return { result: saved, undo: { op: 'patch', resource: 'notes', id: n.id, body: { pinned: true, pin_scope: n.pin_scope || 'shared' } } };
    });
    load();
  }
  function openPostit(n) {
    let dlg = document.getElementById('postit-dialog');
    if (!dlg) { dlg = el('dialog', { class: 'detail', id: 'postit-dialog', 'aria-labelledby': 'postit-h' }); document.body.append(dlg); }
    const who = String(n.created_by || '').toLowerCase() === 'seed' ? null : authorOf(n.created_by);
    dlg.replaceChildren(
      el('h2', { id: 'postit-h' }, n.title || 'Note'),
      n.body ? el('p', null, n.body) : null,
      el('p', { class: 'detail-by' }, who ? 'From ' + who.name + (noteWhen(n.created_at) ? ' · ' + noteWhen(n.created_at) : '') : 'Added earlier'),
      el('div', { class: 'detail-actions' },
        el('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Close'),
        el('button', { type: 'button', class: 'btn', onclick: () => { dlg.close(); unpinNote(n); } }, 'Unpin'),
        el('button', { type: 'button', class: 'btn primary', onclick: () => { dlg.close(); openNote(n); } }, 'Edit')));
    if (!dlg.open) dlg.showModal();
  }
  function renderPostits() {
    const box = document.getElementById('postits');
    if (!box) return;
    const pins = notes.filter((n) => n.pinned && (n.pin_scope === 'shared' || n.pin_scope === 'private'));
    box.hidden = pins.length ? null : true;
    box.replaceChildren(...pins.map((n) => {
      const who = String(n.created_by || '').toLowerCase() === 'seed' ? null : authorOf(n.created_by);
      return el('button', { type: 'button', class: 'postit', onclick: () => openPostit(n) },
        el('strong', null, n.title || 'Note'),
        n.body ? el('p', null, n.body) : null,
        el('span', { class: 'postit-meta' },
          who ? el('span', { class: 'by by-' + who.initial.toLowerCase(), title: who.name }, who.initial) : null,
          el('span', null, who ? noteWhen(n.created_at) : 'Added earlier'),
          n.pin_scope === 'private' ? el('span', { class: 'mine' }, 'Just me') : null));
    }));
  }
  function renderNotes() {
    const box = document.getElementById('notes');
    if (!notes.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, 'No notes yet - handy for uniform, packed lunches, reminders.')); return; }
    box.replaceChildren(el('ul', { class: 'rows' }, notes.map((n) => el('li', null,
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, n.pinned ? '📌 ' : '', n.title), fresh('notes', n.id), n.body ? el('div', { class: 'meta pre' }, S.links(n.body)) : null),
      editBtn(n.title, () => openNote(n))))));
  }

  function renderInfo() {
    const box = document.getElementById('info');
    if (!box) return;
    if (!info.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, 'No key info yet - school office, teachers, GP, term dates…')); return; }
    const out = [];
    for (const [cat, label] of INFO_CATS) {
      const group = info.filter((i) => i.category === cat);
      if (!group.length) continue;
      out.push(el('h3', { class: 'mt-sm small muted' }, label));
      out.push(el('ul', { class: 'rows' }, group.map((i) => el('li', null,
        el('span', { class: 'main' }, el('div', { class: 'ttl' }, i.label), el('div', { class: 'meta' }, S.links(i.value || '')), i.notes ? el('div', { class: 'meta faint pre' }, S.links(i.notes)) : null),
        editBtn(i.label, () => editor('info', INFO_FIELDS, 'information', i))))));
    }
    box.replaceChildren(...out);
  }

  function occRow(o) {
    const li = el('li', { class: o.done ? 'done' : null }, el('span', { class: 'ico t-' + o.type + kidCls(o.child), 'aria-hidden': 'true' }, o.emoji),
      el('span', { class: 'main', role: 'button', tabindex: '0', onclick: () => openDetail(o), onkeydown: (e) => { if (e.key === 'Enter') openDetail(o); } }, el('div', { class: 'ttl' }, byBadge(o.row), o.title, ' ', kidTag(o.child)),
        el('div', { class: 'meta' }, sep(timeRange(o.time, o.endTime), o.note, o.end && o.end !== o.date ? 'until ' + S.fmtDate(o.end, { day: 'numeric', month: 'short' }) : '', o.row.location, o.also ? 'also: ' + o.also.join(', ') : ''), ' ', linkA(o.row.url))),
      editBtn(o.title, () => openOcc(o)));
    holdOn(li, o.date, o);
    return li;
  }

  function renderCalendar() {
    const y = month.getFullYear(), m = month.getMonth();
    document.getElementById('cal-title').textContent = month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    document.getElementById('view-month').setAttribute('aria-pressed', String(view === 'month'));
    document.getElementById('view-agenda').setAttribute('aria-pressed', String(view === 'agenda'));
    const first = iso(new Date(y, m, 1)), last = iso(new Date(y, m + 1, 0));
    const today = S.today();
    const box = document.getElementById('cal'), detail = document.getElementById('daydetail');
    if (view === 'agenda') {
      // current month: start the list at today (earlier days are in Month view)
      const from = first <= today && today <= last ? today : first;
      const occ = occurrences(from, last);
      const days = [];
      for (let d = from; d <= last; d = addDays(d, 1)) {
        const list = occ.filter((o) => o.date === d || (o.date < from && d === from && spans(o, d)));
        if (list.length) days.push(el('li', { class: d < today ? 'past' : null }, whenBox(d), el('ul', { class: 'rows' }, list.map(occRow))));
      }
      box.replaceChildren(days.length ? el('ul', { class: 'agenda' }, days) : el('p', { class: 'fam-empty' }, 'Nothing this month yet. Use + Add.'));
      detail.replaceChildren();
      return;
    }
    const start = addDays(first, -((new Date(y, m, 1).getDay() + 6) % 7));
    const end = addDays(start, 41);
    const occ = occurrences(start, end);
    const grid = el('div', { class: 'mgrid', role: 'grid', 'aria-label': 'Month calendar' },
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => el('div', { class: 'dow', 'aria-hidden': 'true' }, d)));
    const weeks = diffDays(start, last) < 35 ? 35 : 42;
    const whoMark = (o) => {
      const key = kidKey(o.child);
      if (key === 'both') return Hub.kids.map((k) => k.initial || k.name.charAt(0)).join('+');
      const one = Hub.kids[Number(key)];
      return one ? (one.initial || one.name.charAt(0)) : '';
    };
    const wideCal = window.matchMedia('(min-width: 1100px)').matches;
    const cap = wideCal ? 2 : 3;
    for (let i = 0; i < weeks; i++) {
      const d = addDays(start, i), dt = S.parseDate(d);
      const list = occ.filter((o) => spans(o, d));
      const cls = ['mday', d.slice(0, 7) !== first.slice(0, 7) && 'other', d === today && 'today', d === selDay && 'sel', (dt.getDay() % 6 === 0) && 'weekend'].filter(Boolean).join(' ');
      const cell = el('div', { class: cls, role: 'gridcell' });
      const label = `${S.fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.length ? list.map((o) => o.title).join(', ') : 'nothing. Press and hold to add.'}`;
      const num = el('button', { type: 'button', class: 'daynum', 'aria-label': label, onclick: (e) => { e.stopPropagation(); if (list.length) openDay(list, 0, e); else { selDay = selDay === d ? null : d; renderCalendar(); } } }, String(dt.getDate()));
      cell.append(num);
      cell.addEventListener('click', (e) => {
        if (e.target.closest('.ev, .dot, .daynum, .ev-more')) return;
        if (list.length) openDay(list, 0, e);
        else { selDay = selDay === d ? null : d; renderCalendar(); }
      });
      holdOn(cell, d, list.length === 1 ? list[0] : null);
      for (const o of list.slice(0, cap)) {
        const whenTitle = [o.time, o.title].filter(Boolean).join(' ');
        const b = el('button', { type: 'button', class: 'ev t-' + o.type + kidCls(o.child) + (o.done ? ' done' : ''), 'aria-label': o.title, onclick: (e) => openDay(list, list.indexOf(o), e) },
          ...(wideCal ? [whenTitle] : [byBadge(o.row), el('span', { class: 'who' }, whoMark(o)), `${o.emoji} ${o.time ? o.time + ' ' : ''}${o.title}`]));
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        holdOn(b, d, o);
        cell.append(b);
      }
      if (list.length > cap) cell.append(el('button', { type: 'button', class: 'ev-more', onclick: (e) => openDay(list, cap, e) }, `+${list.length - cap} more`));
      const dots = el('span', { class: 'dots' });
      for (const o of list.slice(0, 6)) {
        const dot = el('button', { type: 'button', class: 'dot t-' + o.type + kidCls(o.child), 'aria-label': o.title, onclick: (e) => openDay(list, list.indexOf(o), e) });
        dot.addEventListener('pointerdown', (e) => e.stopPropagation());
        holdOn(dot, d, o);
        dots.append(dot);
      }
      cell.append(dots);
      grid.append(cell);
    }
    box.replaceChildren(grid);
    if (selDay) {
      const list = occ.filter((o) => spans(o, selDay));
      detail.replaceChildren(el('div', { class: 'daydetail' }, el('h3', null, S.fmtDate(selDay, { weekday: 'long', day: 'numeric', month: 'long' })),
        list.length ? el('ul', { class: 'rows' }, list.map(occRow)) : el('p', { class: 'fam-empty' }, 'Free day! Use + Add to put something on this date.')));
    } else detail.replaceChildren();
  }

  function renderKids() {
    if (kid && !Hub.names.includes(kid)) kid = '';
    const chip = (name, label, cls) => el('button', { type: 'button', class: 'chip' + cls, 'aria-pressed': String(kid === name),
      onclick: () => { kid = name; localStorage.setItem('fam-kid', kid); renderAll(); } }, label);
    const box = document.getElementById('kids');
    if (box) box.replaceChildren(chip('', 'Both', ' k-both'), ...Hub.kids.map((k) => chip(k.name, (k.emoji ? k.emoji + ' ' : '') + k.name, Hub.kidCls(k.name))));
  }

  function bannerTitle() {
    const title = pageConfig && pageConfig.title;
    return title || Hub.hubTitle;
  }
  function applyTitles() {
    const custom = pageConfig && pageConfig.title;
    document.title = (custom || Hub.title) + (Hub.siteName ? ' · ' + Hub.siteName : '');
    const kicker = document.getElementById('hub-kicker');
    if (kicker && !document.body.classList.contains('editing')) kicker.textContent = Hub.school || Hub.title;
    if (document.body.classList.contains('editing')) return;
    const h1 = document.querySelector('.easel-copy h1');
    if (h1) h1.textContent = bannerTitle();
    document.querySelectorAll('.card[data-sec] h2').forEach((h2) => {
      const custom = pageConfig.titles && pageConfig.titles[h2.closest('[data-sec]').dataset.sec];
      h2.textContent = custom || h2.dataset.base || h2.textContent;
    });
  }
  function renderBlocks(sectionId, box) {
    const rows = blocks.filter((b) => b.section_id === sectionId).sort((a, b) => (a.sort - b.sort) || a.id - b.id);
    if (!rows.length) { box.replaceChildren(el('p', { class: 'fam-empty' }, 'Nothing here yet. Use + Note.')); return; }
    box.replaceChildren(el('ul', { class: 'rows' }, rows.map((n) => el('li', null,
      el('span', { class: 'main' }, el('div', { class: 'ttl' }, n.title), fresh('blocks', n.id), n.body ? el('div', { class: 'meta pre' }, S.links(n.body)) : null),
      editBtn(n.title, () => editBlock(sectionId, n))))));
  }
  function editBlock(sectionId, row) {
    S.openForm({
      title: row ? 'Edit note' : 'Add note',
      values: row || {},
      fields: [f('title', 'Title', 'text', { required: true, full: true }), f('body', 'Details', 'textarea')],
      onSubmit: async (body) => {
        await changed('notes', (row ? 'Updated ' : 'Added ') + (body.title || 'note'), async () => {
          const saved = await S.api('family/blocks' + (row ? '/' + row.id : ''), { method: row ? 'PATCH' : 'POST', body: { ...body, section_id: sectionId, sort: row ? row.sort : 0 } });
          const undo = row
            ? { op: 'patch', resource: 'blocks', id: row.id, body: { section_id: row.section_id, title: row.title, body: row.body, sort: row.sort } }
            : { op: 'delete', resource: 'blocks', id: saved.id };
          return { result: saved, undo };
        });
        load();
      },
      onDelete: row ? async () => {
        await changed('notes', 'Removed ' + (row.title || 'note'), async () => {
          await S.api('family/blocks/' + row.id, { method: 'DELETE' });
          return { result: null, undo: { op: 'insert', resource: 'blocks', body: { section_id: row.section_id, title: row.title, body: row.body, sort: row.sort || 0 } } };
        });
        load();
      } : null,
    });
  }
  function renderExtras() {
    const dash = document.getElementById('dash');
    if (!dash) return;
    const want = new Set((pageConfig.extras || []).map((e) => e.id));
    dash.querySelectorAll(':scope > .card[data-extra]').forEach((n) => { if (!want.has(n.dataset.sec)) n.remove(); });
    const tail = document.getElementById('hidden-box');
    for (const ex of pageConfig.extras || []) {
      let card = dash.querySelector(':scope > .card[data-sec="' + ex.id + '"]');
      if (!card) {
        const box = el('div', { id: 'block-' + ex.id });
        card = el('section', { class: 'card wide t-notes', 'data-sec': ex.id, 'data-extra': '1' },
          el('div', { class: 'card-h' }, el('h2', { 'data-base': ex.title }, ex.title),
            el('button', { class: 'btn small', type: 'button', onclick: () => editBlock(ex.id, null) }, '+ Note')),
          box);
        dash.insertBefore(card, tail);
        setupCard(card);
        if (S.famUI && S.famUI.decorateCard) S.famUI.decorateCard(card);
        if (S.famHub) S.famHub.decorate(card);
      }
      const h2 = card.querySelector('h2');
      if (h2 && !document.body.classList.contains('editing')) {
        h2.dataset.base = ex.title;
        h2.textContent = (pageConfig.titles && pageConfig.titles[ex.id]) || ex.title;
      }
      const box = document.getElementById('block-' + ex.id);
      if (box) renderBlocks(ex.id, box);
    }
  }
  async function removeOcc(o) {
    const row = o.row;
    if (!row) return;
    if (o.kind === 'item') {
      await changed(sectionForItem(row), 'Removed ' + row.title, async () => {
        await S.api('family/items/' + row.id, { method: 'DELETE' });
        return { result: null, undo: { op: 'insert', resource: 'items', body: snapshot(row) } };
      });
    } else {
      await changed('events', 'Removed ' + row.title, async () => {
        await S.api('family/events/' + row.id, { method: 'DELETE' });
        return { result: null, undo: { op: 'insert', resource: 'events', body: snapshot(row) } };
      });
    }
    await load();
  }
  async function saveConfig(partial) {
    pageConfig = await S.api('family/config', { method: 'PATCH', body: partial });
    return pageConfig;
  }
  async function setPin(token, on) {
    const pins = [...(pageConfig.pins || [])];
    const at = pins.indexOf(token);
    if (on && at < 0) {
      if (pins.length >= 2) {
        if (S.famHub && S.famHub.pinNote) S.famHub.pinNote();
        else S.notice('You can pin two things. Unpin one to pin something else.');
        if (S.famHub) S.famHub.apply();
        return;
      }
      pins.push(token);
    } else if (!on && at >= 0) pins.splice(at, 1);
    else return;
    try {
      await saveConfig({ pins });
      if (S.famHub) S.famHub.apply();
      if (S.famUI) S.famUI.renderLearn();
    } catch (e) {
      if (/only 2 pins/i.test(e.message || '') && S.famHub && S.famHub.pinNote) S.famHub.pinNote();
      else S.notice(e.message, true);
      if (S.famHub) S.famHub.apply();
    }
  }
  async function setTabHidden(id, hidden) {
    const tabs = new Set(pageConfig.hidden_tabs || []);
    if (hidden) tabs.add(id); else tabs.delete(id);
    if (tabs.size >= 7) { S.notice('Keep at least one tab.'); return; }
    try {
      await saveConfig({ hidden_tabs: [...tabs] });
      if (S.famUI) S.famUI.renderLearn();
      if (S.famHub) S.famHub.apply();
    } catch (e) { S.notice(e.message, true); }
  }

  function renderAll() {
    renderKids(); renderStats(); renderWeek(); renderClubs(); renderHomework(); renderPayments(); renderTrips(); renderEvents(); renderNotes(); renderCalendar(); renderChallenges(); renderBadges();
    renderExtras(); applyTitles(); renderPostits(); renderComing(); paintPinLines();
    if (S.famUI) { S.famUI.renderLearn(); S.famUI.renderSchool(); S.famUI.applyLayout(layoutState); S.famUI.paintUndo(); }
    fitSums();
    if (S.famHub) S.famHub.apply();
  }

  async function load() {
    try {
      const opt = (p) => S.api(p).catch(() => ({ items: [] })); // newer resources: don't break the page if a migration is missing
      const [it, ev, nt, inf, kp, ct, rt, ch, rd, lk, wd, fl, act, lay, blk, cfg] = await Promise.all([
        S.api('family/items?limit=1000'), S.api('family/events?limit=1000'), S.api('family/notes'), S.api('family/info'),
        opt('family/kids'), opt('family/contacts?limit=500'), opt('family/routines?limit=500'), opt('family/challenges'),
        opt('family/reading?limit=500'), opt('family/links?limit=200'),
        S.api('family/words').catch(() => ({ list: [], known: {} })),
        opt('family/files?limit=500'), opt('family/activity'), S.api('family/layout').catch(() => null),
        opt('family/blocks?limit=500'), S.api('family/config').catch(() => null)]);
      items = it.items; events = ev.items; notes = nt.items; info = inf.items; profiles = kp.items || []; contacts = ct.items || []; routines = rt.items || []; challenges = ch.items || [];
      readings = rd.items || []; links = lk.items || []; files = fl.items || []; activities = act.items || []; blocks = blk.items || [];
      if (cfg && cfg.pins) pageConfig = cfg;
      wordState = wd && wd.list ? wd : { list: [], known: {} };
      layoutState = lay;
      S.notice('');
      renderAll();
    } catch (e) { S.notice(e.message, true); }
  }

  /* ---------- Wiring ---------- */
  document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => editItem(null, b.dataset.add)));
  const addChallengeBtn = document.getElementById('add-challenge');
  if (addChallengeBtn) addChallengeBtn.addEventListener('click', () => editChallenge(null));
  setupSections(); setupTiles();
  document.getElementById('add-note').addEventListener('click', () => openNote(null));
  const addPostit = document.getElementById('add-postit');
  if (addPostit) addPostit.addEventListener('click', () => openNote(null, { pinned: true, pin_scope: 'shared' }));
  document.getElementById('add-routine').addEventListener('click', () => editor('routines', ROUTINE_FIELDS, 'routine', null, { defaults: { child: kid || 'Both', kind: 'routine', frequency: 'weekly' } }));
  const bridge = {
    state: () => ({ items, readings, links, words: wordState, files, activities, blocks, learnKid, learnTab, schoolTab, schoolQ, kid, meName }),
    layout: () => layoutState,
    setLayout: (l) => { layoutState = l; },
    setLearn: (name, tab) => { if (name) { learnKid = name; localStorage.setItem('fam-learn-kid', name); } if (tab) { learnTab = tab; localStorage.setItem('fam-learn-tab', tab); } S.famUI.renderLearn(); },
    setSchool: (tab) => { schoolTab = tab; localStorage.setItem('fam-school-tab', tab); S.famUI.renderSchool(); },
    setSchoolQ: (q) => { schoolQ = q; },
    reload: load, changed, restore, editItem, addSpelling,
    addContact: () => editor('contacts', CONTACT_FIELDS, 'contact', null, { defaults: { child: kid || 'Both' } }),
    addInfo: () => editor('info', INFO_FIELDS, 'information', null),
    renderSpellings, renderProfiles, renderContacts, renderInfo,
    config: () => pageConfig,
    canEdit: () => !!pageConfig.can_edit,
    saveConfig, setPin, setTabHidden,
    blocks: () => blocks,
    fillHomework: (box) => renderHomework(box),
    fillChallenges: (box) => renderChallenges(box),
    addChallenge: () => editChallenge(null),
    openEdit: (o) => openOcc(o),
    addPostit: (o) => openNote(null, {
      title: (o && o.title) || '',
      body: o && o.date ? [o.date === S.today() ? 'Today' : S.fmtDate(o.date, { weekday: 'short', day: 'numeric', month: 'short' }), o.time].filter(Boolean).join(' ') : '',
      pinned: true,
      pin_scope: 'shared',
    }),
    addOn: (date) => { selDay = date; editItem(null, 'event'); },
    removeOcc,
    openTab: (tab) => { learnTab = tab; localStorage.setItem('fam-learn-tab', tab); if (S.famUI) S.famUI.renderLearn(); },
  };
  if (S.famUI) S.famUI.setup(bridge);
  if (S.famHub) S.famHub.setup(bridge);
  document.getElementById('toggle-past').addEventListener('click', (ev) => {
    showPast = !showPast; ev.currentTarget.setAttribute('aria-pressed', String(showPast));
    ev.currentTarget.textContent = showPast ? 'Hide past' : 'Show past'; renderEvents();
  });
  document.getElementById('cal-prev').addEventListener('click', () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); selDay = null; renderCalendar(); renderBadges(); });
  document.getElementById('cal-next').addEventListener('click', () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); selDay = null; renderCalendar(); renderBadges(); });
  document.getElementById('cal-today').addEventListener('click', () => { const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); selDay = S.today(); renderCalendar(); });
  function paintSwipeHint() {
    const hint = document.getElementById('swipe-hint');
    if (!hint) return;
    const phone = window.matchMedia('(max-width: 700px)').matches;
    let seen = false;
    try { seen = localStorage.getItem('fam-month-swipe') === '1'; } catch { seen = false; }
    hint.hidden = phone && !seen ? null : true;
  }
  function setupMonthSwipe() {
    const box = document.getElementById('cal');
    if (!box) return;
    paintSwipeHint();
    window.matchMedia('(max-width: 700px)').addEventListener('change', paintSwipeHint);
    window.matchMedia('(min-width: 1100px)').addEventListener('change', () => renderCalendar());
    window.matchMedia('(max-width: 480px)').addEventListener('change', () => { renderClubs(); renderTrips(); renderPayments(); renderBadges(); });
    let sx = 0, sy = 0, dx = 0, tracking = false, horiz = false, pid = null, suppress = false;
    const phone = () => window.matchMedia('(max-width: 700px)').matches;
    const grid = () => box.querySelector('.mgrid');
    box.addEventListener('pointerdown', (e) => {
      if (!phone() || view !== 'month' || (e.button && e.button !== 0)) return;
      sx = e.clientX; sy = e.clientY; dx = 0; tracking = true; horiz = false; pid = e.pointerId;
    });
    box.addEventListener('pointermove', (e) => {
      if (!tracking || e.pointerId !== pid) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!horiz) {
        if (Math.abs(mx) < 14 && Math.abs(my) < 14) return;
        if (Math.abs(my) >= Math.abs(mx)) { tracking = false; const g = grid(); if (g) g.style.transform = ''; return; }
        horiz = true;
        const g = grid();
        if (g) g.style.transition = 'none';
      }
      dx = mx;
      const g = grid();
      if (g) g.style.transform = 'translateX(' + Math.max(-box.clientWidth, Math.min(box.clientWidth, dx)) + 'px)';
    });
    const finish = (e) => {
      if (!tracking || (e && e.pointerId != null && e.pointerId !== pid)) return;
      tracking = false;
      const g = grid();
      if (!horiz) { if (g) g.style.transform = ''; return; }
      const go = dx <= -56 ? 1 : dx >= 56 ? -1 : 0;
      suppress = !!go;
      if (!go) {
        if (g) { g.style.transition = 'transform .18s ease'; g.style.transform = ''; }
        return;
      }
      try { localStorage.setItem('fam-month-swipe', '1'); } catch { /* private mode */ }
      paintSwipeHint();
      if (g) { g.style.transition = 'transform .18s ease'; g.style.transform = 'translateX(' + (go > 0 ? '-100%' : '100%') + ')'; }
      setTimeout(() => {
        month = new Date(month.getFullYear(), month.getMonth() + go, 1);
        selDay = null;
        renderCalendar();
        const next = grid();
        if (!next) return;
        next.style.transition = 'none';
        next.style.transform = 'translateX(' + (go > 0 ? '16%' : '-16%') + ')';
        requestAnimationFrame(() => {
          next.style.transition = 'transform .2s ease';
          next.style.transform = '';
        });
      }, 160);
    };
    box.addEventListener('pointerup', finish);
    box.addEventListener('pointercancel', finish);
    box.addEventListener('click', (e) => {
      if (!suppress) return;
      suppress = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }
  document.getElementById('view-month').addEventListener('click', () => { view = 'month'; renderCalendar(); });
  document.getElementById('view-agenda').addEventListener('click', () => { view = 'agenda'; renderCalendar(); });
  document.getElementById('coming').addEventListener('click', () => { if (comingOcc && S.famHub) S.famHub.openDetail(comingOcc); });
  setupMonthSwipe();

  const todayText = new Date().toLocaleDateString('en-GB', { timeZone: Hub.timezone, weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('today-line').textContent = todayText;

  /* ---------- Floating chat with unread badge ---------- */
  function setupChat(me) {
    if (!Hub.chatOn || !S.wall) return;
    const fab = document.getElementById('chat-fab'), panel = document.getElementById('chat-panel'), count = document.getElementById('chat-count');
    if (!fab || !panel) return;
    const key = 'fam-wall-seen:' + (me || '');
    let seen = parseInt(localStorage.getItem(key) || '-1', 10), maxId = 0, unread = 0, chat = null;
    const isOpen = () => !panel.hidden;
    const markSeen = () => { seen = maxId; localStorage.setItem(key, String(seen)); unread = 0; paint(); };
    const paint = () => {
      count.hidden = !unread; count.textContent = unread > 9 ? '9+' : String(unread);
      fab.setAttribute('aria-label', unread ? 'Parent chat (' + unread + ' new)' : 'Parent chat');
    };
    const open = (yes) => {
      panel.hidden = !yes; fab.setAttribute('aria-expanded', String(yes));
      fab.querySelector('span').textContent = yes ? '✕' : '💬';
      if (yes) { markSeen(); if (chat) { chat.scrollToEnd(); chat.focus(); } } else fab.focus();
    };
    fab.addEventListener('click', () => open(!isOpen()));
    document.getElementById('chat-close').addEventListener('click', () => open(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen() && !document.querySelector('dialog[open]')) open(false); });
    chat = S.wall({ mount: 'chat', me, timeZone: Hub.timezone,
      onMessages: (fresh) => {
        for (const m of fresh) maxId = Math.max(maxId, m.id);
        if (seen < 0) { markSeen(); return; }
        if (isOpen()) { markSeen(); return; }
        const mine = (m) => m.mine || (me && String(m.sender_email || '').toLowerCase() === String(me).toLowerCase());
        unread += fresh.filter((m) => m.id > seen && !mine(m)).length;
        paint();
      } });
    if (new URLSearchParams(location.search).get('chat') === 'open') open(true);
  }

  function fillVersion() {
    const slot = document.getElementById('ver');
    if (!slot) return;
    S.api('family/version').then((ver) => {
      const sha = ver && ver.sha;
      if (sha && sha !== 'dev') slot.textContent = sha;
    }).catch(() => {});
  }

  S.whoami('family').then((me) => {
    Hub.meEmail = (me.email || '').toLowerCase();
    const parent = Hub.parentOf(Hub.meEmail);
    meName = parent ? parent.name : '';
    Hub.meName = meName;
    const line = document.getElementById('today-line');
    if (line) line.textContent = new Date().toLocaleDateString('en-GB', { timeZone: Hub.timezone, weekday: 'long', day: 'numeric', month: 'long' });
    fillVersion();
    load();
    setupChat(me.email);
  }).catch((e) => S.notice(e.message, true));

})();
