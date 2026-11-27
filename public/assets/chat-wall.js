/* Parent chat wall. Plain text, sender name from the signed-in parent, delete only your own messages. */
(function () {
  'use strict';
  const S = window.Site, el = S.el;

  S.wall = function (opts) {
    const mount = document.getElementById(opts.mount);
    if (!mount) return { refresh() {}, scrollToEnd() {}, focus() {} };
    const MAX = 2000;
    const me = String(opts.me || '').toLowerCase();
    const timeZone = opts.timeZone || 'UTC';
    let lastId = 0, timer = null, busy = false;
    const seen = new Set();

    const list = el('div', { class: 'chat-list', role: 'log', 'aria-live': 'polite', 'aria-label': 'Parent chat', tabindex: '0' },
      el('p', { class: 'empty' }, '…'));
    const ta = el('textarea', { class: 'chat-input', rows: 2, maxlength: String(MAX), placeholder: 'Message the other parent…', 'aria-label': 'Message', autocomplete: 'off' });
    const sendBtn = el('button', { class: 'btn primary', type: 'submit' }, 'Send');
    const err = el('p', { class: 'form-error m-0', role: 'alert' });
    const form = el('form', { class: 'chat-form', novalidate: true }, ta, sendBtn);
    mount.replaceChildren(list, form, el('div', { class: 'chat-foot' }, el('span', { class: 'faint small' }, 'Only the two of you. You can delete your own messages.')), err);

    const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const fmtTime = (iso) => {
      const d = new Date(iso);
      const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(d);
      if (dayKey(d) === dayKey(new Date())) return time;
      const day = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' }).format(d);
      return day + ', ' + time;
    };

    function bubble(m) {
      const mine = !!m.mine || (me && String(m.sender_email || '').toLowerCase() === me);
      const node = el('div', { class: 'msg' + (mine ? ' mine' : ''), 'data-id': String(m.id) },
        el('div', { class: 'msg-meta' }, el('strong', null, m.sender_name || 'Parent'), ' ',
          el('time', { datetime: m.created_at }, fmtTime(m.created_at))),
        el('div', { class: 'msg-text' }, S.links(m.body)));
      if (mine) {
        node.append(el('button', { type: 'button', class: 'wall-del', onclick: () => remove(m.id, node) }, 'Delete'));
      }
      return node;
    }

    async function remove(id, node) {
      if (!confirm('Delete this message?')) return;
      try {
        await S.api('family/wall/' + id, { method: 'DELETE' });
        node.remove();
        seen.delete(id);
        if (!list.children.length) list.replaceChildren(el('p', { class: 'empty' }, 'No messages yet. Say hello.'));
        err.textContent = '';
      } catch (e) { err.textContent = e.message; }
    }

    function append(items, forceScroll) {
      const fresh = items.filter((m) => !seen.has(m.id));
      if (typeof opts.onMessages === 'function') opts.onMessages(fresh);
      if (!fresh.length) {
        if (!seen.size) list.replaceChildren(el('p', { class: 'empty' }, 'No messages yet. Say hello.'));
        return;
      }
      const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      if (!seen.size) list.replaceChildren();
      for (const m of fresh) { seen.add(m.id); list.append(bubble(m)); lastId = Math.max(lastId, m.id); }
      if (forceScroll || nearBottom) list.scrollTop = list.scrollHeight;
    }

    async function refresh(initial) {
      if (busy) return;
      busy = true;
      try {
        const d = await S.api('family/wall?' + (initial ? 'limit=200' : 'after_id=' + lastId + '&limit=200'));
        append(d.items || [], initial);
        err.textContent = '';
      } catch (e) {
        err.textContent = e.message;
        if (e.status === 401 || e.status === 404) stop();
      } finally { busy = false; }
    }

    async function send() {
      const body = ta.value.trim();
      if (!body) return;
      if (body.length > MAX) { err.textContent = 'That message is too long (max 2,000 characters).'; return; }
      sendBtn.disabled = true;
      err.textContent = '';
      try {
        const m = await S.api('family/wall', { method: 'POST', body: { body } });
        ta.value = '';
        append([m], true);
      } catch (e) { err.textContent = e.message; }
      finally { sendBtn.disabled = false; ta.focus(); }
    }

    form.addEventListener('submit', (ev) => { ev.preventDefault(); send(); });
    ta.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); }
    });
    function start() { if (!timer) timer = setInterval(() => refresh(false), 15000); }
    function stop() { clearInterval(timer); timer = null; }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { refresh(false); start(); } else stop();
    });
    refresh(true).then(() => { if (document.visibilityState === 'visible') start(); });
    return { refresh, scrollToEnd: () => { list.scrollTop = list.scrollHeight; }, focus: () => ta.focus() };
  };
})();
