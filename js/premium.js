/* v257 Usuals date selection; v213 premium: sync, undo, usuals, safe-to-spend, activity, text size,
   backup/restore, hide sections. Systematic, few words, one place: More. */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => window.Region?.money ? window.Region.money(v) : '$' + Number(v || 0).toFixed(2);
  const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

  // ---------- pure helpers (tested) ----------
  function safeToSpend({ income = 0, spentSince = 0, billsDue = 0, payday = '', now = today() } = {}) {
    const daysLeft = payday ? Math.max(1, daysBetween(now, payday) + 1) : 14;
    const safe = Math.round((Number(income) - Number(spentSince) - Number(billsDue)) * 100) / 100;
    return { safe, perDay: Math.round(safe / daysLeft * 100) / 100, daysLeft, ok: safe >= 0 };
  }
  function median(nums) { const a = [...nums].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; }
  const isMine = r => { const me=window.DB?.currentPersonName||'', uid=window.DB?.currentUser?.id;
    const who=String(r?.person||r?.paid_by||'').trim();return (!me&&!uid)||(uid&&r?.owner_id===uid)||(!who&&!r?.owner_id)||(me&&who.toLowerCase()===me.trim().toLowerCase()); };
  function usuals(expenses = [], shifts = [], shopCounts = {}) {
    const byName = {};
    (expenses || []).filter(isMine).forEach(e => { const k = String(e.description || '').trim(); if (!k || e.is_settlement) return;
      (byName[k.toLowerCase()] ||= { name: k, category: e.category || 'General', amounts: [], count: 0 });
      byName[k.toLowerCase()].amounts.push(Number(e.amount) || 0); byName[k.toLowerCase()].count++; });
    const ex = Object.values(byName).filter(x => x.count >= 2).sort((a, b) => b.count - a.count).slice(0, 3)
      .map(x => ({ kind: 'expense', label: x.name, sub: money(median(x.amounts)), name: x.name, category: x.category, amount: median(x.amounts), count: x.count }));
    const byShift = {};
    (shifts || []).filter(s => isMine(s) && (s.entry_type || 'Shift') === 'Shift' && s.company).forEach(s => {
      const k = [s.company, s.start_time, s.end_time].join('|');
      (byShift[k] ||= { company: s.company, start: s.start_time, end: s.end_time, count: 0 }); byShift[k].count++; });
    const sh = Object.values(byShift).sort((a, b) => b.count - a.count).slice(0, 2)
      .map(x => ({ kind: 'shift', label: x.company, sub: `${x.start || ''}–${x.end || ''}`, ...x }));
    const shop = Object.entries(shopCounts || {}).sort((a, b) => b[1] - a[1]).slice(0, 2)
      .map(([name, count]) => ({ kind: 'shop', label: name, sub: 'Shop', name, count }));
    return [...ex, ...shop, ...sh].slice(0, 6);
  }

  // v257: a shift Usual is a template, not an instant save. Tapping it
  // opens a multi-date calendar prefilled with company/time; only the
  // dates the user confirms are saved, Cancel saves nothing.
  function usualDateCells(monthIso, selected = [], todayIso = today(), existing = []) {
    const base = new Date(String(monthIso || todayIso).slice(0, 7) + '-01T12:00:00');
    const first = new Date(base.getFullYear(), base.getMonth(), 1, 12);
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const start = new Date(first); start.setDate(first.getDate() - lead);
    const picked = new Set(selected || []), taken = new Set(existing || []);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const date = iso(d);
      return { date, day: d.getDate(), inMonth: d.getMonth() === base.getMonth(),
        selected: picked.has(date), today: date === todayIso, existing: taken.has(date) };
    });
  }
  function toggleUsualDate(selected, date) {
    const out = new Set(selected || []);
    if (out.has(date)) out.delete(date); else if (date) out.add(date);
    return [...out].sort();
  }
  const fmtDay = d => new Date(d + 'T12:00:00')
    .toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  function usualSummary(u, selected = []) {
    const dates = [...(selected || [])].sort();
    const when = dates.length ? dates.map(fmtDay).join(', ') : 'No dates selected';
    return `${u?.company || ''} · ${u?.start || ''}–${u?.end || ''} · ${when}`;
  }
  function defaultsFrom(expenses = [], shifts = []) {
    const last = (expenses || []).filter(isMine)[0] || {};
    const byDesc = {};
    (expenses || []).filter(isMine).forEach(e => { const k = String(e.description || '').trim().toLowerCase();
      if (k) (byDesc[k] ||= []).push(Number(e.amount) || 0); });
    const amounts = {}; Object.entries(byDesc).forEach(([k, v]) => { amounts[k] = median(v); });
    const mine = (shifts || []).filter(s => isMine(s) && (s.entry_type || 'Shift') === 'Shift' && s.company);
    const byDate=[...mine].sort((a,b)=>String(a.shift_date||'').localeCompare(String(b.shift_date||'')));
    const company = byDate.slice(-1)[0]?.company || '';
    const usualShift = mine.filter(s => s.company === company).slice(-1)[0] || {};
    return { category: last.category || '', amounts, company, start: usualShift.start_time || '', end: usualShift.end_time || '' };
  }
  function luminance(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return null;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrastRatio(a, b) { const x = luminance(a), y = luminance(b);
    if (x === null || y === null) return 0;
    return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 100) / 100; }
  function validateBackup(data) {
    if (!data || typeof data !== 'object') return { ok: false, error: 'Not a backup file.' };
    if (data.app !== 'couple-pwa' || !data.household || typeof data.household !== 'object')
      return { ok: false, error: 'Not a couple-pwa backup.' };
    const counts = {}; ['shifts', 'expenses', 'recurring_expenses', 'shopping', 'reminders']
      .forEach(k => { counts[k] = Array.isArray(data.household[k]) ? data.household[k].length : 0; });
    return { ok: true, counts, hasLife: Boolean(data.life && typeof data.life === 'object') };
  }
  function friendlyMsg(msg) {
    return String(msg || '').replace(/\bOther:\s*/i, '')
      .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) =>
        new Date(+y, +mo - 1, +d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }))
      .trim();
  }
  function localIncome() {
    try {
      const uid = String(window.DB?.currentUser?.id || '');
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.endsWith('_my_income') && (!uid || k.includes(uid))) {
          const v = JSON.parse(localStorage.getItem(k) || 'null');
          if (v && Number(v.amount) > 0) return { user_id: uid, amount: Number(v.amount), anchor_date: v.anchor_date || '' };
        }
      }
    } catch (_) {}
    return null;
  }
  function partnerActivity(history = [], myName = '', limit = 3) {
    const me = String(myName || '').trim().toLowerCase();
    return (history || []).filter(h => { const msg = String(h.message || '');
      return msg && !(me && msg.toLowerCase().startsWith(me + ' ')); }).slice(0, limit);
  }

  // ---------- prefs (local first, synced via app_settings, silent fallback) ----------
  const PREF_KEY = 'rd_premium_v1';
  const blankPrefs = () => ({ text: 'normal', contrast: false, hidden: {}, shopCounts: {}, activitySeen: '', defaults: null });
  function prefs() { try { return { ...blankPrefs(), ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch (_) { return blankPrefs(); } }
  let prefsTimer = null;
  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (_) {}
    clearTimeout(prefsTimer);
    prefsTimer = setTimeout(() => { window.DB?.syncSetting?.('premium_prefs', p).catch(() => {}); }, 800);
  }
  function pullPrefs() {
    try {
      const key = `couple_pwa_${window.DB?.currentUser?.id || 'guest'}_${window.DB?.currentHouseholdId || 'unassigned'}_premium_prefs`;
      const remote = JSON.parse(localStorage.getItem(key) || 'null');
      if (remote && typeof remote === 'object') { localStorage.setItem(PREF_KEY, JSON.stringify({ ...blankPrefs(), ...remote })); applyPrefs(); }
    } catch (_) {}
  }
  function applyPrefs() {
    const p = prefs();
    document.documentElement.dataset.textSize = p.text || 'normal';
    document.documentElement.classList.toggle('rd-contrast', Boolean(p.contrast));
  }

  // ---------- 2. Undo (10 seconds) ----------
  let undoTimer = null, suppressUndo = false;
  function undo(label, fn) {
    document.querySelector('.rd-undo')?.remove(); clearTimeout(undoTimer);
    const bar = document.createElement('div'); bar.className = 'rd-undo'; bar.setAttribute('role', 'status');
    const text = document.createElement('span'); text.textContent = label;
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Undo';
    btn.onclick = async () => { clearTimeout(undoTimer); bar.remove(); suppressUndo = true;
      try { await fn(); window.UI?.notify?.('Undone.'); refreshAll(); }
      catch (err) { window.UI?.notify?.('Could not undo: ' + (err.message || err)); } finally { suppressUndo = false; } };
    bar.append(text, btn); document.body.append(bar);
    undoTimer = setTimeout(() => bar.remove(), 10000);
  }
  // v228 perf: visible page only, and no household:changed dispatch —
  // that event re-entered our own observer, cleared the data cache and
  // refetched 7 tables after every undo/usual tap.
  function refreshAll() {
    dataCache = null; homeSig = '';
    const visible = document.querySelector('.tab-view:not(.hidden)')?.id?.replace('view-', '');
    const views = { home: () => window.HomeView?.refresh?.(), expenses: () => window.ExpensesView?.render?.(),
      shopping: () => window.ShoppingView?.render?.(), reminders: () => window.RemindersView?.render?.(),
      roster: () => window.RosterView?.render?.() };
    try { (views[visible] || views.home)?.(); } catch (_) {}
    apply();
  }
  const cacheRows = name => { try {
    const key = `couple_pwa_${window.DB?.currentUser?.id || 'guest'}_${window.DB?.currentHouseholdId || 'unassigned'}_${name}`;
    const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : [];
  } catch (_) { return []; } };
  function wrapDeletes() {
    const DB = window.DB; if (!DB || DB.__premiumWrapped) return; DB.__premiumWrapped = true;
    const wrap = (method, snapshot, restore, label) => {
      const orig = DB[method]?.bind(DB); if (!orig) return;
      DB[method] = async (...args) => { const snap = snapshot(...args); const out = await orig(...args);
        if (snap && !suppressUndo) undo(label(snap), () => restore(snap)); return out; };
    };
    wrap('deleteExpense', id => cacheRows('expenses').find(x => String(x.id) === String(id)),
      r => DB.saveExpense({ description: r.description, amount: r.amount, spent_on: r.spent_on, category: r.category, notes: r.notes || '', split_between: r.split_between }),
      r => `Deleted ${r.description}`);
    wrap('deleteShopping', id => cacheRows('shopping').find(x => String(x.id) === String(id)),
      r => DB.addShopping(r.name), r => `Deleted ${r.name}`);
    wrap('deleteReminder', id => cacheRows('reminders').find(x => String(x.id) === String(id)),
      r => DB.saveReminder({ title: r.title, description: r.description || '', remind_at: r.remind_at }), r => `Deleted ${r.title}`);
    wrap('deleteShift', arg => { const id = typeof arg === 'object' ? arg.id : arg;
        return cacheRows('shifts').find(x => String(x.id) === String(id)) || (typeof arg === 'object' ? arg : null); },
      r => DB.addShift({ shift_date: r.shift_date, company: r.company, label: r.label, start_time: r.start_time, end_time: r.end_time, entry_type: r.entry_type || 'Shift', color: r.color }),
      r => `Deleted ${r.company || r.label || 'entry'}`);
    wrap('deleteRecurring', id => cacheRows('recurring').find(x => String(x.id) === String(id)),
      r => DB.addRecurring({ description: r.description, category: r.category, amount: r.amount, next_due: r.next_due,
        anchor_date: r.anchor_date || r.next_due, billing_cycle: r.billing_cycle, amount_type: r.amount_type,
        kind: r.kind, total_amount: r.total_amount, payments_total: r.payments_total, payments_made: r.payments_made,
        covered_amount: r.covered_amount || 0, split_between: r.split_between }),
      r => `Removed ${r.description}`);
    const origPay = DB.markRecurringPaid?.bind(DB);
    if (origPay) DB.markRecurringPaid = async (item, actual) => {
      const out = await origPay(item, actual);
      if (!out?.queued && !suppressUndo) undo(`Marked ${item.description} paid`, async () => {
        await DB.updateRecurring(item.id, { next_due: item.next_due, anchor_date: item.anchor_date || item.next_due,
          kind: item.kind, total_amount: item.total_amount, amount: item.amount,
          payments_made: item.payments_made || 0 });
        if (item.covered_amount) await DB.setRecurringCovered(item.id, item.covered_amount, item.amount);
        const rows = await DB.listExpenses().catch(() => []);
        const made = rows.find(e => e.recurring_id === item.id && e.description === item.description && e.spent_on === item.next_due
          && /marked paid|Installment/.test(e.notes || ''));
        if (made) await DB.deleteExpense(made.id);
      });
      return out;
    };
    const origShop = DB.addShopping?.bind(DB);
    if (origShop) DB.addShopping = async name => { const out = await origShop(name);
      const p = prefs(); const k = String(name || '').trim();
      if (k) { p.shopCounts[k] = (p.shopCounts[k] || 0) + 1; savePrefs(p); } return out; };
  }

  // ---------- 1. Sync everywhere ----------
  let syncing = false, lastSync = 0;
  async function syncAll(manual) {
    // v228: background sync was flush+settings+life pull+push every 60s
    // plus on every focus/visibility return, competing with taps.
    // Realtime covers live changes; background sync now at most 5-minutely.
    if (!manual && Date.now() - lastSync < 300000) return false;
    if (syncing || !window.DB?.currentUser) return false;
    syncing = true;
    try {
      await window.DB.flushQueue?.().catch(() => {});
      await window.DB.pullSettings?.().catch(() => {});
      pullPrefs();
      await window.LifeView?.pullSync?.(true).catch(() => {});
      await window.LifeView?.syncNow?.().catch(() => {});
      lastSync = Date.now();
      if (manual) window.UI?.notify?.(navigator.onLine === false ? 'Offline — will sync later.' : 'Synced.');
      return true;
    } finally { syncing = false; }
  }

  // ---------- data for Today cards ----------
  let dataCache = null, dataAt = 0;
  async function loadData() {
    if (dataCache && Date.now() - dataAt < 20000) return dataCache;
    const settle = p => Promise.resolve(p).catch(() => []);
    const [expenses, recurring, incomes, history, shifts, shopping, reminders] = await Promise.all([
      settle(window.DB?.listExpenses?.()), settle(window.DB?.listRecurring?.()),
      settle(window.DB?.listIncome?.()), settle(window.DB?.listHistory?.()),
      settle(window.DB?.listShifts?.()), settle(window.DB?.listShopping?.()), settle(window.DB?.listReminders?.())]);
    dataCache = { expenses: expenses || [], recurring: recurring || [], incomes: incomes || [],
      history: history || [], shifts: shifts || [], shopping: shopping || [], reminders: reminders || [] };
    dataAt = Date.now(); return dataCache;
  }
  function nextPayday(incomes) {
    const fromPay = (window.PayView?.upcomingPaydays?.() || []).map(p => p.date).filter(d => d >= today()).sort()[0];
    if (fromPay) return fromPay;
    const mine = (incomes || []).find(i => String(i.user_id) === String(window.DB?.currentUser?.id)) || (incomes || [])[0];
    if (!mine?.anchor_date) return '';
    let d = mine.anchor_date;
    while (d < today()) d = addDays(d, 14);
    while (addDays(d, -14) >= today()) d = addDays(d, -14);
    return d;
  }
  function safeCard(data) {
    const mine = (data.incomes || []).find(i => String(i.user_id) === String(window.DB?.currentUser?.id) && Number(i.amount) > 0)
      || ((data.incomes || []).filter(i => Number(i.amount) > 0).length === 1
        ? (data.incomes || []).find(i => Number(i.amount) > 0) : null)
      || localIncome();
    const payday = nextPayday(data.incomes) || (mine?.anchor_date ? (() => { let d = mine.anchor_date; while (d < today()) d = addDays(d, 14); return d; })() : addDays(today(), 14));
    if (!mine || !(Number(mine.amount) > 0))
      return `<section class="card rd-safe"><div class="rd-safe-main"><span>Safe to spend</span>
        <strong>Set income</strong><small>See what is safe until payday.</small></div>
        <button type="button" class="btn-ghost" data-rd-go="expenses">Bills</button></section>`;
    const periodStart = addDays(payday, -14);
    const spentSince = data.expenses.filter(e => e.spent_on >= periodStart && e.spent_on <= today() && !e.is_settlement)
      .reduce((a, e) => a + (Number(e.amount) || 0), 0);
    const billsDue = data.recurring.filter(b => b.is_active !== false && b.next_due >= today() && b.next_due <= payday)
      .reduce((a, b) => a + Math.max(0, (Number(b.amount) || 0) - (Number(b.covered_amount) || 0)), 0);
    const actual=(window.LifeView?.load?.().actualPay||[]).filter(x=>x.date>=periodStart&&x.date<=today()).reduce((a,x)=>a+(Number(x.amount)||0),0);
    const incomeUsed=actual>0?actual:Number(mine.amount);
    const s = safeToSpend({ income: incomeUsed, spentSince, billsDue, payday });
    return `<section class="card rd-safe${s.ok ? '' : ' is-over'}"><div class="rd-safe-main"><span>Safe to spend</span>
      <strong>${money(s.safe)}</strong><small>${actual>0?'Actual pay':'Estimate'} · ${money(s.perDay)}/day · payday ${esc(payday.slice(8))}/${esc(payday.slice(5, 7))} · bills ${money(billsDue)}</small></div>
      <button type="button" class="btn-ghost" data-rd-go="expenses">Bills</button></section>`;
  }
  function usualsCard(data) {
    const list = usuals(data.expenses, data.shifts, prefs().shopCounts);
    if (!list.length) return '';
    return `<section class="card rd-usuals"><div class="mini-head"><h3>Usuals</h3><span>Pick dates</span></div>
      <div class="rd-usual-row">${list.map((u, i) =>
        `<button type="button" class="rd-usual" data-rd-usual="${i}"><strong>${esc(u.label)}</strong><small>${esc(u.sub)}</small></button>`).join('')}</div></section>`;
  }
  function activityCard(data) {
    const items = partnerActivity(data.history, window.DB?.currentPersonName, 3);
    const latest = items[0];
    if (!latest || prefs().activitySeen === String(latest.id || latest.created_at || latest.message)) return '';
    const when = latest.created_at ? new Date(latest.created_at) : null;
    if (when && Date.now() - when.getTime() > 7 * 86400000) return '';
    return `<section class="card rd-activity"><div class="rd-safe-main"><span>Partner</span>
      <strong class="rd-activity-msg">${esc(friendlyMsg(latest.message))}</strong>${items.length > 1 ? `<small>+${items.length - 1} more in History</small>` : ''}</div>
      <button type="button" class="btn-ghost" data-rd-activity-ok>OK</button></section>`;
  }

  function openUsualDates(u, shifts = []) {
    closeSheet();
    const mine = (shifts || []).filter(isMine);
    const exact = new Set(mine.filter(s => (s.entry_type || 'Shift') === 'Shift'
      && String(s.company || '').trim().toLowerCase() === String(u.company || '').trim().toLowerCase()
      && s.start_time === u.start && s.end_time === u.end).map(s => s.shift_date));
    const busy = new Set(mine.map(s => s.shift_date));
    let selected = exact.has(addDays(today(), 1)) ? [] : [addDays(today(), 1)];
    let month = (selected[0] || today()).slice(0, 7);
    let saving = false;
    const scrim = document.createElement('div'); scrim.className = 'rd-scrim';
    const d = document.createElement('section');
    d.className = 'rd-sheet rd-usual-dates';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-label', `Pick dates for ${u.company}`);
    const render = () => {
      const cells = usualDateCells(month + '-01', selected, today(), [...exact]);
      const title = new Date(month + '-01T12:00:00')
        .toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
      d.innerHTML = `<button type="button" class="rd-close" aria-label="Close">×</button><h2>Pick dates</h2>
        <p class="rd-usual-summary" aria-live="polite">${esc(usualSummary(u, selected))}</p>
        <div class="rd-usual-month"><button type="button" data-usual-month="-1" aria-label="Previous month">‹</button>
          <strong>${esc(title)}</strong>
          <button type="button" data-usual-month="1" aria-label="Next month">›</button></div>
        <div class="rd-usual-week" aria-hidden="true">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x => `<span>${x}</span>`).join('')}</div>
        <div class="rd-usual-cal" role="group" aria-label="Shift dates">${cells.map(c =>
          `<button type="button" class="rd-usual-day${c.inMonth ? '' : ' is-out'}${c.selected ? ' is-selected' : ''}${c.today ? ' is-today' : ''}${busy.has(c.date) ? ' has-shift' : ''}"
            data-usual-date="${c.date}" aria-pressed="${c.selected}" ${c.existing ? 'disabled' : ''}
            aria-label="${esc(fmtDay(c.date))}${c.existing ? ', already added' : busy.has(c.date) ? ', has a shift' : ''}">${c.day}${busy.has(c.date) ? '<i aria-hidden="true"></i>' : ''}</button>`).join('')}</div>
        <p class="rd-usual-note">Tap dates to add or remove. Dot = you already have a shift that day.</p>
        <p class="rd-usual-status" role="status"></p>
        <div class="rd-usual-actions"><button type="button" class="btn-ghost" data-cancel>Cancel</button>
          <button type="button" class="btn-primary" data-usual-confirm ${selected.length && !saving ? '' : 'disabled'}>
            ${saving ? 'Saving…' : `Confirm ${selected.length || ''} shift${selected.length === 1 ? '' : 's'}`}</button></div>`;
      d.querySelector('[data-cancel]').onclick = () => { if (!saving) closeSheet(); };
      d.querySelectorAll('[data-usual-month]').forEach(b => b.onclick = () => {
        const m = new Date(month + '-01T12:00:00');
        m.setMonth(m.getMonth() + Number(b.dataset.usualMonth));
        month = iso(m).slice(0, 7); render();
      });
      d.querySelectorAll('[data-usual-date]').forEach(b => b.onclick = () => {
        selected = toggleUsualDate(selected, b.dataset.usualDate); render();
      });
      d.querySelector('[data-usual-confirm]').onclick = async () => {
        if (!selected.length || saving) return;
        saving = true; render();
        const saved = [], failed = [];
        for (const date of selected) {
          try { saved.push(await window.DB.addShift({ shift_date: date, company: u.company,
            start_time: u.start, end_time: u.end, entry_type: 'Shift' })); }
          catch (_) { failed.push(date); }
        }
        if (saved.length) undo(`Added ${saved.length} shift${saved.length === 1 ? '' : 's'} · ${u.company}`,
          async () => { for (const row of saved) await window.DB.deleteShift(row); });
        dataCache = null;
        if (!failed.length) {
          closeSheet(); window.UI?.notify?.(`Added ${saved.length} shift${saved.length === 1 ? '' : 's'}.`);
          refreshAll(); return;
        }
        selected = failed; saving = false; render();
        d.querySelector('.rd-usual-status').textContent =
          `Could not save ${failed.map(fmtDay).join(', ')}. Try again.`;
        refreshAll();
      };
    };
    scrim.onclick = () => { if (!saving) closeSheet(); };
    document.body.append(scrim, d);
    render();
  }
  let homeSig = '';
  async function injectHome() {
    const page = document.querySelector('#view-home .home-page');
    if (!page || !window.DB?.currentUser) return;
    const data = await loadData();
    if (!document.querySelector('#view-home .home-page')) return;
    const p = prefs();
    const html = [p.hidden.safe ? '' : safeCard(data), p.hidden.usuals ? '' : usualsCard(data),
      p.hidden.activity ? '' : activityCard(data)].join('');
    const sig = html.length + ':' + data.expenses.length + ':' + data.history.length + ':' + JSON.stringify(p.hidden);
    let slot = page.querySelector('[data-rd-home]');
    // v244: morph preserves slot wherever cached DOM left it; always
    // dedupe + reposition below hero BEFORE the sig early-return.
    [...document.querySelectorAll('#view-home [data-rd-home]')].slice(1).forEach(n=>n.remove());
    if (slot) { const hero=page.querySelector('[data-bento="shift"]');
      if (hero && slot.previousElementSibling!==hero) hero.after(slot); }
    if (!html.trim()) { slot?.remove(); homeSig = sig; return; }
    if (slot && homeSig === sig) return;
    homeSig = sig;
    if (!slot) { slot = document.createElement('div'); slot.dataset.rdHome = '1'; }
    { const grid = page.querySelector('.bento-grid');
      const hero = grid?.querySelector('[data-bento="shift"]');
      // v244: Usuals/Partner below hero, never above it (cached DOM included).
      if (hero && slot.previousElementSibling !== hero) hero.after(slot);
      else if (!hero && grid && slot.parentElement !== grid) grid.prepend(slot);
      else if (!grid && slot.parentElement !== page) page.append(slot); }
    slot.innerHTML = html;
    slot.querySelectorAll('[data-rd-go]').forEach(b => b.onclick = () =>
      (window.AppNav?.go?window.AppNav.go(b.dataset.rdGo):document.querySelector(`.nav-item[data-tab="${b.dataset.rdGo}"]`)?.click()));
    const ok = slot.querySelector('[data-rd-activity-ok]');
    if (ok) ok.onclick = () => { const pp = prefs();
      const latest = partnerActivity(data.history, window.DB?.currentPersonName, 1)[0];
      pp.activitySeen = String(latest?.id || latest?.created_at || latest?.message || '1');
      savePrefs(pp); homeSig = ''; injectHome(); };
    const list = usuals(data.expenses, data.shifts, prefs().shopCounts);
    slot.querySelectorAll('[data-rd-usual]').forEach(b => b.onclick = async () => {
      const u = list[Number(b.dataset.rdUsual)]; if (!u || b.disabled) return;
      if (u.kind === 'shift') { openUsualDates(u, data.shifts); return; }
      b.disabled = true;
      try {
        if (u.kind === 'expense') { const saved = await window.DB.saveExpense({ description: u.name, amount: u.amount, spent_on: today(), category: u.category });
          undo(`Added ${u.name} ${money(u.amount)}`, () => window.DB.deleteExpense(saved.id)); }
        else if (u.kind === 'shop') { const saved = await window.DB.addShopping(u.name);
          undo(`Added ${u.name} to Shop`, () => window.DB.deleteShopping(saved?.id)); }
        window.UI?.notify?.('Added.'); dataCache = null; refreshAll();
      } catch (err) { window.UI?.notify?.(err.message || 'Could not add.'); }
      b.disabled = false;
    });
  }

  // ---------- 4. Smarter defaults ----------
  async function prefill() {
    const cat = document.getElementById?.('expense-category');
    const desc = document.getElementById?.('expense-description');
    const amt = document.getElementById?.('expense-amount');
    const company = document.getElementById?.('shift-company');
    if (!cat && !company) return;
    const data = await loadData();
    const d = defaultsFrom(data.expenses, data.shifts);
    const p = prefs();
    if (p.defaults?.category !== d.category || p.defaults?.company !== d.company) {
      p.defaults = { category: d.category, company: d.company }; savePrefs(p); }
    if (cat && d.category && ['Groceries', 'Rent', 'Afterpay', ''].includes(cat.value) && !cat.dataset.rdTouched)
      cat.value = d.category;
    if (desc && amt && !amt.value) {
      const known = d.amounts[String(desc.value || '').trim().toLowerCase()];
      if (known) amt.placeholder = money(known) + ' usual';
      if (!desc.dataset.rdBound) { desc.dataset.rdBound = '1';
        desc.addEventListener('change', () => { const k = d.amounts[desc.value.trim().toLowerCase()];
          if (k && !amt.value) amt.value = k; }); }
    }
    if (company && d.company && !company.value && !company.dataset.rdTouched) company.value = d.company;
  }
  document.addEventListener('input', e => {
    if (e.target?.id === 'expense-category' || e.target?.id === 'shift-company') e.target.dataset.rdTouched = '1';
  }, true);

  // ---------- 10. Hide unused sections ----------
  const SECTIONS = [['safe', 'Safe to spend'], ['usuals', 'Usuals'], ['activity', 'Partner activity'],
    ['goals', 'Savings goals'], ['budgets', 'Budget limits'], ['borrowed', 'Money borrowed'],
    ['receipt', 'Receipt scan'], ['prices', 'Price watch'], ['voice', 'Voice add'],
    ['chores', 'Chores'], ['pantry', 'Pantry'], ['meals', 'Meal planner'],
    ['docs', 'Documents'], ['weekly', 'Weekly summary'], ['gifts', 'Anniversary & gifts'],
    ['car', 'Car'], ['duel', 'Daily Duel'], ['free', 'Free days'], ['payslip', 'Payslip check'], ['rosterphoto', 'Roster photo']];
  function applyHidden() {
    const hidden = prefs().hidden || {};
    document.querySelectorAll('[data-life-sec]').forEach(el => {
      el.style.display = hidden[el.dataset.lifeSec] ? 'none' : ''; });
    document.querySelectorAll('[data-life-open]').forEach(el => {
      el.style.display = hidden[el.dataset.lifeOpen] ? 'none' : ''; });
    document.querySelectorAll('[data-p2-anchor]').forEach(head => {
      let n = head.nextElementSibling, any = false;
      while (n && !n.hasAttribute('data-p2-anchor')) { if (n.style.display !== 'none' && n.offsetParent !== null || (n.hasAttribute('data-life-sec') && n.style.display !== 'none')) any = true; n = n.nextElementSibling; }
      head.style.display = any ? '' : 'none'; });
  }

  // ---------- 9. Backup / restore ----------
  async function backup() {
    const household = await window.DB.exportHousehold();
    const data = { app: 'couple-pwa', version: 1, exported_at: new Date().toISOString(),
      household, life: window.LifeView?.load?.() || {}, prefs: prefs() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url;
    a.download = `couple-pwa-backup-${today()}.json`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return data;
  }
  async function restore(data) {
    const check = validateBackup(data);
    if (!check.ok) throw new Error(check.error);
    const h = data.household; let added = 0, skipped = 0;
    const cur = await loadData();
    const has = (rows, fn) => rows.some(fn);
    for (const e of h.expenses || []) {
      if (has(cur.expenses, x => x.description === e.description && x.spent_on === e.spent_on && Number(x.amount) === Number(e.amount))) { skipped++; continue; }
      try { await window.DB.saveExpense({ description: e.description, amount: e.amount, spent_on: e.spent_on,
        category: e.category || 'General', notes: e.notes || '' }); added++; } catch (_) { skipped++; } }
    for (const s of h.shifts || []) {
      if (has(cur.shifts, x => x.shift_date === s.shift_date && x.company === s.company && x.start_time === s.start_time)) { skipped++; continue; }
      try { await window.DB.addShift({ shift_date: s.shift_date, company: s.company, label: s.label,
        start_time: s.start_time, end_time: s.end_time, entry_type: s.entry_type || 'Shift' }); added++; } catch (_) { skipped++; } }
    for (const i of h.shopping || []) {
      if (has(cur.shopping, x => String(x.name).toLowerCase() === String(i.name).toLowerCase() && !x.checked)) { skipped++; continue; }
      try { await window.DB.addShopping(i.name); added++; } catch (_) { skipped++; } }
    for (const r of h.reminders || []) {
      if (has(cur.reminders || [], x => x.title === r.title && String(x.remind_at).slice(0, 16) === String(r.remind_at).slice(0, 16))) { skipped++; continue; }
      try { await window.DB.saveReminder({ title: r.title, description: r.description || '', remind_at: r.remind_at }); added++; } catch (_) { skipped++; } }
    for (const b of h.recurring_expenses || []) {
      if (has(cur.recurring, x => x.description === b.description && x.next_due === b.next_due)) { skipped++; continue; }
      try { await window.DB.addRecurring({ description: b.description, category: b.category, amount: b.amount,
        next_due: b.next_due, anchor_date: b.anchor_date || b.next_due, billing_cycle: b.billing_cycle,
        amount_type: b.amount_type, kind: b.kind, total_amount: b.total_amount,
        payments_made: b.payments_made || 0, covered_amount: b.covered_amount || 0 }); added++; } catch (_) { skipped++; } }
    if (check.hasLife && window.LifeView?.restore) window.LifeView.restore(data.life);
    if (data.prefs && typeof data.prefs === 'object') { savePrefs({ ...blankPrefs(), ...data.prefs }); applyPrefs(); }
    dataCache = null; refreshAll();
    return { added, skipped };
  }

  // ---------- Settings sheet (More → App settings) ----------
  function closeSheet() { const d = document.querySelector('.rd-sheet'), s = document.querySelector('.rd-scrim'); if (!d) { s?.remove(); return; } if (window.UI?.spatialClose) window.UI.spatialClose(d, () => { d.remove(); s?.remove(); }); else { d.remove(); s?.remove(); } }
  function settings() {
    closeSheet();
    const p = prefs();
    const scrim = document.createElement('div'); scrim.className = 'rd-scrim'; scrim.onclick = closeSheet;
    const d = document.createElement('section'); d.className = 'rd-sheet rd-settings';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'App settings');
    const ratio = contrastRatio('#191423', '#ffffff');
    d.innerHTML = `<button type="button" class="rd-close" aria-label="Close">×</button><h2>App settings</h2><p>Simple. Everything in one place.</p>
      <div class="rd-set-row"><span>Text size</span><div class="rd-seg" role="group" aria-label="Text size">
        ${[['normal', 'Normal'], ['large', 'Large'], ['xlarge', 'Extra']].map(([v, l]) =>
          `<button type="button" data-rd-text="${v}" aria-pressed="${p.text === v}">${l}</button>`).join('')}</div></div>
      <label class="rd-set-row"><span>High contrast <small>(${ratio}:1 base)</small></span>
        <input type="checkbox" role="switch" data-rd-contrast ${p.contrast ? 'checked' : ''}></label>
      <div class="rd-set-row"><span>Sync</span><button type="button" class="btn-ghost" data-rd-sync>Sync now</button></div>
      <div class="rd-set-row"><span>Backup</span><span><button type="button" class="btn-ghost" data-rd-backup>Backup</button>
        <label class="btn-ghost rd-restore">Restore<input type="file" accept="application/json,.json" data-rd-restore hidden></label></span></div>
      <h3>Show sections</h3><div class="rd-set-list">
        ${SECTIONS.map(([id, label]) => `<label class="rd-set-row"><span>${label}</span>
          <input type="checkbox" role="switch" data-rd-show="${id}" ${p.hidden[id] ? '' : 'checked'}></label>`).join('')}
      </div><p class="rd-set-status" role="status"></p>`;
    document.body.append(scrim, d);
    const status = d.querySelector('.rd-set-status');
    d.querySelectorAll('[data-rd-text]').forEach(b => b.onclick = () => {
      const pp = prefs(), top = d.scrollTop, val = b.dataset.rdText;
      pp.text = val; savePrefs(pp); applyPrefs(); settings();
      const next = document.querySelector('.rd-settings');
      if (next) { next.scrollTop = top; next.querySelector('[data-rd-text="' + val + '"]')?.focus({ preventScroll: true }); } });
    d.querySelector('[data-rd-contrast]').onchange = e => {
      const pp = prefs(); pp.contrast = e.target.checked; savePrefs(pp); applyPrefs(); };
    d.querySelector('[data-rd-sync]').onclick = async e => {
      e.target.disabled = true;  try { await Promise.race([syncAll(true), new Promise((_,rej)=>setTimeout(()=>rej(new Error('Sync timed out')),10000))]); status.textContent = 'Synced ' + new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }); } catch(err){ status.textContent = err.message || 'Sync failed'; } finally { e.target.disabled = false; } };
    d.querySelector('[data-rd-backup]').onclick = async e => {
      e.target.disabled = true;
      try { await backup(); status.textContent = 'Backup saved.'; }
      catch (err) { status.textContent = err.message || 'Backup failed.'; }
      e.target.disabled = false; };
    d.querySelector('[data-rd-restore]').onchange = async e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const check = validateBackup(data);
        if (!check.ok) throw new Error(check.error);
        const total = Object.values(check.counts).reduce((a, n) => a + n, 0);
        if (!await window.UI.confirm(`Restore ${total} items? Duplicates are skipped.`, 'Restore')) return;
        status.textContent = 'Restoring…';
        const out = await restore(data);
        status.textContent = `Restored ${out.added}, skipped ${out.skipped}.`;
      } catch (err) { status.textContent = err.message || 'Restore failed.'; } };
    d.querySelectorAll('[data-rd-show]').forEach(cb => cb.onchange = () => {
      const pp = prefs(); pp.hidden[cb.dataset.rdShow] = !cb.checked;
      savePrefs(pp); applyHidden(); homeSig = ''; injectHome(); });
  }

  // ---------- init / observers ----------
  let applyTimer = null;
  function apply() {
    // v228 perf: coalesce DOM-mutation bursts; skip work for hidden pages.
    clearTimeout(applyTimer);
    applyTimer = setTimeout(() => {
      if (document.querySelector('[data-life-sec],[data-life-open]')) applyHidden();
      if (!document.querySelector('#view-home')?.classList.contains('hidden')) injectHome();
      if (document.getElementById?.('expense-category') || document.getElementById?.('shift-company')) prefill();
    }, 250);
  }
  function init() {
    applyPrefs(); wrapDeletes();
    const more = document.querySelector('.header-more-popover');
    if (more && !more.querySelector('[data-rd-settings]')) {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'header-menu-item'; b.dataset.rdSettings = '1';
      b.innerHTML = '<span data-icon="sparkle"></span><span>App settings</span>';
      b.onclick = () => { const menu = b.closest('.header-more-menu'); if (menu) menu.open = false; settings(); };
      const settingsGroup = [...more.querySelectorAll('.more-group')].find(g => g.textContent.trim() === 'Settings');
      if (settingsGroup) settingsGroup.after(b); else more.prepend(b);
    }
    new MutationObserver((muts) => {
      // Only batches that add a page/section/form can need us; text and
      // class churn from taps must not schedule a full apply.
      const relevant = muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 &&
        (n.matches?.('.tab-view,.home-page,[data-life-sec],#expense-category,#shift-company') ||
         n.querySelector?.('.home-page,[data-life-sec],#expense-category,#shift-company'))));
      if (relevant) apply();
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('household:changed', () => { dataCache = null; homeSig = ''; apply(); });
    window.addEventListener('online', () => syncAll(false));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAll(false); });
    window.addEventListener('focus', () => { if (Date.now() - lastSync > 60000) syncAll(false); });
    const syncTick = setInterval(() => { if (!document.hidden && window.DB?.currentUser) syncAll(false); }, 60000);
    if (syncTick && typeof syncTick === 'object' && syncTick.unref) syncTick.unref();
    apply();
  }
  window.Premium = { undo, syncAll, settings, backup, restore, safeToSpend, usuals, usualDateCells, toggleUsualDate, usualSummary, openUsualDates, defaultsFrom,
    contrastRatio, validateBackup, partnerActivity, friendlyMsg, prefs, SECTIONS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
