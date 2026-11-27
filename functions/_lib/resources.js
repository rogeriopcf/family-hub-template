// Declarative description of every table exposed through the API.
// Field types: text, longtext, date, time, int, bool, money (exposed as *_eur, stored as *_cents), enum.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const URL_RE = /^https?:\/\/[^\s]+$/i;
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const CHILD = { type: 'text', max: 100 };
const SOURCE = { type: 'text', max: 200 };

export const RESOURCES = {
  family: {
    events: {
      table: 'family_events',
      order: 'start_date ASC, time ASC, id ASC',
      dateField: 'start_date',
      endField: 'end_date',
      fields: {
        title: { type: 'text', required: true, max: 200 },
        start_date: { type: 'date', required: true },
        end_date: { type: 'date' },
        time: { type: 'time' },
        category: { type: 'enum', values: ['school', 'holiday', 'term', 'activity', 'medical', 'birthday', 'other'], default: 'school' },
        child: { type: 'text', max: 100 },
        location: { type: 'text', max: 200 },
        notes: { type: 'longtext' },
      },
      validate: (r) => (r.end_date && r.end_date < r.start_date ? 'end_date must be on or after start_date' : null),
    },
    items: {
      // Kids' items: clubs (weekly), trips, homework, payments, events. Money is GBP (amount_gbp).
      table: 'family_items',
      order: 'COALESCE(date, due_date) ASC, time IS NULL, time ASC, id ASC',
      // from/to filters work on the item's span: weekly clubs run until until_date (or forever).
      dateExpr: 'COALESCE(date, due_date)',
      endExpr: "CASE WHEN recurrence = 'weekly' THEN COALESCE(until_date, '9999-12-31') ELSE COALESCE(end_date, date, due_date) END",
      filters: ['type', 'status', 'child'],
      fields: {
        type: { type: 'enum', values: ['club', 'trip', 'homework', 'payment', 'event', 'other'], default: 'event' },
        title: { type: 'text', required: true, max: 200 },
        child: { type: 'text', max: 100 },
        date: { type: 'date' },
        end_date: { type: 'date' },
        time: { type: 'time' },
        end_time: { type: 'time' },
        recurrence: { type: 'enum', values: ['none', 'weekly'], default: 'none' },
        until_date: { type: 'date' },
        due_date: { type: 'date' },
        amount: { type: 'money', column: 'amount_cents', suffix: 'gbp' },
        status: { type: 'enum', values: ['todo', 'done', 'cancelled'], default: 'todo', aliases: { paid: 'done', unpaid: 'todo', open: 'todo' } },
        location: { type: 'text', max: 200 },
        notes: { type: 'longtext' },
        // added in 0004 (all optional)
        url: { type: 'url' },
        source: SOURCE,
        words: { type: 'list', maxItems: 60, maxLen: 60 },   // spelling words
        set_date: { type: 'date' },
        subject: { type: 'text', max: 60 },
        weekdays: { type: 'weekdays' },                     // weekly on several days, e.g. ["tue","thu"]
        any_day: { type: 'bool', default: 0 },              // weekly, any day of the week
      },
      validate: (r) => {
        if (!r.date && !r.due_date) return 'date or due_date is required';
        if ((r.any_day === 1 || r.any_day === true || (r.weekdays && r.weekdays.length)) && r.recurrence !== 'weekly') return 'weekdays / any_day need recurrence "weekly"';
        if (r.end_date && (!r.date || r.end_date < r.date)) return 'end_date must be on or after date';
        if (r.recurrence === 'weekly' && !r.date) return 'weekly items need a date (the first session)';
        if (r.until_date && (!r.date || r.until_date < r.date)) return 'until_date must be on or after date';
        if (r.end_time && r.time && r.end_time < r.time) return 'end_time must be after time';
        return null;
      },
    },
    kids: {
      // One profile per child; also addressable by name: /family/kids/{name}
      table: 'family_kids',
      order: 'child COLLATE NOCASE, id ASC',
      filters: ['child', 'year'],
      fields: {
        child: { type: 'text', required: true, max: 50 },
        year: { type: 'text', max: 50 },
        class_name: { type: 'text', max: 100 },
        teacher: { type: 'text', max: 200 },
        staff: { type: 'list', maxItems: 30, maxLen: 200 },
        school: { type: 'text', max: 200 },
        class_url: { type: 'url' },
        notes: { type: 'longtext' },
        source: SOURCE,
      },
    },
    contacts: {
      table: 'family_contacts',
      order: 'sort ASC, name ASC, id ASC',
      filters: ['child'],
      fields: {
        name: { type: 'text', required: true, max: 200 },
        role: { type: 'text', max: 300 },
        email: { type: 'email' },
        phone: { type: 'text', max: 60 },
        child: CHILD,
        class_url: { type: 'url' },
        notes: { type: 'longtext' },
        source: SOURCE,
        sort: { type: 'int', min: -1000, max: 1000, default: 0 },
      },
    },
    routines: {
      // kind 'routine' = something that happens every week (weekdays or any day); 'rule' = standing rule (uniform, collection).
      table: 'family_routines',
      order: "kind ASC, sort ASC, id ASC",
      filters: ['kind', 'frequency', 'child'],
      fields: {
        title: { type: 'text', required: true, max: 200 },
        kind: { type: 'enum', values: ['routine', 'rule'], default: 'routine' },
        child: CHILD,
        weekdays: { type: 'weekdays' },
        frequency: { type: 'enum', values: ['weekly', 'any_day', 'daily', 'none'], default: 'weekly', aliases: { 'any day': 'any_day', anyday: 'any_day', week: 'any_day' } },
        time: { type: 'time' },
        details: { type: 'longtext' },
        url: { type: 'url' },
        links: { type: 'list', maxItems: 10, maxLen: 1000, url: true },
        source: SOURCE,
        active: { type: 'bool', default: 1 },
        sort: { type: 'int', min: -1000, max: 1000, default: 0 },
      },
    },
    notes: {
      table: 'family_notes',
      order: 'pinned DESC, updated_at DESC, id DESC',
      fields: {
        title: { type: 'text', required: true, max: 200 },
        body: { type: 'longtext' },
        pinned: { type: 'bool', default: 0 },
        pin_scope: { type: 'enum', values: ['shared', 'private'] },
      },
    },
    info: {
      table: 'family_info',
      order: 'category ASC, label ASC',
      fields: {
        category: { type: 'enum', values: ['contact', 'term_dates', 'school', 'medical', 'other'], default: 'contact' },
        label: { type: 'text', required: true, max: 200 },
        value: { type: 'text', max: 1000 },
        notes: { type: 'longtext' },
      },
    },
    // Daily reading record (0008). More than one entry per child per day is allowed.
    reading: {
      table: 'family_reading',
      order: 'date DESC, id DESC',
      dateField: 'date',
      filters: ['child'],
      fields: {
        child: { type: 'text', required: true, max: 20 },
        date: { type: 'date', required: true },
        book: { type: 'text', required: true, max: 200 },
        pages: { type: 'text', max: 40 },
        page_count: { type: 'int', min: 0, max: 2000 },
        comment: { type: 'longtext' },
        reader: { type: 'text', max: 40 },
        author: { type: 'text', max: 200 },
        read_time: { type: 'time' },
      },
    },
    // Links tab inside School info (0008).
    links: {
      table: 'family_links',
      order: 'sort ASC, title COLLATE NOCASE ASC, id ASC',
      fields: {
        title: { type: 'text', required: true, max: 80 },
        url: { type: 'url', required: true },
        sort: { type: 'int', min: -1000, max: 1000, default: 0 },
      },
    },
    // Notes inside a custom section. section_id matches family_config.extras.
    blocks: {
      table: 'family_blocks',
      order: 'sort ASC, id ASC',
      filters: ['section_id'],
      fields: {
        section_id: { type: 'text', required: true, max: 40 },
        title: { type: 'text', required: true, max: 200 },
        body: { type: 'longtext' },
        sort: { type: 'int', min: -1000, max: 1000, default: 0 },
      },
      validate: (r) => (/^x[a-z0-9]{4,16}$/.test(String(r.section_id || '')) ? null : 'section_id is not a custom section'),
    },
  },
};

function isRealDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

/** Validate/normalise input. partial=true for PATCH. Returns {values, error}. values keyed by DB column. */
export function normalise(res, input, partial) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Body must be a JSON object' };
  const values = {};
  for (const [name, f] of Object.entries(res.fields)) {
    const key = f.type === 'money' ? `${name}_${f.suffix || 'eur'}` : name;
    const col = f.column || name;
    let has = Object.prototype.hasOwnProperty.call(input, key);
    // also accept the raw cents column for money
    if (f.type === 'money' && !has && Object.prototype.hasOwnProperty.call(input, col)) {
      const c = Number(input[col]);
      if (!Number.isInteger(c)) return { error: `${col} must be an integer` };
      values[col] = c; continue;
    }
    let v = has ? input[key] : undefined;
    if (v === '' ) v = null;
    if (!has || v === null || v === undefined) {
      if (partial && !has) continue;
      if (f.required) return { error: `${key} is required` };
      values[col] = f.default !== undefined ? f.default : null;
      continue;
    }
    switch (f.type) {
      case 'text': case 'longtext': {
        v = String(v).trim();
        const max = f.max || 10000;
        if (v.length > max) return { error: `${key} is too long (max ${max})` };
        if (f.required && !v) return { error: `${key} is required` };
        break;
      }
      case 'date': if (!isRealDate(String(v))) return { error: `${key} must be a date YYYY-MM-DD` }; v = String(v); break;
      case 'time': if (!TIME_RE.test(String(v))) return { error: `${key} must be HH:MM` }; v = String(v); break;
      case 'int': {
        const n = Number(v);
        if (!Number.isInteger(n)) return { error: `${key} must be an integer` };
        if (f.min !== undefined && n < f.min) return { error: `${key} must be >= ${f.min}` };
        if (f.max !== undefined && n > f.max) return { error: `${key} must be <= ${f.max}` };
        v = n; break;
      }
      case 'url': v = String(v).trim(); if (v.length > 1000 || !URL_RE.test(v)) return { error: `${key} must be an http(s) URL` }; break;
      case 'email': v = String(v).trim(); if (v.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: `${key} must be an email address` }; break;
      case 'list': {
        let arr = Array.isArray(v) ? v : String(v).split(/\s*[,\n;]\s*/);
        arr = arr.map((x) => String(x).trim()).filter(Boolean);
        if (arr.length > (f.maxItems || 50)) return { error: `${key} has too many entries (max ${f.maxItems || 50})` };
        if (arr.some((x) => x.length > (f.maxLen || 200))) return { error: `${key} entries are too long (max ${f.maxLen || 200})` };
        if (f.url && arr.some((x) => !URL_RE.test(x))) return { error: `${key} entries must be http(s) URLs` };
        v = arr.length ? JSON.stringify(arr) : null; break;
      }
      case 'weekdays': {
        const arr = (Array.isArray(v) ? v : String(v).split(/[\s,;]+/)).map((x) => String(x).trim().toLowerCase().slice(0, 3)).filter(Boolean);
        const bad = arr.find((x) => !WEEKDAYS.includes(x));
        if (bad) return { error: `${key} must be a list of weekdays (mon..sun)` };
        v = arr.length ? WEEKDAYS.filter((d) => arr.includes(d)).join(',') : null; break;
      }
      case 'bool': v = v === true || v === 1 || v === '1' || v === 'true' || v === 'on' ? 1 : 0; break;
      case 'money': {
        const n = Number(String(v).replace(',', '.'));
        if (!Number.isFinite(n) || Math.abs(n) > 1e7) return { error: `${key} must be a number` };
        v = Math.round(n * 100); break;
      }
      case 'enum': v = String(v).toLowerCase(); if (f.aliases && f.aliases[v]) v = f.aliases[v]; if (!f.values.includes(v)) return { error: `${key} must be one of: ${f.values.join(', ')}` }; break;
    }
    values[col] = v;
  }
  return { values };
}

/** DB row -> API object */
export function present(res, row) {
  const out = { ...row };
  for (const [name, f] of Object.entries(res.fields)) {
    if (f.type === 'money') {
      const c = row[f.column];
      out[`${name}_${f.suffix || 'eur'}`] = c === null || c === undefined ? null : c / 100;
    }
    if (f.type === 'bool') out[name] = !!row[name];
    if (f.type === 'list') { let a = []; try { a = row[name] ? JSON.parse(row[name]) : []; } catch { a = [String(row[name])]; } out[name] = Array.isArray(a) ? a : []; }
    if (f.type === 'weekdays') out[name] = row[name] ? String(row[name]).split(',').filter(Boolean) : [];
  }
  return out;
}
