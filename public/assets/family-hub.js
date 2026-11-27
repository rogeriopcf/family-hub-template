/* Family hub: easel header, Every week sheet, calendar read/hold, shared pins, owner edit mode.
   Loaded after family-ui.js and before family.js. No inline styles. */
(function () {
  'use strict';
  const S = window.Site, el = S.el;
  let bridge = null;
  let editing = false;
  let holdEl = null;
  let detailEl = null;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function reduceMotion() { return reduce.matches; }

  function wiggle(name) {
    if (reduceMotion()) return;
    const img = document.querySelector('.animal-img[data-animal="' + name + '"]');
    if (!img) return;
    img.classList.remove('play');
    void img.offsetWidth;
    img.classList.add('play');
  }

  function setupEasel() {
    let touch = false;
    document.querySelectorAll('.easel-hit').forEach((hit) => {
      const name = hit.dataset.animal;
      hit.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
      hit.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') wiggle(name); });
      hit.addEventListener('click', () => { if (touch) wiggle(name); });
    });
  }

  function setupSheet() {
    const open = document.getElementById('every-week');
    const sheet = document.getElementById('week-sheet');
    const close = document.getElementById('week-close');
    if (!open || !sheet || !close) return;
    open.addEventListener('click', () => { if (!sheet.open) sheet.showModal(); });
    close.addEventListener('click', () => sheet.close());
  }

  function bindHold(node, fire) {
    if (!node || node.dataset.hold) return;
    node.dataset.hold = '1';
    let timer = null, sx = 0, sy = 0, armed = false;
    const clear = () => { clearTimeout(timer); timer = null; };
    node.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY; armed = false;
      clear();
      timer = setTimeout(() => { armed = true; timer = null; try { navigator.vibrate && navigator.vibrate(12); } catch { /* optional */ } fire(); }, 480);
    });
    node.addEventListener('pointermove', (e) => {
      if (timer && (Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12)) clear();
    });
    node.addEventListener('pointerup', clear);
    node.addEventListener('pointercancel', clear);
    node.addEventListener('click', (e) => {
      if (!armed) return;
      armed = false; e.preventDefault(); e.stopPropagation();
    }, true);
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); fire(); });
  }

  function whenLine(o) {
    const date = o.date ? S.fmtDate(o.date, { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    const time = o.time ? (o.endTime ? `${o.time}–${o.endTime}` : o.time) : '';
    const end = o.end && o.end !== o.date ? 'until ' + S.fmtDate(o.end, { day: 'numeric', month: 'short' }) : '';
    return [date, time || (o.row && o.row.due_date && !o.time ? 'All day' : ''), end].filter(Boolean).join(' · ');
  }

  function authorOf(by) { return Hub.authorOf(by); }
  function ago(iso) {
    if (!iso) return '';
    const t = Date.parse(String(iso).endsWith('Z') ? iso : iso + 'Z');
    if (!t) return '';
    const mins = Math.round((Date.now() - t) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + ' minute' + (mins === 1 ? '' : 's') + ' ago';
    const hours = Math.round(mins / 60);
    if (hours < 24) return hours + ' hour' + (hours === 1 ? '' : 's') + ' ago';
    const days = Math.round(hours / 24);
    if (days === 1) return 'yesterday';
    return days + ' days ago';
  }
  function authorNotes(row) {
    if (row && String(row.created_by || '').toLowerCase() === 'seed') return [el('p', { class: 'detail-by' }, 'Added earlier')];
    const added = authorOf(row && row.created_by);
    if (!added) return [];
    const when = ago(row.created_at);
    const notes = [el('p', { class: 'detail-by' }, 'Added by ' + added.name + (when ? ' · ' + when : ''))];
    const edited = authorOf(row && row.updated_by);
    const changed = edited && row.updated_at && row.created_at && String(row.updated_at).slice(0, 16) !== String(row.created_at).slice(0, 16);
    if (changed) notes.push(el('p', { class: 'detail-by' }, 'Edited by ' + edited.name + (ago(row.updated_at) ? ' · ' + ago(row.updated_at) : '')));
    return notes;
  }

  function openDetail(o, opts) {
    const list = opts && opts.list && opts.list.length ? opts.list : (o ? [o] : []);
    if (!list.length) return;
    let index = list.indexOf(o);
    if (opts && Number.isInteger(opts.index)) index = opts.index;
    if (index < 0) index = 0;
    if (!detailEl) {
      detailEl = el('dialog', { class: 'detail', id: 'entry-detail', 'aria-labelledby': 'entry-detail-h' });
      document.body.append(detailEl);
    }
    const pager = el('div', { class: 'day-pager' });
    const prev = el('button', { type: 'button', class: 'btn', 'aria-label': 'Previous entry' }, '‹');
    const count = el('span', { class: 'day-count', 'aria-live': 'polite' });
    const next = el('button', { type: 'button', class: 'btn', 'aria-label': 'Next entry' }, '›');
    pager.append(prev, count, next);
    const slide = el('div', { class: 'day-slide' });
    const actions = el('div', { class: 'detail-actions' });
    detailEl.replaceChildren(pager, slide, actions);
    const paint = () => {
      const cur = list[index];
      const row = cur.row || {};
      const notes = row.notes || row.details || '';
      const many = list.length > 1;
      pager.hidden = many ? null : true;
      count.textContent = (index + 1) + ' of ' + list.length;
      prev.disabled = index === 0;
      next.disabled = index === list.length - 1;
      slide.style.transform = '';
      slide.replaceChildren(
        el('h2', { id: 'entry-detail-h' }, `${cur.emoji || ''} ${cur.title || 'Entry'}`.trim()),
        el('p', { class: 'detail-when' }, whenLine(cur) + (cur.child ? ' · ' + cur.child : '')),
        ...authorNotes(row),
        el('dl', null,
          el('dt', null, 'Who'), el('dd', null, cur.child || '—'),
          el('dt', null, 'Where'), el('dd', null, row.location || '—'),
          el('dt', null, 'Notes'), el('dd', null, notes ? S.links(notes) : '—')));
      actions.replaceChildren(
        el('button', { type: 'button', class: 'btn', onclick: () => detailEl.close() }, 'Close'),
        el('button', { type: 'button', class: 'btn', onclick: () => { detailEl.close(); if (bridge && bridge.addPostit) bridge.addPostit(cur); } }, 'Pin as note'),
        el('button', { type: 'button', class: 'btn primary', onclick: () => { detailEl.close(); if (bridge) bridge.openEdit(cur); } }, 'Edit'),
        el('button', { type: 'button', class: 'btn danger', disabled: cur.row ? null : true, onclick: async () => {
          if (!cur.row || !bridge) return;
          if (!confirm('Delete this entry?')) return;
          detailEl.close();
          try { await bridge.removeOcc(cur); } catch (e) { S.notice(e.message, true); }
        } }, el('span', { class: 'del-word' }, 'Delete'), el('span', { class: 'del-icon', 'aria-hidden': 'true' }, '🗑️')));
    };
    const step = (dir) => {
      const at = index + dir;
      if (at < 0 || at >= list.length) { slide.style.transform = ''; return; }
      index = at;
      paint();
    };
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    let sx = 0, sy = 0, dx = 0, tracking = false, horiz = false, pid = null;
    slide.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY; dx = 0; tracking = true; horiz = false; pid = e.pointerId;
    });
    slide.addEventListener('pointermove', (e) => {
      if (!tracking || e.pointerId !== pid || list.length < 2) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!horiz) {
        if (Math.abs(mx) < 12 && Math.abs(my) < 12) return;
        if (Math.abs(my) >= Math.abs(mx)) { tracking = false; slide.style.transform = ''; return; }
        horiz = true;
      }
      dx = mx;
      slide.style.transform = 'translateX(' + dx + 'px)';
    });
    const finish = (e) => {
      if (!tracking || (e && e.pointerId != null && e.pointerId !== pid)) return;
      tracking = false;
      if (!horiz) { slide.style.transform = ''; return; }
      if (dx <= -48) step(1);
      else if (dx >= 48) step(-1);
      else slide.style.transform = '';
    };
    slide.addEventListener('pointerup', finish);
    slide.addEventListener('pointercancel', finish);
    detailEl.onkeydown = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    };
    paint();
    if (!detailEl.open) detailEl.showModal();
  }

  function closeHold() { if (holdEl) holdEl.hidden = true; }

  function openHold(info) {
    const date = info && info.date;
    const occ = info && info.occ;
    if (!holdEl) {
      holdEl = el('div', { class: 'hold-menu', role: 'menu', hidden: true });
      document.body.append(holdEl);
      document.addEventListener('click', (e) => { if (holdEl && !holdEl.hidden && !holdEl.contains(e.target)) closeHold(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeHold(); });
    }
    const item = (label, icon, fn, disabled, danger) => el('button', {
      type: 'button', role: 'menuitem', class: danger ? 'danger' : null, disabled: disabled ? true : null,
      onclick: () => { closeHold(); if (fn) fn(); },
    }, el('span', { 'aria-hidden': 'true' }, icon), label);
    holdEl.replaceChildren(
      item('Edit', '✏️', () => bridge && bridge.openEdit(occ), !occ),
      item('Add entry', '＋', () => bridge && date && bridge.addOn(date), !date),
      item('Delete', '🗑️', async () => {
        if (!occ || !bridge) return;
        if (!confirm('Delete this entry?')) return;
        try { await bridge.removeOcc(occ); } catch (e) { S.notice(e.message, true); }
      }, !occ, true));
    holdEl.hidden = false;
    const rect = holdEl.getBoundingClientRect();
    const x = Math.max(8, Math.min((info && info.x) || 24, window.innerWidth - rect.width - 8));
    const y = Math.max(8, Math.min((info && info.y) || 80, window.innerHeight - rect.height - 8));
    holdEl.style.left = x + 'px';
    holdEl.style.top = y + 'px';
  }

  function cfg() { return (bridge && bridge.config()) || { pins: [], hidden_tabs: [], removed: [], extras: [], titles: {}, can_edit: false }; }

  function blurb(card) {
    const line = card && card.querySelector('.rows .ttl, .wk-t, .fam-empty');
    return line ? line.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : '';
  }

  function tabBlurb(tab) {
    if (tab === 'homework') {
      const count = document.getElementById('hw-count');
      const next = document.querySelector('#homework .ttl');
      return [(count && count.textContent !== '0' ? count.textContent + ' to do' : 'Nothing waiting'), next ? next.textContent.trim() : ''].filter(Boolean).join(' · ');
    }
    if (tab === 'challenges') {
      const h = document.querySelector('#challenges h3');
      return h ? h.textContent.replace(/\s+/g, ' ').trim() : 'Challenges';
    }
    const labels = { read: 'Reading record', spell: 'Spellings', times: 'Times tables', sounds: 'Speed sounds', words: 'Word list' };
    return labels[tab] || tab;
  }

  function pinTile(token) {
    const kind = token.startsWith('tab:') ? token.slice(4) : token.slice(4);
    let title = kind;
    let text = '';
    if (token.startsWith('sec:')) {
      const card = document.querySelector('.card[data-sec="' + kind + '"]');
      const h2 = card && card.querySelector('h2');
      title = h2 ? h2.textContent.trim() : kind;
      text = blurb(card);
    } else {
      const labels = { read: 'Reading', spell: 'Spellings', homework: 'Homework', challenges: 'Challenges', times: 'Times tables', sounds: 'Speed sounds', words: 'Word list' };
      title = labels[kind] || kind;
      text = tabBlurb(kind);
    }
    return el('button', { type: 'button', class: 'pin-tile t-' + kind, onclick: () => focusToken(token) },
      el('span', { class: 'pin-mark', 'aria-hidden': 'true' }, '📌'),
      el('strong', null, title),
      text ? el('span', { class: 'pin-text' }, text) : null);
  }

  function focusToken(token) {
    const behavior = reduceMotion() ? 'auto' : 'smooth';
    if (token.startsWith('tab:') && bridge && bridge.openTab) bridge.openTab(token.slice(4));
    const id = token.startsWith('tab:') ? 'learn' : token.slice(4);
    const card = document.querySelector('.card[data-sec="' + id + '"]');
    if (!card) return;
    card.hidden = false;
    card.classList.add('is-open');
    const toggle = card.querySelector('.sec-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    const body = card.querySelector(':scope > .sec-body');
    if (body) body.inert = false;
    card.scrollIntoView({ behavior, block: 'start' });
  }

  function closeCard(card) {
    card.classList.remove('is-open');
    const toggle = card.querySelector('.sec-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    const body = card.querySelector(':scope > .sec-body');
    if (body) { body.inert = true; body.setAttribute('aria-hidden', 'true'); }
  }
  function placePins() {
    const strip = document.getElementById('pin-strip');
    const dash = document.getElementById('dash');
    if (!strip || !dash) return;
    const pins = (cfg().pins || []).slice(0, 2);
    const secIds = pins.filter((p) => p.startsWith('sec:')).map((p) => p.slice(4));
    const secSet = new Set(secIds);
    strip.querySelectorAll(':scope > .card[data-sec]').forEach((card) => {
      if (secSet.has(card.dataset.sec)) return;
      card.classList.remove('is-pinned');
      dash.append(card);
    });
    if (window.Site.famUI && window.Site.famUI.applyLayout) window.Site.famUI.applyLayout();
    strip.querySelectorAll(':scope > .pin-tile').forEach((node) => node.remove());
    for (const id of secIds) {
      const card = document.querySelector('.card[data-sec="' + id + '"]');
      if (!card || (card.hidden && !editing)) continue;
      const fresh = !card.classList.contains('is-pinned');
      card.classList.add('is-pinned');
      if (fresh) closeCard(card);
      const line = card.querySelector('.pin-line');
      if (line) line.textContent = card.dataset.pinLine || '';
      strip.append(card);
    }
    for (const token of pins) if (token.startsWith('tab:')) strip.append(pinTile(token));
    strip.hidden = strip.childElementCount ? null : true;
    seatPinStrip();
  }

  const widePins = window.matchMedia('(min-width: 1100px)');
  function seatPinStrip() {
    const strip = document.getElementById('pin-strip');
    const dash = document.getElementById('dash');
    const bar = document.querySelector('.fam-bar');
    if (!strip || !dash || !bar) return;
    if (widePins.matches) {
      const cal = dash.querySelector(':scope > .cal-card');
      if (cal) cal.after(strip);
      else dash.prepend(strip);
    } else if (strip.previousElementSibling !== bar) {
      bar.after(strip);
    }
    seatPostits();
  }
  function seatPostits() {
    const box = document.getElementById('postits');
    const dash = document.getElementById('dash');
    const easel = document.querySelector('.easel');
    if (!box || !dash || !easel) return;
    if (widePins.matches) {
      const cal = dash.querySelector(':scope > .cal-card');
      if (cal) cal.after(box);
      else dash.prepend(box);
    } else if (box.previousElementSibling !== easel) {
      easel.after(box);
    }
  }

  function syncPins() {
    const pins = cfg().pins || [];
    const full = pins.length >= 2;
    document.querySelectorAll('input[data-pin]').forEach((box) => {
      const on = pins.includes(box.dataset.pin);
      box.checked = on;
      box.disabled = full && !on;
    });
  }

  let pinTimer = null;
  function pinNote() {
    let note = document.getElementById('pin-toast');
    if (!note) {
      note = el('div', { id: 'pin-toast', class: 'pin-toast', role: 'status', hidden: true });
      document.body.append(note);
    }
    note.textContent = 'You can pin two things. Unpin one to pin something else.';
    note.hidden = false;
    clearTimeout(pinTimer);
    pinTimer = setTimeout(() => { note.hidden = true; }, 3200);
  }

  function syncRemoved() {
    const removed = new Set(cfg().removed || []);
    document.querySelectorAll('.card[data-sec]').forEach((card) => {
      const gone = removed.has(card.dataset.sec);
      card.classList.toggle('is-removed', gone);
      card.hidden = gone && !editing ? true : null;
      const back = card.querySelector('[data-back]');
      const del = card.querySelector('[data-del]');
      if (back) back.hidden = gone ? null : true;
      if (del) del.hidden = gone ? true : null;
    });
  }

  function apply() {
    const button = document.getElementById('edit-page');
    if (button && !editing) button.hidden = bridge && bridge.canEdit() ? null : true;
    placePins();
    syncPins();
    syncRemoved();
  }

  function newId() { return 'x' + Math.random().toString(36).slice(2, 8); }

  async function copySection(id) {
    if (!bridge) return;
    const card = document.querySelector('.card[data-sec="' + id + '"]');
    const name = (card && card.querySelector('h2') && card.querySelector('h2').textContent.trim()) || 'Section';
    const extras = [...(cfg().extras || []), { id: newId(), title: 'Copy of ' + name, kind: 'notes' }];
    try { await bridge.saveConfig({ extras }); bridge.reload(); }
    catch (e) { S.notice(e.message, true); }
  }

  async function deleteSection(id) {
    if (!bridge || id === 'cal') return;
    const extra = (cfg().extras || []).some((e) => e.id === id);
    if (extra) {
      if (!confirm('Delete this section and its notes?')) return;
      const extras = cfg().extras.filter((e) => e.id !== id);
      const pins = (cfg().pins || []).filter((p) => p !== 'sec:' + id);
      const titles = { ...(cfg().titles || {}) };
      delete titles[id];
      try {
        await bridge.saveConfig({ extras, pins, titles });
        const blocks = (bridge.blocks ? bridge.blocks() : []).filter((b) => b.section_id === id);
        for (const block of blocks) {
          try { await S.api('family/blocks/' + block.id, { method: 'DELETE' }); } catch { /* the section is already gone */ }
        }
        bridge.reload();
      } catch (e) { S.notice(e.message, true); }
      return;
    }
    if (!confirm('Remove this section from the page? What is in it stays saved.')) return;
    const removed = [...new Set([...(cfg().removed || []), id])];
    const pins = (cfg().pins || []).filter((p) => p !== 'sec:' + id);
    try { await bridge.saveConfig({ removed, pins }); bridge.reload(); }
    catch (e) { S.notice(e.message, true); }
  }

  async function putBack(id) {
    if (!bridge) return;
    const removed = (cfg().removed || []).filter((x) => x !== id);
    try { await bridge.saveConfig({ removed }); bridge.reload(); }
    catch (e) { S.notice(e.message, true); }
  }

  function pinIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'pin-glyph');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z');
    svg.append(path);
    return svg;
  }

  function decorate(card) {
    const head = card.querySelector(':scope > .card-h');
    if (!head) return;
    const id = card.dataset.sec;
    if (!head.querySelector('.pin-line')) head.append(el('span', { class: 'pin-line' }));
    if (id !== 'cal' && !head.querySelector('.pin-toggle')) {
      const box = el('input', { type: 'checkbox', 'data-pin': 'sec:' + id, 'aria-label': 'Pin ' + id });
      box.addEventListener('change', () => { if (bridge) bridge.setPin('sec:' + id, box.checked); });
      const lab = el('label', { class: 'pin-toggle', title: 'Pin' }, box, pinIcon());
      const limited = (e) => { if (!box.disabled) return; e.preventDefault(); e.stopPropagation(); pinNote(); };
      lab.addEventListener('pointerdown', limited);
      lab.addEventListener('click', limited);
      head.append(lab);
    }
    if (id !== 'cal' && !head.querySelector('.edit-tools')) {
      head.append(el('span', { class: 'edit-tools' },
        el('button', { type: 'button', class: 'mini', 'data-copy': id, onclick: (e) => { e.stopPropagation(); copySection(id); } }, 'Copy'),
        el('button', { type: 'button', class: 'mini danger', 'data-del': id, onclick: (e) => { e.stopPropagation(); deleteSection(id); } }, 'Delete'),
        el('button', { type: 'button', class: 'mini', 'data-back': id, hidden: true, onclick: (e) => { e.stopPropagation(); putBack(id); } }, 'Put back')));
    }
  }

  function ensureRename(node, key, label) {
    if (!node || node.parentElement.querySelector('.rename[data-key="' + key + '"]')) return;
    const input = el('input', { class: 'rename', 'data-key': key, value: node.textContent.trim(), 'aria-label': label, maxlength: '80' });
    node.after(input);
  }

  function enterEdit() {
    editing = true;
    document.body.classList.add('editing');
    const button = document.getElementById('edit-page');
    if (button) { button.hidden = null; button.textContent = 'Done'; }
    const add = document.getElementById('add-section');
    if (add) add.hidden = null;
    ensureRename(document.querySelector('.easel-copy h1'), 'page', 'Page name');
    document.querySelectorAll('.card[data-sec]').forEach((card) => {
      const h2 = card.querySelector('h2');
      ensureRename(h2, card.dataset.sec, 'Section title');
    });
    syncRemoved();
  }

  async function doneEdit() {
    if (!bridge) return;
    const titleInput = document.querySelector('.rename[data-key="page"]');
    const titles = {};
    document.querySelectorAll('.card[data-sec]').forEach((card) => {
      const input = card.querySelector('.rename');
      const h2 = card.querySelector('h2');
      if (!input || !h2) return;
      const value = input.value.trim();
      const base = h2.dataset.base || '';
      if (value && value !== base) titles[card.dataset.sec] = value;
    });
    const title = titleInput ? titleInput.value.trim() : '';
    try { await bridge.saveConfig({ title: title || null, titles }); }
    catch (e) { S.notice(e.message, true); return; }
    leaveEdit();
    bridge.reload();
  }

  function leaveEdit() {
    editing = false;
    document.body.classList.remove('editing');
    document.querySelectorAll('.rename').forEach((node) => node.remove());
    const add = document.getElementById('add-section');
    if (add) add.hidden = true;
    const button = document.getElementById('edit-page');
    if (button) button.textContent = 'Edit page';
  }

  function addSection() {
    S.openForm({
      title: 'Add a section',
      fields: [{ name: 'title', label: 'Section name', type: 'text', required: true, full: true }],
      onSubmit: async (body) => {
        const extras = [...(cfg().extras || []), { id: newId(), title: body.title, kind: 'notes' }];
        await bridge.saveConfig({ extras });
        leaveEdit();
        bridge.reload();
      },
    });
  }

  function setupDock() {
    const pairs = [['dock-add', 'add-menu'], ['dock-menu', 'tool-menu']];
    const close = () => {
      for (const [b, p] of pairs) {
        const panel = document.getElementById(p);
        const btn = document.getElementById(b);
        if (panel) panel.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    };
    for (const [b, p] of pairs) {
      const btn = document.getElementById(b);
      const panel = document.getElementById(p);
      if (!btn || !panel) continue;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = panel.hidden;
        close();
        if (willOpen) { panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
      });
    }
    document.addEventListener('click', (e) => {
      if (e.target.closest('#dock-add, #dock-menu')) return;
      if (e.target.closest('.dock-pop')) { setTimeout(close, 0); return; }
      close();
    });
  }

  S.famHub = {
    bindHold,
    openDetail,
    openHold,
    decorate,
    apply,
    pinNote,
    editing: () => editing,
    setup(b) {
      bridge = b;
      document.querySelectorAll('.card[data-sec]').forEach(decorate);
      const button = document.getElementById('edit-page');
      if (button) button.addEventListener('click', () => { if (editing) doneEdit(); else enterEdit(); });
      const add = document.getElementById('add-section');
      if (add) add.addEventListener('click', () => addSection());
      setupSheet();
      setupDock();
      seatPinStrip();
      widePins.addEventListener('change', seatPinStrip);
    },
  };

  setupEasel();
})();
