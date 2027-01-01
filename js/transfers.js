// Every export and import, run from the "Export & import" section of the header menu.
(() => {
  const busy = new Set();
  const row = (name) => document.querySelector(`[data-transfer="${name}"]`);

  // The status slot has a fixed size, so changing state never moves the menu.
  function setState(name, state) {
    const button = row(name);
    if (!button) return;
    button.dataset.state = state;
    button.setAttribute('aria-busy', String(state === 'busy'));
    button.querySelector('.transfer-status').textContent = { done: '✓', error: '!' }[state] || '';
  }

  function toast(message) {
    document.querySelector('.app-toast')?.remove();
    const el = Object.assign(document.createElement('div'), { className: 'app-toast', textContent: message });
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function download(filename, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Each returns a success message, or '' when there was nothing to do.
  const roster = async (format) => {
    const rows = await window.DB.listShifts();
    if (!rows.length) { window.UI.notify('There are no roster entries to export.'); return ''; }
    if (format === 'ics') window.PayUtils.exportICS(rows); else window.PayUtils.exportCSV(rows, 'our-roster.csv');
    return `Exported ${rows.length} roster ${rows.length === 1 ? 'entry' : 'entries'}.`;
  };
  const ACTIONS = {
    'roster-ics': () => roster('ics'),
    'roster-csv': () => roster('csv'),
    'pay-csv': async () => {
      const now = new Date();
      const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const label = now.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
      const rows = (await window.DB.listShifts()).filter((r) => String(r.date || '').startsWith(prefix));
      if (!rows.length) { window.UI.notify(`There are no shifts in ${label} to export.`); return ''; }
      window.PayUtils.exportCSV(rows, `our-pay-${prefix}.csv`);
      return `Exported pay for ${label}.`;
    },
    backup: async () => {
      const data = await window.DB.exportHousehold();
      download(`household-data-${new Date().toLocaleDateString('en-CA')}.json`, 'application/json', JSON.stringify(data, null, 2));
      return 'Household data exported.';
    },
    accounts: async () => { if (!window.AdminView.exportAccounts()) { window.UI.notify('Open Admin first so the account list can load.'); return ''; } return 'Account list exported.'; }
  };

  async function run(name, action) {
    if (busy.has(name)) return;
    busy.add(name);
    setState(name, 'busy');
    try {
      const message = await action();
      setState(name, message ? 'done' : 'idle');
      if (message) toast(message);
    } catch (error) {
      setState(name, 'error');
      window.UI.notify(error?.message || 'That did not work. Please try again.');
    } finally {
      busy.delete(name);
    }
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-transfer]');
    if (!button) return;
    const name = button.dataset.transfer;
    // The file picker must open inside the tap itself, or iOS blocks it.
    if (name === 'import') { if (!busy.has(name)) document.getElementById('transfer-file')?.click(); return; }
    run(name, ACTIONS[name]);
  });

  document.addEventListener('change', (e) => {
    if (e.target.id !== 'transfer-file') return;
    const input = e.target, file = input.files?.[0];
    input.value = '';
    if (file) run('import', async () => { await window.RosterView.importCalendar({ files: [file], value: '' }); return ''; });
  });

  // ---------- Easy export: pick sections, ONE file ----------
  const SECTIONS = [['bills', 'Bills'], ['shifts', 'Shifts'], ['pay', 'Pay'], ['shop', 'Shop'],
    ['reminders', 'Reminders'], ['life', 'Life'], ['game', 'Game'], ['food', 'Food'], ['settings', 'Settings']];
  const cell = v => '"' + String(v ?? '').replace(/^([=+@\t\r])/, "'$1").replace(/^-([^\d.])/, "'-$1").replace(/"/g, '""') + '"';
  const inRange = (date, from, to) => { const d = String(date || '').slice(0, 10);
    return (!from || d >= from) && (!to || d <= to); };
  function rowsOf(list, fields, from, to, dateKey) {
    return (list || []).filter(r => !dateKey || inRange(r[dateKey], from, to))
      .map(r => fields.map(f => typeof f === 'function' ? f(r) : r[f])); }
  function flatRows(obj, skip = []) { // generic life/settings objects -> Section,Item,Detail rows
    const out = [];
    for (const [k, v] of Object.entries(obj || {})) {
      if (skip.includes(k) || v == null || v === '' || v === false) continue;
      if (Array.isArray(v)) v.forEach((item, i) => out.push([k, i + 1,
        typeof item === 'object' ? Object.entries(item).map(([a, b]) => `${a}: ${typeof b === 'object' ? JSON.stringify(b) : b}`).join(' · ') : item]));
      else if (typeof v === 'object') { const e = Object.entries(v);
        if (e.length) e.forEach(([a, b]) => out.push([k, a, typeof b === 'object' ? JSON.stringify(b) : b])); }
      else out.push([k, '', v]); }
    return out; }
  function sectionRows(id, data, from, to) {
    const h = data.household || {}, life = data.life || {};
    switch (id) {
      case 'bills': return { head: ['Type', 'Name', 'Amount', 'Date / next due', 'Category', 'Cycle', 'Notes'],
        rows: [...rowsOf(h.expenses, [() => 'Everyday', 'description', 'amount', 'spent_on', 'category', () => '', 'notes'], from, to, 'spent_on'),
          ...rowsOf(h.recurring_expenses, [r => r.kind || 'Regular', 'description', 'amount', 'next_due', 'category', 'billing_cycle', 'notes'], from, to, 'next_due')] };
      case 'shifts': return { head: ['Date', 'Person', 'Company', 'Start', 'End', 'Type', 'Notes'],
        rows: rowsOf(h.shifts, ['shift_date', 'person', 'company', 'start_time', 'end_time', 'entry_type', 'notes'], from, to, 'shift_date') };
      case 'pay': return { head: ['Date', 'Person', 'Company', 'Start', 'End', 'Hours', 'Rate', 'Est. pay'],
        rows: (h.shifts || []).filter(s => (s.entry_type || 'Shift') === 'Shift' && inRange(s.shift_date, from, to)).map(s => {
          const hrs = window.PayUtils?.durationHours(s.start_time, s.end_time) || 0;
          const rate = window.DB?.getRateForCompany?.(s.company, window.PayUtils?.getDayType(s.shift_date)) || 0;
          return [s.shift_date, s.person, s.company, s.start_time, s.end_time, hrs.toFixed(2), rate ? rate.toFixed(2) : '', rate ? (hrs * rate).toFixed(2) : '']; }) };
      case 'shop': return { head: ['Item', 'Done', 'Added by'],
        rows: rowsOf(h.shopping, ['name', r => r.checked ? 'Yes' : 'No', r => r.added_by || r.person || '']) };
      case 'reminders': return { head: ['Title', 'When', 'For', 'Notes'],
        rows: rowsOf(h.reminders, ['title', r => String(r.remind_at || '').replace('T', ' ').slice(0, 16), r => r.person || r.for_person || '', 'description'], from, to, 'remind_at') };
      case 'life': return { head: ['Section', 'Item', 'Detail'],
        rows: flatRows(life, ['duel', 'open', 'taps', 'pendingSync', 'syncAt']) };
      case 'game': return { head: ['Day', 'Mode', 'Players', 'Answers'],
        rows: rowsOf(life.duel?.games, ['day', 'mode', r => (r.players || []).join(' + '),
          r => Object.entries(r.answers || {}).map(([n, a]) => `${n}: ${(a || []).join('/')}`).join(' · ')], from, to, 'day') };
      case 'food': return { head: ['Date', 'Meal', 'Food', 'kcal', 'Protein', 'Carbs', 'Fat'],
        rows: rowsOf(data.food, ['date', 'meal', r => r.description || r.name, 'kcal', 'protein', 'carbs', 'fat'], from, to, 'date') };
      case 'settings': return { head: ['Section', 'Item', 'Detail'], rows: flatRows(data.settings) };
      default: return { head: [], rows: [] }; } }
  function buildCSV(data, selected, from = '', to = '') {
    const lines = [['couple-pwa export', new Date().toLocaleDateString('en-CA')],
      ...(from || to ? [['Dates', `${from || '…'} to ${to || '…'}`]] : []), []];
    for (const [id, label] of SECTIONS) {
      if (!selected.includes(id)) continue;
      const { head, rows } = sectionRows(id, data, from, to);
      lines.push([label.toUpperCase()], head, ...rows, []); }
    return '﻿' + lines.map(r => r.map(cell).join(',')).join('\r\n'); }
  function buildJSON(data, selected, from = '', to = '') {
    const h = data.household || {}, out = { app: 'couple-pwa', version: 1,
      exported_at: new Date().toISOString(), sections: selected, household: {} };
    const keep = (rows, key) => (rows || []).filter(r => inRange(r[key], from, to));
    if (selected.includes('bills')) { out.household.expenses = keep(h.expenses, 'spent_on');
      out.household.recurring_expenses = keep(h.recurring_expenses, 'next_due'); }
    if (selected.includes('shifts') || selected.includes('pay')) out.household.shifts = keep(h.shifts, 'shift_date');
    if (selected.includes('shop')) out.household.shopping = h.shopping || [];
    if (selected.includes('reminders')) out.household.reminders = keep(h.reminders, 'remind_at');
    if (selected.includes('life') || selected.includes('game')) out.life = data.life || {};
    if (selected.includes('food')) out.food = keep(data.food, 'date');
    if (selected.includes('settings')) out.prefs = data.settings?.prefs || {};
    return JSON.stringify(out, null, 2); }
  function counts(data) { const c = {};
    for (const [id] of SECTIONS) c[id] = sectionRows(id, data, '', '').rows.length; return c; }
  async function gather() {
    const household = await window.DB.exportHousehold().catch(() => ({}));
    const food = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
      const m = /^food_log_.+_(\d{4}-\d{2}-\d{2})$/.exec(k || ''); if (!m) continue;
      (JSON.parse(localStorage.getItem(k) || '[]') || []).forEach(e => food.push({ date: m[1], ...e })); } } catch (_) {}
    const settings = {};
    try { settings.prefs = JSON.parse(localStorage.getItem('rd_premium_v1') || '{}');
      settings.theme = localStorage.getItem('couple_pwa_palette_v2') || '';
      settings.dark = localStorage.getItem('couple_pwa_theme') || ''; } catch (_) {}
    return { household, life: window.LifeView?.load?.() || {}, food, settings }; }
  function closeExport() { const d = document.querySelector('.rd-export'), s = document.querySelector('.rd-scrim');
    if (!d) { s?.remove(); return; }
    if (window.UI?.spatialClose) window.UI.spatialClose(d, () => { d.remove(); s?.remove(); });
    else { d.remove(); s?.remove(); } }
  async function openExport() {
    closeExport();
    const scrim = document.createElement('div'); scrim.className = 'rd-scrim'; scrim.onclick = closeExport;
    const d = document.createElement('section'); d.className = 'rd-sheet rd-export';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Export');
    d.innerHTML = `<button type="button" class="rd-close" aria-label="Close">×</button><h2>Export</h2><p>Pick what. One file.</p><p class="rd-set-status" role="status">Loading…</p>`;
    document.body.append(scrim, d); // .rd-sheet grows from the tapped Export row (object-expand)
    const data = await gather(); if (!d.isConnected) return;
    const c = counts(data);
    d.innerHTML = `<button type="button" class="rd-close" aria-label="Close">×</button><h2>Export</h2><p>Pick what. One file.</p>
      <label class="rd-set-row"><span><strong>All</strong></span>
        <input type="checkbox" data-ex-all checked></label>
      <div class="rd-set-list">${SECTIONS.map(([id, label]) =>
        `<label class="rd-set-row"><span>${label} <small>${c[id]}</small></span>
          <input type="checkbox" data-ex="${id}" checked></label>`).join('')}</div>
      <div class="rd-set-row"><span>Dates <small>optional</small></span>
        <span class="rd-ex-dates"><input type="date" data-ex-from aria-label="From date">
        <input type="date" data-ex-to aria-label="To date"></span></div>
      <div class="rd-set-row"><span>Format</span><div class="rd-seg" role="group" aria-label="Format">
        <button type="button" data-ex-fmt="csv" aria-pressed="true">Excel (CSV)</button>
        <button type="button" data-ex-fmt="json" aria-pressed="false">Backup (JSON)</button></div></div>
      <div class="rd-ex-actions"><button type="button" class="btn-primary" data-ex-download>Download</button>
        <button type="button" class="btn-ghost" data-ex-share>Share</button></div>
      <p class="rd-set-status" role="status"></p>`;
    const status = d.querySelector('.rd-set-status');
    const boxes = [...d.querySelectorAll('[data-ex]')], all = d.querySelector('[data-ex-all]');
    let fmt = 'csv';
    const selected = () => boxes.filter(b => b.checked).map(b => b.dataset.ex);
    const syncAll = () => { all.checked = boxes.every(b => b.checked);
      all.indeterminate = !all.checked && boxes.some(b => b.checked); };
    all.onchange = () => { boxes.forEach(b => b.checked = all.checked); syncAll(); };
    boxes.forEach(b => b.onchange = syncAll);
    d.querySelectorAll('[data-ex-fmt]').forEach(b => b.onclick = () => { fmt = b.dataset.exFmt;
      d.querySelectorAll('[data-ex-fmt]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    const makeFile = () => {
      const sel = selected(); if (!sel.length) { status.textContent = 'Pick at least one.'; return null; }
      const from = d.querySelector('[data-ex-from]').value, to = d.querySelector('[data-ex-to]').value;
      if (from && to && from > to) { status.textContent = 'From date is after To date.'; return null; }
      const day = new Date().toLocaleDateString('en-CA');
      return fmt === 'csv'
        ? { name: `couple-pwa-${day}.csv`, type: 'text/csv;charset=utf-8', body: buildCSV(data, sel, from, to) }
        : { name: `couple-pwa-backup-${day}.json`, type: 'application/json', body: buildJSON(data, sel, from, to) }; };
    d.querySelector('[data-ex-download]').onclick = () => { const f = makeFile(); if (!f) return;
      download(f.name, f.type, f.body); status.textContent = 'Saved one file ✓'; };
    d.querySelector('[data-ex-share]').onclick = async () => { const f = makeFile(); if (!f) return;
      const file = new File([f.body], f.name, { type: f.type });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'couple-pwa export' }); status.textContent = 'Shared ✓'; }
        catch (e) { if (e?.name !== 'AbortError') status.textContent = 'Share failed — use Download.'; } }
      else { download(f.name, f.type, f.body); status.textContent = 'Saved one file ✓'; } };
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-open-export]')) { const menu=e.target.closest('.header-more-menu'); if(menu)menu.open=false; openExport(); } });
  window.ExportView = { open: openExport, buildCSV, buildJSON, counts, SECTIONS };
})();
