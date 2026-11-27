/* Browser view of family.config.json. kidKey matches shared/config.mjs. */
(function () {
  'use strict';
  const cfg = window.FAMILY;
  if (!cfg || !Array.isArray(cfg.kids) || !cfg.kids.length) {
    throw new Error('family-config.js did not load. Run node scripts/sync-config.mjs');
  }
  const kids = cfg.kids;
  const parents = Array.isArray(cfg.parents) ? cfg.parents : [];
  const names = kids.map((k) => k.name);

  function kidKey(childText) {
    if (!childText) return 'both';
    const lower = names.map((n) => n.toLowerCase());
    const parts = String(childText).toLowerCase().split(/\s*(?:,|&|\+|\band\b)\s*/).filter(Boolean);
    if (parts.some((p) => p === 'both' || p === 'all' || p === 'everyone')) return 'both';
    if (lower.length && lower.every((n) => parts.includes(n))) return 'both';
    for (const p of parts) {
      const i = lower.indexOf(p);
      if (i >= 0) return String(i);
    }
    return '';
  }
  function kidCls(childText) {
    const k = kidKey(childText);
    return k ? ' k-' + k : '';
  }
  function look(key) {
    if (key === 'both' || key === '' || key == null) return { emoji: '👭', name: names.join(' & ') || 'Both' };
    const kid = kids[Number(key)];
    return kid ? { emoji: kid.emoji || '⭐', name: kid.name } : { emoji: '⭐', name: '' };
  }
  function childOptions() {
    return [...kids.map((k) => [k.name, (k.emoji ? k.emoji + ' ' : '') + k.name]), ['Both', 'Both']];
  }
  function knownNames() {
    return [...names, 'Both'];
  }
  function parentOf(value) {
    const s = String(value || '').trim().toLowerCase();
    if (!s) return null;
    return parents.find((p) => p.email.toLowerCase() === s || p.name.toLowerCase() === s) || null;
  }
  function authorOf(by) {
    if (!by || !String(by).trim()) return null;
    const parent = parentOf(by);
    if (parent) return { initial: parent.initial || parent.name.charAt(0).toUpperCase(), name: parent.name };
    const local = String(by).split('@')[0].trim();
    if (!local || local.toLowerCase() === 'seed') return null;
    return { initial: local.charAt(0).toUpperCase(), name: local };
  }
  function readers() {
    return [['', 'On their own'], ...parents.map((p) => [p.initial || p.name.slice(0, 2).toUpperCase(), p.name + (p.initial ? ' (' + p.initial + ')' : '')])];
  }
  function applyTheme() {
    const root = document.body;
    kids.forEach((k, i) => {
      if (k.color) root.style.setProperty('--kid-' + i, k.color);
      if (k.ink) root.style.setProperty('--kid-' + i + '-ink', k.ink);
    });
    if (cfg.features && cfg.features.parentChatWall === false) {
      const fab = document.getElementById('chat-fab');
      const panel = document.getElementById('chat-panel');
      if (fab) fab.hidden = true;
      if (panel) panel.hidden = true;
    }
  }
  function paintLegend() {
    const row = document.getElementById('legend');
    if (!row) return;
    row.querySelectorAll('.kidkey').forEach((n) => n.remove());
    kids.forEach((k, i) => {
      const s = document.createElement('span');
      s.className = 'kidkey k-' + i;
      s.textContent = k.name;
      row.append(s);
    });
    const both = document.createElement('span');
    both.className = 'kidkey k-both';
    both.textContent = 'Both';
    row.append(both);
  }

  window.Hub = {
    cfg,
    kids,
    parents,
    names,
    kidKey,
    kidCls,
    look,
    childOptions,
    knownNames,
    parentOf,
    authorOf,
    readers,
    applyTheme,
    paintLegend,
    timezone: cfg.timezone || 'Europe/London',
    title: cfg.title || 'Family hub',
    hubTitle: cfg.hubTitle || cfg.title || 'Family hub',
    school: cfg.school || '',
    siteName: cfg.siteName || '',
    chatOn: !(cfg.features && cfg.features.parentChatWall === false),
    meEmail: '',
    meName: '',
  };
  applyTheme();
  paintLegend();
})();
