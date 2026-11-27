/* Reading & learning, school info, files, undo chrome and per-person layout.
   Loaded before family.js. No inline styles: dynamic widths are not used here. */
(function () {
  'use strict';
  const S = window.Site, el = S.el;
  const SECTIONS = ['cal', 'learn', 'clubs', 'trips', 'pay', 'events', 'school', 'notes'];
  const LABELS = {
    cal: 'Calendar', learn: 'Reading & learning',
    clubs: 'Clubs & activities', trips: 'School trips', pay: 'Payments',
    events: 'Dates, events & term', school: 'School info', notes: 'Notes',
  };
  const READERS = Hub.readers();
  const SET2 = [
    ['ay', 'may I play', ['may', 'play', 'day', 'say']],
    ['ee', 'what can you see', ['see', 'tree', 'green', 'sleep']],
    ['igh', 'fly high', ['high', 'night', 'light', 'fright']],
    ['ow', 'blow the snow', ['blow', 'snow', 'show', 'know']],
    ['oo', 'poo at the zoo', ['zoo', 'moon', 'spoon', 'food']],
    ['oo', 'look at a book', ['look', 'book', 'foot', 'good']],
    ['ar', 'start the car', ['car', 'start', 'park', 'farm']],
    ['or', 'shut the door', ['door', 'sort', 'horse', 'fork']],
    ['air', "that's not fair", ['fair', 'hair', 'chair', 'pair']],
    ['ir', 'whirl and twirl', ['girl', 'bird', 'twirl', 'whirl']],
    ['ou', 'shout it out', ['out', 'shout', 'mouth', 'round']],
    ['oy', 'toy for a boy', ['boy', 'toy', 'joy', 'enjoy']],
  ];
  const SET3 = [
    ['ea', 'cup of tea', ['tea', 'eat', 'seat', 'dream']],
    ['oi', 'spoil the boy', ['spoil', 'coin', 'join', 'oil']],
    ['a-e', 'make a cake', ['cake', 'make', 'name', 'game']],
    ['i-e', 'nice smile', ['smile', 'nice', 'like', 'time']],
    ['o-e', 'phone home', ['home', 'phone', 'bone', 'stone']],
    ['u-e', 'huge brute', ['huge', 'brute', 'June', 'flute']],
    ['aw', 'yawn at dawn', ['yawn', 'dawn', 'saw', 'crawl']],
    ['are', 'care and share', ['care', 'share', 'scare', 'square']],
    ['ur', 'purse for a nurse', ['purse', 'nurse', 'burn', 'turn']],
    ['er', 'a better letter', ['letter', 'better', 'her', 'never']],
    ['ow', 'brown cow', ['cow', 'brown', 'down', 'town']],
    ['ai', 'snail in the rain', ['rain', 'snail', 'wait', 'train']],
    ['oa', 'goat in a boat', ['boat', 'goat', 'road', 'coat']],
    ['ew', 'chew the stew', ['chew', 'stew', 'new', 'flew']],
    ['ire', 'fire fire!', ['fire', 'hire', 'wire', 'bonfire']],
    ['ear', 'hear with your ear', ['ear', 'hear', 'year', 'dear']],
    ['ure', "sure it's pure", ['sure', 'pure', 'cure', 'secure']],
    ['tion', 'celebration', ['celebration', 'station', 'fiction', 'action']],
  ];

  let bridge = null;
  let defaultOrder = null;
  let timesN = clampNum(localStorage.getItem('fam-times'), 2, 12, 2);
  let timesHide = localStorage.getItem('fam-times-hide') === '1';
  let timesFull = localStorage.getItem('fam-times-full') === '1';
  let soundSet = localStorage.getItem('fam-sounds') === '3' ? 3 : 2;
  let soundAt = -1;
  let letters = new Set();
  let wordQ = '';
  let teachWeek = null;
  let toastTimer = null;
  let menuEl = null;
  let viewerEl = null;
  let teacherEl = null;
  const f = (name, label, type, extra) => Object.assign({ name, label, type }, extra || {});

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  }
  function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function mondayOf(s) { const d = S.parseDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); }
  function addDays(s, n) { const d = S.parseDate(s); d.setDate(d.getDate() + n); return iso(d); }
  function countPages(r) {
    if (Number.isInteger(r.page_count)) return r.page_count;
    const m = String(r.pages || '').match(/(\d+)\s*[-–—]\s*(\d+)/);
    if (!m) return null;
    const n = Number(m[2]) - Number(m[1]) + 1;
    return n > 0 && n <= 2000 ? n : null;
  }
  function girl() {
    const s = bridge.state();
    if (Hub.names.includes(s.learnKid)) return s.learnKid;
    if (Hub.names.includes(s.kid)) return s.kid;
    return Hub.names[0] || '';
  }
  function knownOf(child) {
    const k = (bridge.state().words && bridge.state().words.known) || {};
    return k[child] || [];
  }
  function statusOnly(a) {
    const u = a && a.undo;
    if (!u || u.op !== 'patch' || !u.body) return false;
    const keys = Object.keys(u.body);
    return keys.length === 1 && keys[0] === 'status';
  }
  function parentName(by) {
    const parent = Hub.parentOf(by);
    return parent ? parent.name : '';
  }

  function speak(text) {
    const synth = window.speechSynthesis;
    if (!synth || !text) return;
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'en-GB';
    u.rate = 0.92;
    const voices = synth.getVoices ? synth.getVoices() : [];
    const gb = voices.find((v) => /en-GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang));
    if (gb) u.voice = gb;
    synth.cancel();
    synth.speak(u);
  }
  if (window.speechSynthesis) window.speechSynthesis.addEventListener('voiceschanged', () => {});

  function tabTools(id) {
    if (!bridge || !bridge.config || !bridge.setPin) return null;
    const c = bridge.config();
    const token = 'tab:' + id;
    const pins = c.pins || [];
    const on = pins.includes(token);
    const full = pins.length >= 2 && !on;
    const pinBox = el('input', {
      type: 'checkbox', 'data-pin': token, checked: on ? 'checked' : null, disabled: full ? true : null,
      onchange: (e) => bridge.setPin(token, e.target.checked),
    });
    const pinLabel = el('label', { class: 'check' }, pinBox, 'Pin to main screen');
    pinLabel.addEventListener('click', (e) => {
      if (!pinBox.disabled) return;
      e.preventDefault();
      if (S.famHub && S.famHub.pinNote) S.famHub.pinNote();
    });
    return el('div', { class: 'tab-tools' },
      el('label', { class: 'check' }, el('input', {
        type: 'checkbox', checked: (c.hidden_tabs || []).includes(id) ? 'checked' : null,
        onchange: (e) => bridge.setTabHidden(id, e.target.checked),
      }), 'Hide this tab'),
      pinLabel,
      id === 'homework' ? el('button', { type: 'button', class: 'btn small', onclick: () => bridge.editItem(null, 'homework') }, '+ Add') : null,
      id === 'challenges' ? el('button', { type: 'button', class: 'btn small', id: 'add-challenge', onclick: () => bridge.addChallenge() }, '+ Add') : null);
  }

  function nowHHMM() {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: Hub.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const h = parts.find((p) => p.type === 'hour').value;
    const m = parts.find((p) => p.type === 'minute').value;
    return h + ':' + m;
  }
  function readerCode() {
    const parent = Hub.parentOf(Hub.meEmail) || Hub.parentOf(bridge && bridge.state().meName);
    return parent && parent.initial ? parent.initial : '';
  }
  async function readBarcode(file) {
    if (!('BarcodeDetector' in window)) return '';
    try {
      const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      const bmp = await createImageBitmap(file);
      const codes = await det.detect(bmp);
      bmp.close();
      const raw = String((codes[0] && codes[0].rawValue) || '').replace(/\D/g, '');
      return raw.length === 13 || raw.length === 8 ? raw : '';
    } catch { return ''; }
  }
  async function shrinkImage(file) {
    try {
      const bmp = await createImageBitmap(file);
      const max = 1280;
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72));
      canvas.width = 0; canvas.height = 0;
      return blob || file;
    } catch { return file; }
  }
  function photograph(who) {
    const input = el('input', { type: 'file', accept: 'image/*', capture: 'environment' });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return;
      let data = { title: '', author: '', date: S.today(), time: nowHHMM(), reader: readerCode(), warning: '' };
      try {
        const isbn = await readBarcode(file);
        if (isbn) data = await S.api('family/reading/scan', { method: 'POST', body: { isbn } });
        else if (bridge.config && bridge.config().can_scan) {
          const small = await shrinkImage(file);
          const fd = new FormData();
          fd.append('file', small, 'cover.jpg');
          data = await S.upload('family/reading/scan', fd);
        } else data.warning = 'No barcode on that photo. Type the title. The photo was not kept.';
      } catch (e) { data.warning = e.message || 'Could not read the photo. The photo was not kept.'; }
      if (data.warning) S.notice(data.warning);
      editReading(null, who, data);
    });
    document.body.append(input);
    input.click();
  }

  /* ---------- Reading & learning ---------- */
  function renderLearn() {
    const box = document.getElementById('learn');
    if (!box || !bridge) return;
    const s = bridge.state();
    const who = girl();
    const hiddenTabs = new Set((bridge.config ? bridge.config().hidden_tabs : null) || []);
    const tabIds = ['read', 'spell', 'homework', 'challenges', 'times', 'sounds', 'words'];
    const tab = tabIds.includes(s.learnTab) && !hiddenTabs.has(s.learnTab) ? s.learnTab : (tabIds.find((id) => !hiddenTabs.has(id)) || 'read');
    const kidBtn = (k) => el('button', {
      type: 'button', class: 'lkid' + Hub.kidCls(k.name), 'aria-pressed': String(who === k.name),
      onclick: () => bridge.setLearn(k.name, null),
    }, (k.emoji ? k.emoji + ' ' : '') + k.name);
    const tabs = [['read', 'Reading'], ['spell', 'Spellings'], ['homework', 'Homework'], ['challenges', 'Challenges'], ['times', 'Times tables'], ['sounds', 'Speed sounds'], ['words', 'Word list']];
    const read = readingPane(who, s.readings || []);
    const spell = el('div', { id: 'spellings' });
    const times = timesPane();
    const sounds = soundsPane();
    const words = wordsPane(who, s.words || { list: [], known: {} });
    const homework = el('div', { id: 'homework' });
    const challenges = el('div', { id: 'challenges' });
    if (bridge.fillHomework) bridge.fillHomework(homework);
    if (bridge.fillChallenges) bridge.fillChallenges(challenges);
    read.hidden = tab !== 'read';
    spell.hidden = tab !== 'spell';
    homework.hidden = tab !== 'homework';
    challenges.hidden = tab !== 'challenges';
    times.hidden = tab !== 'times';
    sounds.hidden = tab !== 'sounds';
    words.hidden = tab !== 'words';
    const panes = { read, spell, homework, challenges, times, sounds, words };
    box.replaceChildren(...[
      el('div', { class: 'lkids', role: 'group', 'aria-label': 'Which child' }, ...Hub.kids.map(kidBtn)),
      el('div', { class: 'subtabs', role: 'tablist' }, tabs.filter(([id]) => !hiddenTabs.has(id)).map(([id, label]) => el('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => bridge.setLearn(null, id),
      }, label))),
      tabTools(tab),
      hiddenTabs.size ? el('p', { class: 'hint' }, 'Hidden: ', [...hiddenTabs].map((id) => {
        const label = (tabs.find((t) => t[0] === id) || [id, id])[1];
        return el('button', { type: 'button', class: 'linkish', onclick: () => bridge.setTabHidden(id, false) }, 'Show ' + label);
      })) : null,
      panes[tab],
    ].filter(Boolean));
    bridge.renderSpellings();
  }

  function readingPane(who, readings) {
    const mine = readings.filter((r) => r.child === who).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const today = S.today();
    const start = mondayOf(today);
    const days = new Set(mine.filter((r) => r.date >= start && r.date <= addDays(start, 6) && !/^no reading/i.test(r.book || '')).map((r) => r.date));
    const dots = el('span', { class: 'wdots', 'aria-label': `${days.size} of 7 days this week` },
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
        const d = addDays(start, i);
        return el('i', { class: days.has(d) ? 'on' : '', title: label });
      }));
    const head = el('div', { class: 'read-top' },
      el('span', { class: 'read-count' }, dots, el('span', null, ` ${days.size}/7 days this week`)),
      el('button', { type: 'button', class: 'btn small', onclick: () => openTeacher(who) }, 'Teacher view'));
    const canScan = !!(bridge.config && bridge.config().can_scan);
    const photo = el('button', { type: 'button', class: 'photo-book', hidden: canScan ? null : true, onclick: () => photograph(who) }, 'Take photo of book');
    const photoNote = el('p', { class: 'hint', hidden: canScan ? null : true }, 'The photo is used to read the title, then discarded.');
    const add = el('button', { type: 'button', class: 'add-read', onclick: () => editReading(null, who) }, "+ Add today's reading");
    const table = el('div', { class: 'read-table' },
      el('div', { class: 'rh' }, 'Date · book · pages'), el('div', { class: 'rh' }, 'Comments'));
    if (!mine.length) table.append(el('p', { class: 'fam-empty span2' }, 'No reading logged yet. Add today’s pages.'));
    for (const r of mine.slice(0, 30)) {
      const n = countPages(r);
      table.append(
        el('div', { class: 'rc' },
          el('div', { class: 'rd' }, S.fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })),
          el('div', { class: 'rb' }, r.book, r.author ? el('span', { class: 'faint' }, ' · ' + r.author) : null),
          r.pages ? el('div', { class: 'rp' }, 'p. ' + r.pages + (n ? '' : '')) : null,
          el('button', { type: 'button', class: 'edit', 'aria-label': 'Edit reading on ' + r.date, onclick: () => editReading(r, who) }, '✏️')),
        el('div', { class: 'rc comment' },
          r.comment ? el('div', null, S.links(r.comment)) : el('span', { class: 'faint' }, '—'),
          r.reader ? el('span', { class: 'reader' }, r.reader) : null));
    }
    return el('div', { id: 'reading' }, head, photo, photoNote, add, table);
  }

  function editReading(row, who, prefill) {
    const fromPhoto = prefill && (prefill.title || prefill.author || prefill.time || prefill.warning);
    S.openForm({
      title: row ? 'Edit reading' : (fromPhoto ? 'Filled in from the photo' : "Add today's reading"),
      values: row ? { ...row, none: /^no reading/i.test(row.book || '') } : {
        child: who, date: (prefill && prefill.date) || S.today(), reader: (prefill && prefill.reader) || '',
        book: (prefill && prefill.title) || '', author: (prefill && prefill.author) || '', read_time: (prefill && prefill.time) || '',
      },
      fields: [
        f('date', 'Date', 'date', { required: true }),
        f('read_time', 'Time', 'time'),
        f('book', 'Title', 'text', { full: true }),
        f('author', 'Author', 'text', { full: true }),
        f('pages', 'Pages (e.g. 81-96)', 'text'),
        f('reader', 'Who read with them', 'select', { options: Hub.readers() }),
        f('comment', 'Comment', 'textarea'),
        f('none', 'No reading today', 'checkbox'),
      ],
      onSubmit: async (body) => {
        const book = body.none ? 'No reading' : body.book;
        if (!book) throw new Error('Add a book, or tick “No reading today”.');
        const payload = { child: who, date: body.date, book, pages: body.none ? null : body.pages, comment: body.comment, reader: body.reader || null, author: body.none ? null : body.author, read_time: body.none ? null : body.read_time };
        await bridge.changed('learn', row ? `Updated reading on ${body.date}` : `Added reading on ${body.date}`, async () => {
          const saved = await S.api('family/reading' + (row ? '/' + row.id : ''), { method: row ? 'PATCH' : 'POST', body: payload });
          const undo = row
            ? { op: 'patch', resource: 'reading', id: row.id, body: { child: row.child, date: row.date, book: row.book, pages: row.pages, page_count: row.page_count, comment: row.comment, reader: row.reader, author: row.author, read_time: row.read_time } }
            : { op: 'delete', resource: 'reading', id: saved.id };
          return { result: saved, undo };
        });
        bridge.reload();
      },
      onDelete: row ? async () => {
        const snap = { child: row.child, date: row.date, book: row.book, pages: row.pages, page_count: row.page_count, comment: row.comment, reader: row.reader, author: row.author, read_time: row.read_time };
        await bridge.changed('learn', `Removed reading on ${row.date}`, async () => {
          await S.api('family/reading/' + row.id, { method: 'DELETE' });
          return { result: null, undo: { op: 'insert', resource: 'reading', body: snap } };
        });
        bridge.reload();
      } : null,
    });
  }

  function openTeacher(who) {
    teachWeek = teachWeek || mondayOf(S.today());
    if (!teacherEl) {
      teacherEl = el('dialog', { class: 'teacher', id: 'teacher-sheet', 'aria-labelledby': 'teacher-h' });
      document.body.append(teacherEl);
    }
    paintTeacher(who);
    if (!teacherEl.open) teacherEl.showModal();
  }
  function paintTeacher(who) {
    const start = teachWeek;
    const end = addDays(start, 6);
    const rows = (bridge.state().readings || []).filter((r) => r.child === who && r.date >= start && r.date <= end)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const byDay = {};
    for (const r of rows) (byDay[r.date] || (byDay[r.date] = [])).push(r);
    const body = el('tbody');
    let daysRead = 0, pages = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      const list = byDay[d] || [];
      const label = S.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
      if (!list.length) {
        body.append(el('tr', null, el('td', null, label), el('td', { colspan: '5' }, 'No reading')));
        continue;
      }
      const real = list.filter((r) => !/^no reading/i.test(r.book || ''));
      if (real.length) daysRead += 1;
      list.forEach((r, idx) => {
        const n = /^no reading/i.test(r.book || '') ? null : countPages(r);
        if (n) pages += n;
        body.append(el('tr', null,
          el('td', null, idx ? '' : label),
          el('td', null, r.book),
          el('td', null, r.pages || '–'),
          el('td', { class: 'num' }, n == null ? '–' : String(n)),
          el('td', null, r.comment || '–'),
          el('td', null, r.reader || '–')));
      });
    }
    const title = `Week of ${S.fmtDate(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
    const shareText = [`Reading record – ${who}`, title, `${daysRead} of 7 days · ${pages} pages`, ...rows.map((r) => `${r.date}: ${r.book} ${r.pages || ''} ${r.comment || ''}`.trim())].join('\n');
    teacherEl.replaceChildren(el('form', { method: 'dialog' },
      el('div', { class: 'teacher-h' },
        el('h2', { id: 'teacher-h' }, `Reading record – ${who}`),
        el('p', { class: 'sub' }, title + ` · ${daysRead} of 7 days · ${pages} pages`),
        el('div', { class: 'teacher-nav' },
          el('button', { type: 'button', class: 'btn', onclick: () => { teachWeek = addDays(start, -7); paintTeacher(who); } }, '‹'),
          el('button', { type: 'button', class: 'btn', onclick: () => { teachWeek = addDays(start, 7); paintTeacher(who); } }, '›'),
          el('button', { type: 'button', class: 'btn', onclick: () => printNode('printing-sheet') }, 'Print'),
          el('button', { type: 'button', class: 'btn primary', onclick: () => shareWeek(shareText) }, 'Share week'),
          el('button', { type: 'button', class: 'btn', onclick: () => teacherEl.close(), 'aria-label': 'Close' }, '✕'))),
      el('table', { class: 'teacher-table' },
        el('thead', null, el('tr', null, ['Day', 'Book', 'Pages', 'No.', 'Comment', 'Parent'].map((h) => el('th', null, h)))),
        body,
        el('tfoot', null, el('tr', null, el('th', null, 'Total'), el('th', null, `${daysRead} day${daysRead === 1 ? '' : 's'} read`), el('th'), el('th', { class: 'num' }, String(pages)), el('th', { colspan: '2' })))),
      el('div', { class: 'signs' },
        el('p', null, 'Parent signature:', el('span', { class: 'line' })),
        el('p', null, 'Teacher comment:', el('span', { class: 'line' })))));
  }
  async function shareWeek(text) {
    if (navigator.share) { try { await navigator.share({ title: 'Reading record', text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); S.notice('Week copied — you can paste it into a message.'); }
    catch { S.notice('Use Print, then “Save as PDF”.'); }
  }
  function printNode(cls) {
    const card = document.getElementById('learn-card');
    const wasOpen = card && card.classList.contains('is-open');
    if (cls === 'printing-sounds' && card) card.classList.add('is-open');
    document.body.classList.add(cls);
    const done = () => {
      document.body.classList.remove(cls);
      if (card && !wasOpen) card.classList.remove('is-open');
    };
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    setTimeout(done, 1500);
  }

  function timesPane() {
    const n = timesN;
    const chips = [];
    for (let i = 2; i <= 12; i++) chips.push(el('button', {
      type: 'button', class: 'tt-n', 'aria-pressed': String(i === n),
      onclick: () => { timesN = i; localStorage.setItem('fam-times', String(i)); renderLearn(); },
    }, i + '×'));
    const facts = [];
    for (let i = 1; i <= 12; i++) facts.push([i, n, i * n]);
    const fact = ([a, b, c]) => el('button', {
      type: 'button', class: 'tt-fact',
      onclick: () => speak(timesHide ? `${a} times ${b}` : `${a} times ${b} is ${c}`),
      'aria-label': timesHide ? `${a} times ${b}` : `${a} times ${b} is ${c}`,
    }, el('span', null, `${a} × ${b}`), el('span', { class: 'ans' + (timesHide ? ' hid' : '') }, String(c)));
    const grid = el('div', { class: 'tt-cols' },
      el('div', null, facts.filter((_, i) => i % 2 === 0).map(fact)),
      el('div', null, facts.filter((_, i) => i % 2 === 1).map(fact)));
    let full = null;
    if (timesFull) {
      const head = el('tr', null, el('th'), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => el('th', null, String(i))));
      const body = [];
      for (let r = 1; r <= 12; r++) {
        body.push(el('tr', null, el('th', null, String(r)), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => el('td', null, timesHide ? '' : String(r * c)))));
      }
      full = el('div', { class: 'tt-full' }, el('table', null, el('thead', null, head), el('tbody', null, body)));
    }
    return el('div', { id: 'times' },
      el('div', { class: 'tt-ns', role: 'group', 'aria-label': 'Which table' }, chips),
      grid, full,
      el('div', { class: 'tt-tools' },
        el('button', { type: 'button', class: 'btn', 'aria-pressed': String(timesHide), onclick: () => { timesHide = !timesHide; localStorage.setItem('fam-times-hide', timesHide ? '1' : '0'); renderLearn(); } }, timesHide ? 'Show answers' : 'Hide answers (quiz me)'),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: timesFull ? 'checked' : null, onchange: (e) => { timesFull = e.target.checked; localStorage.setItem('fam-times-full', timesFull ? '1' : '0'); renderLearn(); } }), 'Full 12×12 grid')));
  }

  function soundsPane() {
    const set = soundSet === 3 ? SET3 : SET2;
    const cards = set.map((row, i) => el('button', {
      type: 'button', class: 'sound' + (soundAt === i ? ' on' : ''),
      onclick: () => { soundAt = i; speak(`${row[0]}. ${row[1]}`); renderLearn(); },
    }, el('strong', null, row[0]), el('span', null, row[1])));
    const picked = soundAt >= 0 && soundAt < set.length ? set[soundAt] : null;
    return el('div', { id: 'sounds' },
      el('div', { class: 'subtabs', role: 'group', 'aria-label': 'Speed sounds set' },
        el('button', { type: 'button', 'aria-pressed': String(soundSet === 2), onclick: () => { soundSet = 2; soundAt = -1; localStorage.setItem('fam-sounds', '2'); renderLearn(); } }, 'Set 2'),
        el('button', { type: 'button', 'aria-pressed': String(soundSet === 3), onclick: () => { soundSet = 3; soundAt = -1; localStorage.setItem('fam-sounds', '3'); renderLearn(); } }, 'Set 3 · complex')),
      el('div', { class: 'soundgrid' }, cards),
      picked ? el('div', { class: 'sound-ex' }, el('p', null, el('strong', null, picked[0]), ' — ' + picked[1]),
        el('div', { class: 'words' }, picked[2].map((w) => el('button', { type: 'button', class: 'word', onclick: () => speak(w) }, w)))) : null,
      el('p', { class: 'hint' }, 'Tap a sound to hear it and see example words. ',
        el('button', { type: 'button', class: 'linkish', onclick: () => printNode('printing-sounds') }, 'Print chart')));
  }

  function wordsPane(who, words) {
    const list = words.list || [];
    const known = new Set(knownOf(who).map((w) => w.toLowerCase()));
    const q = wordQ.trim().toLowerCase();
    const show = list.filter((w) => {
      if (q && !w.includes(q)) return false;
      if (letters.size && !letters.has(w[0].toUpperCase())) return false;
      return true;
    });
    const az = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => {
      const any = list.some((w) => w[0].toUpperCase() === ch && (!q || w.includes(q)));
      return el('button', {
        type: 'button', class: 'az', 'aria-pressed': String(letters.has(ch)), disabled: any ? null : true,
        onclick: () => { if (letters.has(ch)) letters.delete(ch); else letters.add(ch); renderLearn(); },
      }, ch);
    });
    const toggle = async (word, on) => {
      try {
        await bridge.changed('learn', on ? `${word} added to ${who}'s spellings` : `${word} removed from ${who}'s spellings`, async () => {
          const result = await S.api('family/words', { method: 'POST', body: { child: who, word, known: on, date: S.today() } });
          return { result, undo: { op: 'word', body: { child: who, word, known: !on, date: S.today() } } };
        });
        bridge.reload();
      } catch (e) { S.notice(e.message, true); renderLearn(); }
    };
    return el('div', { id: 'wordlist' },
      el('div', { class: 'word-tools' },
        el('input', { id: 'word-q', type: 'search', placeholder: `Search ${list.length} words…`, value: wordQ, 'aria-label': 'Search the word list', oninput: (e) => {
          wordQ = e.target.value;
          const needle = wordQ.trim().toLowerCase();
          document.querySelectorAll('#wordlist .wrow').forEach((row) => {
            const name = (row.querySelector('.wname').textContent || '').toLowerCase();
            row.hidden = (needle && !name.includes(needle)) || (letters.size > 0 && !letters.has(name[0].toUpperCase()));
          });
        } }),
        el('span', { class: 'word-count' }, `${who}: ${known.size} / ${list.length} known`)),
      el('div', { class: 'azbar', role: 'group', 'aria-label': 'Jump to a letter' }, az),
      list.length ? el('div', { class: 'wordcols' }, show.map((w) => {
        const on = known.has(w.toLowerCase());
        return el('label', { class: 'wrow' },
          el('input', { type: 'checkbox', checked: on ? 'checked' : null, 'aria-label': (on ? 'Known: ' : 'Not yet: ') + w, onchange: (e) => toggle(w, e.target.checked) }),
          el('button', { type: 'button', class: 'wname', onclick: (e) => { e.preventDefault(); speak(w); } }, w));
      })) : el('p', { class: 'fam-empty' }, 'The word list will appear once the latest database update is applied.'),
      el('p', { class: 'hint' }, 'Year 5–6 statutory word list (national curriculum). Tick the ones they know — they’re added to Spellings.'));
  }

  /* ---------- School info ---------- */
  function renderSchool() {
    const box = document.getElementById('school');
    if (!box || !bridge) return;
    const s = bridge.state();
    const tab = ['kids', 'contacts', 'info', 'links'].includes(s.schoolTab) ? s.schoolTab : 'kids';
    const tabs = [['kids', '🎒 Our children'], ['contacts', '☎️ Contacts'], ['info', 'ℹ️ Key info'], ['links', '🔗 Links']];
    const q = s.schoolQ || '';
    box.replaceChildren(
      el('div', { class: 'subtabs', role: 'tablist' }, tabs.map(([id, label]) => el('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => bridge.setSchool(id),
      }, label))),
      el('div', { class: 'spanel', hidden: tab === 'kids' ? null : true }, el('div', { id: 'profiles' })),
      el('div', { class: 'spanel', hidden: tab === 'contacts' ? null : true },
        el('div', { class: 'panel-add' }, el('button', { type: 'button', class: 'btn small', id: 'add-contact', onclick: () => bridge.addContact() }, '+ Contact')),
        el('div', { id: 'contacts' })),
      el('div', { class: 'spanel', hidden: tab === 'info' ? null : true },
        el('div', { class: 'panel-add' }, el('button', { type: 'button', class: 'btn small', id: 'add-info', onclick: () => bridge.addInfo() }, '+ Info')),
        el('div', { id: 'info' })),
      el('div', { class: 'spanel', hidden: tab === 'links' ? null : true, id: 'links-panel' }),
      el('input', { type: 'search', class: 'school-q', placeholder: 'Search school info…', value: q, 'aria-label': 'Search school info', oninput: (e) => { bridge.setSchoolQ(e.target.value); applySchoolSearch(); } }),
    );
    bridge.renderProfiles();
    bridge.renderContacts();
    bridge.renderInfo();
    renderLinks();
    applySchoolSearch();
  }
  function applySchoolSearch() {
    const q = ((bridge && bridge.state().schoolQ) || '').trim().toLowerCase();
    document.querySelectorAll('#school .kidcard, #school #contacts li, #school #info li, #school .linktile').forEach((n) => {
      n.hidden = !!(q && !n.textContent.toLowerCase().includes(q));
    });
  }
  function renderLinks() {
    const box = document.getElementById('links-panel');
    if (!box) return;
    const links = (bridge.state().links || []).slice().sort((a, b) => (a.sort - b.sort) || a.title.localeCompare(b.title));
    const tile = (r) => {
      let host = r.url;
      try { host = new URL(r.url).hostname.replace(/^www\./, ''); } catch { /* keep url */ }
      return el('div', { class: 'linktile' },
        el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, el('strong', null, r.title), el('span', null, host)),
        el('button', { type: 'button', class: 'edit', 'aria-label': 'Edit ' + r.title, onclick: () => editLink(r) }, '✏️'));
    };
    box.replaceChildren(
      el('div', { class: 'panel-add' }, el('button', { type: 'button', class: 'btn small', onclick: () => editLink(null) }, '+ Link')),
      links.length ? el('div', { class: 'linktiles' }, links.map(tile)) : el('p', { class: 'fam-empty' }, 'No links yet. Add the school app, ParentPay, the class page…'));
  }
  function editLink(row) {
    const links = bridge.state().links || [];
    S.openForm({
      title: row ? 'Edit link' : 'Add link',
      values: row || {},
      fields: [f('title', 'Title', 'text', { required: true, full: true }), f('url', 'Web address', 'url', { required: true, full: true })],
      onSubmit: async (body) => {
        const sort = row ? row.sort : (links.reduce((m, r) => Math.max(m, r.sort || 0), 0) + 1);
        await bridge.changed('school', row ? `Updated link ${body.title}` : `Added link ${body.title}`, async () => {
          const saved = await S.api('family/links' + (row ? '/' + row.id : ''), { method: row ? 'PATCH' : 'POST', body: { ...body, sort } });
          const undo = row
            ? { op: 'patch', resource: 'links', id: row.id, body: { title: row.title, url: row.url, sort: row.sort } }
            : { op: 'delete', resource: 'links', id: saved.id };
          return { result: saved, undo };
        });
        bridge.reload();
      },
      onDelete: row ? async () => {
        await bridge.changed('school', `Removed link ${row.title}`, async () => {
          await S.api('family/links/' + row.id, { method: 'DELETE' });
          return { result: null, undo: { op: 'insert', resource: 'links', body: { title: row.title, url: row.url, sort: row.sort || 0 } } };
        });
        bridge.reload();
      } : null,
    });
  }

  /* ---------- Files ---------- */
  let picker = null;
  function chooseFile(done) {
    if (!picker) {
      picker = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif,application/pdf', hidden: true });
      document.body.append(picker);
      picker.addEventListener('change', () => {
        const file = picker.files && picker.files[0];
        const go = picker._done;
        picker.value = '';
        if (file && go) go(file);
      });
    }
    picker._done = done;
    picker.click();
  }
  async function uploadFile(kind, id, file) {
    if (file.size > 8 * 1024 * 1024) throw new Error('That file is too big (max 8 MB).');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('target_kind', kind);
    if (id) fd.append('target_id', String(id));
    return S.upload('family/files', fd);
  }
  function attachments(kind, id) {
    const files = (bridge.state().files || []).filter((f) => f.target_kind === kind && f.target_id === id);
    const thumbs = files.map((file, i) => {
      const image = (file.content_type || '').startsWith('image/');
      const node = image
        ? el('img', { src: file.url, alt: file.filename || 'Photo' })
        : el('span', { class: 'pdf', 'aria-hidden': 'true' }, 'PDF');
      return el('button', { type: 'button', class: 'thumb', 'aria-label': 'Open ' + (file.filename || 'file'), onclick: (e) => { e.stopPropagation(); openFile(file, files, i); } }, node);
    });
    const add = el('button', { type: 'button', class: 'thumb add', 'aria-label': 'Add a photo or PDF', onclick: (e) => {
      e.stopPropagation();
      chooseFile(async (file) => {
        try { await uploadFile(kind, id, file); bridge.reload(); }
        catch (err) { S.notice(err.message, true); }
      });
    } }, 'Add');
    if (!files.length && !add) return null;
    return el('div', { class: 'thumbs' }, thumbs, add);
  }
  function openFile(file, siblings, index) {
    const files = siblings && siblings.length ? siblings : [file];
    let at = Number.isInteger(index) ? index : Math.max(0, files.findIndex((f) => f.id === file.id));
    if (!viewerEl) {
      viewerEl = el('dialog', { class: 'viewer', 'aria-label': 'Attachment' });
      document.body.append(viewerEl);
    }
    const paint = () => {
      const cur = files[at] || file;
      const image = (cur.content_type || '').startsWith('image/');
      const stage = image
        ? el('img', { src: cur.url, alt: cur.filename || 'Photo' })
        : el('iframe', { src: cur.url, title: cur.filename || 'PDF' });
      const who = parentName(cur.created_by);
      viewerEl.replaceChildren(
        el('div', { class: 'viewer-bar' },
          el('span', null, `${cur.filename || 'File'}${files.length > 1 ? ` · ${at + 1} of ${files.length}` : ''}${who ? ' · added by ' + who : ''}`),
          el('span', { class: 'viewer-actions' },
            files.length > 1 ? el('button', { type: 'button', class: 'btn', 'aria-label': 'Previous', onclick: () => { at = (at + files.length - 1) % files.length; paint(); } }, '‹') : null,
            files.length > 1 ? el('button', { type: 'button', class: 'btn', 'aria-label': 'Next', onclick: () => { at = (at + 1) % files.length; paint(); } }, '›') : null,
            el('a', { class: 'btn', href: cur.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open'),
            el('button', { type: 'button', class: 'btn', onclick: async () => {
              if (!confirm('Delete this file?')) return;
              try { await S.api('family/files/' + cur.id, { method: 'DELETE' }); viewerEl.close(); bridge.reload(); }
              catch (e) { S.notice(e.message, true); }
            } }, 'Delete'),
            el('button', { type: 'button', class: 'btn', onclick: () => viewerEl.close(), 'aria-label': 'Close' }, '✕'))),
        stage);
    };
    paint();
    if (!viewerEl.open) viewerEl.showModal();
  }

  /* ---------- Undo chrome ---------- */
  function ensureSlots() {
    document.querySelectorAll('.card[data-sec] > .card-h').forEach((h) => {
      if (!h.querySelector('.undo-slot')) h.append(el('span', { class: 'undo-slot', 'data-undo': h.parentElement.dataset.sec }));
    });
    for (const [sel, name] of [['#hw-body .card-h', 'homework'], ['#ch-body .card-h', 'challenges']]) {
      const h = document.querySelector(sel);
      if (h && !h.querySelector('.undo-slot')) h.append(el('span', { class: 'undo-slot', 'data-undo': name }));
    }
  }
  function paintUndo() {
    if (!bridge) return;
    const latest = {};
    for (const a of bridge.state().activities || []) if (!latest[a.section]) latest[a.section] = a;
    document.querySelectorAll('.undo-slot').forEach((slot) => {
      const rec = latest[slot.dataset.undo];
      slot.replaceChildren(rec ? el('button', { type: 'button', class: 'undo-btn', title: rec.summary, onclick: (e) => { e.stopPropagation(); bridge.restore(rec); } }, 'Undo') : '');
    });
    for (const [sec, id] of Object.entries({ clubs: 'clubs', trips: 'trips', pay: 'payments', events: 'events', notes: 'notes', week: 'week', learn: 'learn', school: 'school', cal: 'cal' })) {
      const box = document.getElementById(id);
      if (!box) continue;
      const host = box.parentElement || box;
      const old = host.querySelector(':scope > .recent-log');
      if (old) old.remove();
      const rows = (bridge.state().activities || []).filter((a) => a.section === sec && !statusOnly(a));
      const removed = rows.filter((a) => a.undo && a.undo.op === 'insert');
      if (!removed.length) continue;
      const block = el('div', { class: 'recent-log' });
      if (removed.length) block.append(el('details', { class: 'recent', open: true },
        el('summary', null, `Recently removed (${removed.length})`),
        el('ul', { class: 'rows' }, removed.slice(0, 12).map((a) => el('li', { class: 'done' },
          el('span', { class: 'main' }, el('div', { class: 'ttl' }, a.summary)),
          el('button', { type: 'button', class: 'restore', onclick: () => bridge.restore(a) }, 'Restore'))))));
      host.append(block);
    }
  }
  function wasJustAdded(resource, id) {
    const cut = Date.now() - 36 * 3600 * 1000;
    return (bridge.state().activities || []).some((a) => {
      if (!a.undo || a.undo.op !== 'delete' || a.undo.resource !== resource || Number(a.undo.id) !== Number(id)) return false;
      const t = Date.parse(a.created_at || '');
      return !t || t >= cut;
    });
  }
  function toast(rec, label) {
    let t = document.getElementById('undo-toast');
    if (!t) { t = el('div', { id: 'undo-toast', class: 'undo-toast', role: 'status', hidden: true }); document.body.append(t); }
    t.replaceChildren(
      el('span', { class: 'ok', 'aria-hidden': 'true' }, '✓'),
      el('span', null, label || rec.summary),
      el('button', { type: 'button', class: 'btn', onclick: () => { t.hidden = true; bridge.restore(rec); } }, 'Undo'));
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
  }

  /* ---------- Layout: long-press, grip, hidden list ---------- */
  function captureOrder() {
    if (!defaultOrder) defaultOrder = [...document.querySelectorAll('#dash > [data-sec]')].map((n) => n.dataset.sec);
    return defaultOrder;
  }
  function currentLayout() {
    const layout = bridge.layout();
    const order = layout && Array.isArray(layout.order) ? layout.order : captureOrder();
    const hidden = layout && Array.isArray(layout.hidden) ? layout.hidden : [];
    return { order: order.filter((id) => SECTIONS.includes(id)), hidden: hidden.filter((id) => SECTIONS.includes(id)) };
  }
  function applyLayout(layout) {
    const dash = document.getElementById('dash');
    if (!dash) return;
    const use = layout || currentLayout();
    const hidden = new Set(use.hidden || []);
    const nodes = {};
    dash.querySelectorAll(':scope > [data-sec]').forEach((n) => { nodes[n.dataset.sec] = n; });
    const seen = new Set();
    const place = (id, hide) => {
      if (!nodes[id] || seen.has(id)) return;
      seen.add(id); nodes[id].hidden = hide; dash.append(nodes[id]);
    };
    const extraIds = bridge.config ? (bridge.config().extras || []).map((e) => e.id) : [];
    for (const id of use.order || []) if (!hidden.has(id)) place(id, false);
    for (const id of SECTIONS) if (!seen.has(id) && !hidden.has(id)) place(id, false);
    for (const id of extraIds) if (!seen.has(id)) place(id, false);
    for (const id of use.hidden || []) place(id, true);
    for (const id of SECTIONS) if (!seen.has(id)) place(id, hidden.has(id));
    const box = document.getElementById('hidden-box');
    if (box) dash.append(box);
    const add = document.getElementById('add-section');
    if (add) dash.append(add);
    paintHidden(use);
  }
  function paintHidden(use) {
    const box = document.getElementById('hidden-box');
    if (!box) return;
    const hidden = use.hidden || [];
    box.hidden = hidden.length ? null : true;
    const list = el('div', { class: 'hidden-list' });
    for (const id of hidden) {
      list.append(el('div', { class: 'hidden-row' },
        el('span', null, LABELS[id] || id),
        el('button', { type: 'button', class: 'btn small', onclick: () => saveMove(id, 'show') }, 'Show')));
    }
    box.replaceChildren(
      el('h2', null, `Hidden sections (${hidden.length})`),
      list,
      el('p', { class: 'hint' }, 'Your layout is saved for you only. ',
        el('button', { type: 'button', class: 'linkish', onclick: async () => { const next = await S.api('family/layout', { method: 'DELETE' }); bridge.setLayout(next); applyLayout(next); } }, 'Reset to default order')));
  }
  async function saveMove(id, how) {
    const cur = currentLayout();
    const hidden = new Set(cur.hidden);
    let order = cur.order.filter((x) => !hidden.has(x));
    const i = order.indexOf(id);
    if (how === 'up' && i > 0) [order[i - 1], order[i]] = [order[i], order[i - 1]];
    else if (how === 'down' && i >= 0 && i < order.length - 1) [order[i + 1], order[i]] = [order[i], order[i + 1]];
    else if (how === 'top' && i > 0) { order.splice(i, 1); order.unshift(id); }
    else if (how === 'hide') { hidden.add(id); order = order.filter((x) => x !== id); }
    else if (how === 'show') { hidden.delete(id); if (!order.includes(id)) order.push(id); }
    for (const sec of SECTIONS) if (!order.includes(sec) && !hidden.has(sec)) order.push(sec);
    const next = { order, hidden: SECTIONS.filter((sec) => hidden.has(sec)) };
    try {
      const saved = await S.api('family/layout', { method: 'PUT', body: next });
      bridge.setLayout(saved);
      applyLayout(saved);
      closeMenu();
    } catch (e) { S.notice(e.message, true); }
  }
  function closeMenu() { if (menuEl) menuEl.hidden = true; }
  function openMenu(card, x, y) {
    if (!menuEl) {
      menuEl = el('div', { class: 'move-menu', role: 'menu', hidden: true });
      document.body.append(menuEl);
      document.addEventListener('click', (e) => { if (menuEl && !menuEl.hidden && !menuEl.contains(e.target)) closeMenu(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    }
    const id = card.dataset.sec;
    const cur = currentLayout();
    const visible = cur.order.filter((s) => !cur.hidden.includes(s));
    const i = visible.indexOf(id);
    const item = (how, icon, label, disabled) => el('button', {
      type: 'button', role: 'menuitem', disabled: disabled ? true : null,
      onclick: () => saveMove(id, how),
    }, el('span', { 'aria-hidden': 'true' }, icon), label);
    const name = bridge.state().meName || '';
    menuEl.replaceChildren(
      item('up', '↑', 'Move up', i <= 0),
      item('down', '↓', 'Move down', i < 0 || i === visible.length - 1),
      item('top', '⬆', 'Move to top', i <= 0),
      item('hide', '🙈', 'Hide this section', false),
      el('p', { class: 'hint' }, `Only changes your page${name ? ', ' + name : ''}. The other parent's layout stays the same.`));
    menuEl.hidden = false;
    const rect = menuEl.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
  }
  function decorateCard(card) {
    const h = card.querySelector(':scope > .card-h');
    if (!h || h.querySelector('.grip')) return;
    const grip = el('button', { type: 'button', class: 'grip', 'aria-label': 'Drag to reorder. Press to move or hide.' }, '⠿');
    grip.addEventListener('pointerdown', (e) => startDrag(e, grip, card));
    h.insertBefore(grip, h.firstChild);
  }
  function startDrag(e, grip, card) {
    if (e.button && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const dash = document.getElementById('dash');
    const startY = e.clientY;
    let dragging = false;
    let placeholder = null;
    const move = (ev) => {
      if (!dragging) {
        if (Math.abs(ev.clientY - startY) < 8) return;
        dragging = true;
        card.classList.add('dragging');
        placeholder = el('div', { class: 'drop-slot' }, 'Drop here');
        card.after(placeholder);
      }
      const cards = [...dash.querySelectorAll(':scope > .card[data-sec]')].filter((n) => n !== card && !n.hidden);
      let before = null;
      for (const other of cards) {
        const r = other.getBoundingClientRect();
        if (ev.clientY < r.top + r.height / 2) { before = other; break; }
      }
      const tail = document.getElementById('add-section') || document.getElementById('hidden-box');
      if (before) dash.insertBefore(placeholder, before);
      else if (tail) dash.insertBefore(placeholder, tail);
      else dash.append(placeholder);
    };
    const up = async () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      if (!dragging) {
        const r = grip.getBoundingClientRect();
        openMenu(card, r.left, r.bottom);
        return;
      }
      card.classList.remove('dragging');
      if (placeholder && placeholder.parentElement) placeholder.replaceWith(card);
      try { await persistDomOrder(); } catch (err) { S.notice(err.message, true); }
    };
    try { grip.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  }
  async function persistDomOrder() {
    const nodes = [...document.querySelectorAll('#dash > .card[data-sec]')].filter((n) => !n.hidden);
    const order = [];
    const extraOrder = [];
    for (const n of nodes) {
      const id = n.dataset.sec;
      if (SECTIONS.includes(id)) order.push(id);
      else if (/^x[a-z0-9]{4,16}$/.test(id)) extraOrder.push(id);
    }
    const hidden = currentLayout().hidden.filter((id) => SECTIONS.includes(id));
    for (const id of SECTIONS) if (!order.includes(id) && !hidden.includes(id)) order.push(id);
    const saved = await S.api('family/layout', { method: 'PUT', body: { order, hidden } });
    bridge.setLayout(saved);
    const c = bridge.config ? bridge.config() : null;
    if (c && bridge.saveConfig) {
      const byId = new Map((c.extras || []).map((item) => [item.id, item]));
      const extras = extraOrder.map((id) => byId.get(id)).filter(Boolean);
      for (const item of c.extras || []) if (!extras.some((e) => e.id === item.id)) extras.push(item);
      const same = (c.extras || []).length === extras.length && extras.every((item, i) => c.extras[i] && c.extras[i].id === item.id);
      if (!same) await bridge.saveConfig({ extras });
    }
    applyLayout(bridge.layout());
    if (window.Site.famHub) window.Site.famHub.apply();
  }
  function setupMove() {
    captureOrder();
    ensureSlots();
    document.querySelectorAll('#dash > .card[data-sec]').forEach(decorateCard);
    let timer = null, sx = 0, sy = 0, card = null, suppress = false;
    const clear = () => { clearTimeout(timer); timer = null; };
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.grip, .btn, .undo-btn, a, input, textarea, select')) return;
      const h = e.target.closest('#dash > .card[data-sec] > .card-h');
      if (!h) return;
      card = h.parentElement; sx = e.clientX; sy = e.clientY;
      clear();
      timer = setTimeout(() => { timer = null; suppress = true; openMenu(card, sx, sy); }, 550);
    });
    document.addEventListener('pointermove', (e) => { if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) clear(); });
    document.addEventListener('pointerup', clear);
    document.addEventListener('pointercancel', clear);
    document.addEventListener('click', (e) => {
      if (!suppress) return;
      suppress = false; e.preventDefault(); e.stopPropagation();
    }, true);
    document.addEventListener('contextmenu', (e) => {
      const h = e.target.closest('#dash > .card[data-sec] > .card-h');
      if (!h) return;
      e.preventDefault();
      openMenu(h.parentElement, e.clientX, e.clientY);
    });
  }

  S.famUI = {
    speak,
    openFile: (file) => openFile(file),
    setup(b) { bridge = b; setupMove(); },
    renderLearn,
    renderSchool,
    renderLinks,
    attachments,
    applyLayout,
    paintUndo,
    toast,
    ensureSlots,
    decorateCard,
    wasJustAdded,
  };
})();
