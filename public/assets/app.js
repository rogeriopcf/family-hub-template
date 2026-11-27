/* Shared client code for the private areas. Vanilla JS, no build step. */
(function () {
  'use strict';
  const S = {};
  S.lang = 'en';
  S.dict = {};
  S.t = (k) => (S.dict[S.lang] && S.dict[S.lang][k]) || (S.dict.en && S.dict.en[k]) || k;

  S.el = function (tag, attrs, ...children) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  };
  const el = S.el;

  // Optional per-page translation of error messages: S.errorText = (message, status) => string
  const fail = (message, status) => Object.assign(new Error(S.errorText ? S.errorText(message, status) : message), { status });

  // User text -> text nodes and safe http(s) links (escaped, rel=noopener). No HTML is parsed.
  S.links = function (text) {
    const out = [];
    const s = text == null ? '' : String(text);
    if (!s) return out;
    const re = /\bhttps?:\/\/[^\s<>"']+/gi;
    let last = 0;
    for (const m of s.matchAll(re)) {
      const full = m[0];
      const url = full.replace(/[.,;:!?)\]]+$/, '');
      const tail = full.slice(url.length);
      if (m.index > last) out.push(document.createTextNode(s.slice(last, m.index)));
      let ok = false;
      try { const u = new URL(url); ok = u.protocol === 'http:' || u.protocol === 'https:'; } catch { /* not a url */ }
      out.push(ok ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => e.stopPropagation() }, url) : document.createTextNode(url));
      if (tail) out.push(document.createTextNode(tail));
      last = m.index + full.length;
    }
    if (last < s.length) out.push(document.createTextNode(s.slice(last)));
    return out;
  };

  // Multipart upload (do not set Content-Type; the browser adds the boundary).
  S.upload = async function (path, formData) {
    let res;
    try { res = await fetch('/api/' + path, { method: 'POST', body: formData, credentials: 'same-origin', headers: { Accept: 'application/json' } }); }
    catch { throw fail('Could not reach the server, or your session has expired - please reload the page.', 0); }
    if (res.redirected && !res.url.includes('/api/')) throw fail('Your session has expired - please reload the page.', 401);
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) throw fail((data && data.error) || `HTTP ${res.status}`, res.status);
    if (data === null) throw fail('Your session has expired - please reload the page.', 401);
    return data;
  };

  S.api = async function (path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (opts.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    let res;
    try { res = await fetch('/api/' + path, init); }
    catch { throw fail('Could not reach the server, or your session has expired - please reload the page.', 0); }
    if (res.redirected && !res.url.includes('/api/')) throw fail('Your session has expired - please reload the page.', 401);
    let data = null;
    try { data = await res.json(); } catch { /* not JSON, e.g. Access login page */ }
    if (!res.ok) {
      throw fail((data && data.error) || `HTTP ${res.status}`, res.status);
    }
    if (data === null) throw fail('Your session has expired - please reload the page.', 401);
    return data;
  };

  S.today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  S.parseDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  S.locale = () => (S.lang === 'pt' ? 'pt-PT' : 'en-GB');
  S.fmtDate = (iso, opts) => iso ? S.parseDate(iso).toLocaleDateString(S.locale(), opts || { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  S.fmtMoney = (eur) => (eur === null || eur === undefined) ? '' : new Intl.NumberFormat(S.locale(), { style: 'currency', currency: 'EUR' }).format(eur);
  S.nights = (a, b) => Math.round((S.parseDate(b) - S.parseDate(a)) / 86400000);

  S.notice = function (msg, isError) {
    const box = document.getElementById('notice');
    if (!box) return alert(msg);
    box.hidden = !msg; box.textContent = msg || ''; box.className = 'notice' + (isError ? ' error' : '');
  };

  /* ---------- Generic dialog form ----------
     fields: [{name, label, type: text|textarea|date|time|number|money|select|checkbox, options:[[value,label]], required, full}] */
  S.openForm = function ({ title, fields, values = {}, onSubmit, onDelete }) {
    let dlg = document.getElementById('editor');
    if (!dlg) { dlg = el('dialog', { id: 'editor', 'aria-labelledby': 'editor-title' }); document.body.append(dlg); }
    dlg.replaceChildren();
    const form = el('form', { method: 'dialog', novalidate: true });
    const grid = el('div', { class: 'form-grid' });
    fields.forEach((f, i) => {
      const id = 'f-' + f.name;
      const wrap = el('div', { class: f.full || f.type === 'textarea' ? 'full' : null });
      const v = values[f.name];
      let input;
      if (f.type === 'custom') { // f.render(value) -> element; f.read() -> value (used by the family challenge editor)
        wrap.className = 'full'; wrap.append(el('label', null, f.label), f.render(v)); grid.append(wrap); return;
      }
      if (f.type === 'checkbox') {
        input = el('input', { type: 'checkbox', id, name: f.name });
        input.checked = !!v;
        wrap.append(el('label', { class: 'check', for: id }, input, f.label));
        grid.append(wrap); return;
      }
      if (f.type === 'textarea') input = el('textarea', { id, name: f.name, rows: 4 });
      else if (f.type === 'select') {
        input = el('select', { id, name: f.name });
        if (!f.required) input.append(el('option', { value: '' }, '—'));
        for (const [ov, ol] of f.options) input.append(el('option', { value: ov }, ol));
      } else input = el('input', {
        id, name: f.name,
        type: f.type === 'money' ? 'number' : f.type,
        step: f.type === 'money' ? '0.01' : (f.type === 'number' ? '1' : null),
        min: f.min, inputmode: f.type === 'money' ? 'decimal' : null, autocomplete: 'off',
      });
      if (f.required) input.required = true;
      if (v !== undefined && v !== null) input.value = v;
      else if (f.default !== undefined) input.value = f.default;
      wrap.append(el('label', { for: id }, f.label + (f.required ? ' *' : '')), input);
      grid.append(wrap);
      if (i === 0) setTimeout(() => input.focus(), 0);
    });
    const errBox = el('p', { class: 'form-error', role: 'alert' });
    const actions = el('div', { class: 'form-actions' });
    if (onDelete) actions.append(el('button', { type: 'button', class: 'btn danger', onclick: async () => {
      if (!confirm(S.t('confirmDelete'))) return;
      try { await onDelete(); dlg.close(); } catch (e) { errBox.textContent = e.message; }
    } }, S.t('delete')));
    actions.append(el('div', { class: 'right' },
      el('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, S.t('cancel')),
      el('button', { type: 'submit', class: 'btn primary' }, S.t('save'))));
    form.append(el('h2', { id: 'editor-title' }, title), grid, errBox, actions);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const out = {};
      for (const f of fields) {
        if (f.type === 'custom') { out[f.name] = f.read(); continue; }
        const inp = form.elements[f.name];
        if (f.type === 'checkbox') out[f.name] = inp.checked;
        else if (f.type === 'number') out[f.name] = inp.value === '' ? null : Number(inp.value);
        else out[f.name] = inp.value.trim() === '' ? null : inp.value.trim();
        if (f.required && (out[f.name] === null || out[f.name] === '')) { errBox.textContent = `${f.label}: ${S.t('required')}`; inp.focus(); return; }
      }
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try { await onSubmit(out); dlg.close(); } catch (e) { errBox.textContent = e.message; } finally { btn.disabled = false; }
    });
    dlg.append(form);
    dlg.showModal();
  };

  /** Simple table renderer. cols: [{label, render(row) -> node|string, num}] */
  S.table = function (rows, cols, { onRowClick, rowClass, empty } = {}) {
    if (!rows.length) return el('p', { class: 'empty' }, empty || S.t('empty'));
    const thead = el('thead', null, el('tr', null, cols.map((c) => el('th', { class: c.num ? 'num' : null, scope: 'col' }, c.label)), el('th', null, el('span', { class: 'visually-hidden' }, S.t('actions')))));
    const tbody = el('tbody');
    for (const r of rows) {
      const tr = el('tr', { class: rowClass ? rowClass(r) : null });
      for (const c of cols) { const v = c.render(r); tr.append(el('td', { 'data-label': c.label, class: c.num ? 'num' : null }, v === null || v === undefined ? '' : v)); }
      tr.append(el('td', { 'data-label': '' }, el('button', { class: 'btn small', type: 'button', onclick: () => onRowClick(r) }, S.t('edit'))));
      tbody.append(tr);
    }
    return el('div', { class: 'table-wrap' }, el('table', { class: 'data' }, thead, tbody));
  };

  S.whoami = async function (section) {
    const me = await S.api(section + '/me');
    const who = document.getElementById('whoami');
    if (who) who.textContent = me.email || me.id;
    if (!me.sections.includes(section)) throw Object.assign(new Error(S.t('noAccess')), { status: 403 });
    return me;
  };

  window.Site = S;
})();
