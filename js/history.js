(() => {
  'use strict';
  const state = { entries: [], filter: 'all', date: '', search: '', error: '' };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

  function heading(day) {
    if (day === daysAgo(0)) return 'Today';
    if (day === daysAgo(1)) return 'Yesterday';
    return new Date(day + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  // Saved messages contain dates like 2026-12-23; show them as "23 Dec".
  const readable = text => String(text ?? '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,
    (m) => { const d = new Date(m + 'T12:00:00'); return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m ? m : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }); });
  function kind(text) {
    if (/\b(deleted|removed|cleared)\b/i.test(text)) return ['del', '−'];
    if (/\b(updated|renamed|edited|changed)\b/i.test(text)) return ['edit', '✎'];
    if (/\b(added|created|saved)\b/i.test(text)) return ['add', '+'];
    return ['other', '•'];
  }

  function listHtml() {
    const warning = state.error
      ? '<p class="hx-empty" role="status">Could not sync activity history. Showing saved entries from this device.</p>'
      : '';
    const q = state.search.trim().toLowerCase();
    const wanted = state.filter === 'today' ? daysAgo(0) : state.filter === 'yesterday' ? daysAgo(1) : state.filter === 'date' ? state.date : '';
    const groups = new Map();
    for (const entry of state.entries) {
      const when = new Date(entry.created_at);
      if (Number.isNaN(when.getTime())) continue;
      const day = iso(when), text = readable(entry.message);
      if (wanted && day !== wanted) continue;
      if (q && !text.toLowerCase().includes(q)) continue;
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push({ text, time: when.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) });
    }
    if (!groups.size) return warning + '<p class="hx-empty">Nothing to show for this choice.</p>';
    return warning + [...groups].sort((a, b) => b[0].localeCompare(a[0])).map(([day, rows]) => `<section class="hx-group">
      <header><h3>${esc(heading(day))}</h3><span>${rows.length}</span></header>
      ${rows.map(r => { const [cls, mark] = kind(r.text); return `<div class="hx-row"><i class="hx-${cls}">${mark}</i><p>${esc(r.text)}</p><time>${esc(r.time)}</time></div>`; }).join('')}
    </section>`).join('');
  }

  function draw(root) {
    const chip = (id, label) => `<button type="button" data-hx="${id}" aria-pressed="${state.filter === id}">${label}</button>`;
    if (!window.UI.setHTML(root, `<div class="hx">
      <div class="hx-chips">${chip('all', 'All')}${chip('today', 'Today')}${chip('yesterday', 'Yesterday')}
        <label class="${state.filter === 'date' ? 'is-on' : ''}"><span class="hx-date-label">${state.date ? esc(state.date) : 'Any date'}</span><input type="date" data-hx-date aria-label="Pick a date" value="${esc(state.date)}" max="${daysAgo(0)}"></label></div>
      <input type="search" class="hx-search" autocomplete="off" enterkeyhint="search" placeholder="Search activity" aria-label="Search activity" value="${esc(state.search)}">
      <div data-hx-list>${listHtml()}</div></div>`)) return;
    root.querySelectorAll('[data-hx]').forEach(b => b.addEventListener('click', () => { state.filter = b.dataset.hx; state.date = ''; draw(root); }));
    root.querySelector('[data-hx-date]').addEventListener('change', e => { state.date = e.target.value; state.filter = state.date ? 'date' : 'all'; draw(root); });
    root.querySelector('.hx-search').addEventListener('input', e => { state.search = e.target.value; root.querySelector('[data-hx-list]').innerHTML = listHtml(); });
  }

  let renderSeq = 0;
  async function render() {
    const root = document.getElementById('view-history');
    if (!root) return;
    const seq = ++renderSeq;
    const entries = await window.DB.listHistory();
    if (seq !== renderSeq) return;
    state.entries = Array.isArray(entries) ? entries : [];
    state.error = window.DB.lastHistorySyncError || '';
    draw(root);
  }

  window.HistoryView = { render };
})();
