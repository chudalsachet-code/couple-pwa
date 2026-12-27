// Holiday ideas: upcoming public holidays + your free days, then 3 ideas
// from the app's AI (same secure proxy as Food, JSON only, no tools).
// Offline fallback is a curated AU/Nepal list. Favourites stay on-device.
// Note: this is the app's AI assistant, not Muse personally.
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const fmt = s => { const d = parse(s); return d ? d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : s; };
  const userKey = () => window.DB?.currentUser?.id || window.DB?.currentPersonName || 'guest';
  const favKey = () => `holiday_favs_${userKey()}`;

  const BUDGETS = ['Under $300', '$300–800', '$800–1,500', '$1,500+'];
  const VIBES = ['Beach', 'City', 'Nature', 'Relax', 'Food'];

  function upcomingHolidays(todayStr, holidays, limit = 4) {
    return Object.entries(holidays || {})
      .filter(([date]) => date >= todayStr)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, limit)
      .map(([date, name]) => ({ date, name, inDays: Math.round((parse(date) - parse(todayStr)) / 86400000) }));
  }

  // Free stretches (>=2 days) only inside the roster-known range: from
  // today to the last rostered shift date. Days after the roster ends are
  // unknown, not free (previously one test shift made "89 days free").
  function freeStretches(busy, todayStr, horizon = 90, limit = 3) {
    if (!busy || !busy.size) return [];
    const lastKnown = [...busy].sort().at(-1);
    const knownDays = Math.round((parse(lastKnown) - parse(todayStr)) / 86400000);
    if (!(knownDays >= 1)) return [];
    horizon = Math.min(horizon, knownDays + 1);
    const out = []; let start = null;
    for (let i = 0; i <= horizon; i++) {
      const date = iso(addDays(parse(todayStr), i));
      const free = i < horizon && !busy.has(date);
      if (free && start === null) start = date;
      if (!free && start !== null) {
        const end = iso(addDays(parse(date), -1));
        const days = Math.round((parse(end) - parse(start)) / 86400000) + 1;
        if (days >= 2) out.push({ start, end, days });
        start = null;
        if (out.length >= limit) break;
      }
    }
    return out;
  }

  // Curated offline ideas: [title, vibe, budgetTier 0-3, why, when, est cost]
  const CURATED = [
    ['Phillip Island day trip', 'Beach', 0, 'Penguins at sunset, easy drive from Melbourne.', 'Next free weekend', '≈ $120 for two'],
    ['Great Ocean Road overnight', 'Nature', 1, 'Twelve Apostles and coastal towns, no flights needed.', 'A 2–3 day free stretch', '≈ $450 for two'],
    ['Daylesford spa weekend', 'Relax', 1, 'Mineral springs and slow mornings.', 'Public-holiday long weekend', '≈ $600 for two'],
    ['Melbourne food crawl', 'Food', 0, 'Nepali, Vietnamese and Italian pockets in one day.', 'Any free day', '≈ $150 for two'],
    ['Sydney long weekend', 'City', 2, 'Harbour, coastal walk Bondi to Coogee, great food.', '3+ free days', '≈ $1,100 for two'],
    ['Gold Coast beach break', 'Beach', 2, 'Warm water and theme parks if you want them.', '4+ free days', '≈ $1,300 for two'],
    ['Grampians hiking trip', 'Nature', 1, 'Waterfalls, lookouts and kangaroos at Halls Gap.', 'A 2–3 day free stretch', '≈ $500 for two'],
    ['Pokhara lakeside, Nepal', 'Relax', 3, 'Phewa Lake, Himalaya views, paragliding if brave.', 'A week or more off', '≈ $2,500+ for two with flights'],
    ['Kathmandu heritage + momo trail', 'Food', 3, 'Durbar squares, temples and the best momo hunt.', 'A week or more off', '≈ $2,200+ for two with flights'],
    ['Chitwan jungle safari, Nepal', 'Nature', 3, 'Rhinos, river canoe and Tharu culture.', 'A week or more off', '≈ $2,400+ for two with flights'],
    ['Hobart + MONA weekend', 'City', 2, 'Art, Salamanca markets and seafood.', '3 free days', '≈ $950 for two'],
    ['Mornington Peninsula hot springs', 'Relax', 0, 'Soak, then beach fish and chips.', 'Next free day', '≈ $220 for two'],
  ];
  function fallbackIdeas(vibe, budgetIdx) {
    const tier = BUDGETS.indexOf(budgetIdx);
    const scored = CURATED.map(c => ({
      title: c[0], why: c[3], when: c[4], cost: c[5],
      score: (c[1] === vibe ? 2 : 0) + (tier < 0 || c[2] <= tier ? 1 : -2),
    })).sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map(({ score, ...idea }) => idea);
  }

  const loadFavs = () => { try { return JSON.parse(localStorage.getItem(favKey()) || '[]'); } catch (_) { return []; } };
  const saveFavs = favs => { try { localStorage.setItem(favKey(), JSON.stringify(favs.slice(0, 20))); } catch (_) {} };

  let state = { budget: BUDGETS[1], vibe: 'Beach', ideas: [], holidays: [], free: [], status: '', busy: false };
  let sheetEl = null, sheetCtl = null;

  async function loadContext() {
    const today = iso(new Date());
    state.holidays = upcomingHolidays(today, window.Region?.holidays?.() || {});
    try {
      const shifts = await window.DB.listShifts();
      const me = String(window.DB.currentPersonName || '').trim().toLowerCase();
      const busy = new Set((shifts || [])
        .filter(s => (s.entry_type || 'Shift') === 'Shift' && (!me || String(s.person || '').trim().toLowerCase() === me))
        .map(s => String(s.shift_date).slice(0, 10)));
      state.free = freeStretches(busy, today);
    } catch (_) { state.free = []; }
  }

  async function ideasAI() {
    if (!window.APP_CONFIG?.AI_PROXY_ENABLED) throw new Error('AI off');
    const session = await window.supabaseClient?.auth?.getSession?.();
    const token = session?.data?.session?.access_token;
    if (!token) throw new Error('Sign in again');
    const hol = state.holidays.map(h => `${h.name} ${h.date}`).join('; ') || 'none known';
    const free = state.free.map(f => `${f.start} to ${f.end} (${f.days} days)`).join('; ') || 'unknown';
    const prompt = `Suggest exactly 3 holiday ideas for a couple living in Victoria, Australia (Nepal trips welcome for longer breaks). Vibe: ${state.vibe}. Budget for two: ${state.budget} AUD. Upcoming public holidays: ${hol}. Their free days from roster: ${free}. Reply ONLY JSON array: [{"title":"place","why":"one short sentence","when":"best timing using the dates above","cost":"approx AUD for two"}]. No booking links, no invented prices as exact.`;
    const res = await fetch(`${window.APP_CONFIG.SUPABASE_URL}/functions/v1/dynamic-processor`, {
      method: 'POST',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: window.APP_CONFIG.SUPABASE_ANON_KEY },
      body: JSON.stringify({
        model: 'gemini-3.5-flash-lite',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: 'You suggest holiday ideas. Reply JSON only.' }] },
        generationConfig: { temperature: 0.7, maxOutputTokens: 600 },
      }),
    });
    if (!res.ok) throw new Error('AI failed');
    const data = await res.json().catch(() => ({}));
    const raw = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    const arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
    const ideas = (Array.isArray(arr) ? arr : []).slice(0, 3)
      .map(i => ({ title: String(i.title || '').slice(0, 80), why: String(i.why || '').slice(0, 180), when: String(i.when || '').slice(0, 120), cost: String(i.cost || '').slice(0, 60) }))
      .filter(i => i.title);
    if (!ideas.length) throw new Error('No ideas');
    return ideas;
  }

  function chipsHtml(list, current, attr) {
    return list.map(v => `<button type="button" class="hol-chip${v === current ? ' is-on' : ''}" ${attr}="${esc(v)}" aria-pressed="${v === current}">${esc(v)}</button>`).join('');
  }
  function ideaHtml(idea, i, fav) {
    return `<article class="hol-idea">
      <strong>${esc(idea.title)}</strong>
      <p>${esc(idea.why)}</p>
      <small>🗓 ${esc(idea.when)}${idea.cost ? ` · ${esc(idea.cost)}` : ''}</small>
      <span class="hol-idea-btns">
        <button type="button" data-hol-fav="${i}">${fav ? '★ Saved' : '☆ Save'}</button>
        <button type="button" data-hol-remind="${i}">Remind me</button>
        <button type="button" data-hol-event="${i}">Add event</button>
      </span></article>`;
  }
  function bodyHtml() {
    const favs = loadFavs();
    const favTitles = new Set(favs.map(f => f.title));
    const holRows = state.holidays.map(h => `<div class="hol-row"><span><strong>${esc(h.name)}</strong><small>${fmt(h.date)}</small></span><b>${h.inDays === 0 ? 'Today' : h.inDays === 1 ? 'Tomorrow' : `in ${h.inDays}d`}</b></div>`).join('');
    const freeRows = state.free.map(f => `<div class="hol-row"><span><strong>${fmt(f.start)} – ${fmt(f.end)}</strong><small>from your roster</small></span><b>${f.days} days free</b></div>`).join('');
    return `<p class="hol-intro">Ideas from the app's AI, using your public holidays and free days. Not Muse personally — just your app assistant.</p>
      <h3 class="hol-h">Coming up</h3>
      <div class="hol-list">${holRows || '<p class="hm-empty">No public holidays loaded for your region.</p>'}${freeRows}</div>
      <h3 class="hol-h">Budget for two</h3>
      <div class="hol-chips" role="group" aria-label="Budget">${chipsHtml(BUDGETS, state.budget, 'data-hol-budget')}</div>
      <h3 class="hol-h">Vibe</h3>
      <div class="hol-chips" role="group" aria-label="Vibe">${chipsHtml(VIBES, state.vibe, 'data-hol-vibe')}</div>
      <button type="button" class="btn-primary hol-go" data-hol-go ${state.busy ? 'disabled' : ''}>${state.busy ? 'Thinking…' : '✨ Get ideas'}</button>
      <p class="hol-status" role="status">${esc(state.status)}</p>
      <div class="hol-ideas">${state.ideas.map((idea, i) => ideaHtml(idea, i, favTitles.has(idea.title))).join('')}</div>
      ${favs.length ? `<h3 class="hol-h">Saved ideas</h3><div class="hol-ideas">${favs.map((f, i) => `<article class="hol-idea"><strong>★ ${esc(f.title)}</strong><p>${esc(f.why)}</p><small>🗓 ${esc(f.when)}${f.cost ? ` · ${esc(f.cost)}` : ''}</small><span class="hol-idea-btns"><button type="button" data-hol-unfav="${i}">Remove</button></span></article>`).join('')}</div>` : ''}
      <small class="hol-note">Costs are rough guides only — check prices before booking.</small>`;
  }
  function renderBody() { if (sheetEl) { sheetEl.querySelector('[data-hol-body]').innerHTML = bodyHtml(); bind(); } }

  function planDate() {
    // Remind/event anchor: first free stretch, else next public holiday, else +30d.
    return state.free[0]?.start || state.holidays[0]?.date || iso(addDays(new Date(), 30));
  }
  function bind() {
    if (!sheetEl) return;
    sheetEl.querySelectorAll('[data-hol-budget]').forEach(b => b.addEventListener('click', () => { state.budget = b.dataset.holBudget; renderBody(); }));
    sheetEl.querySelectorAll('[data-hol-vibe]').forEach(b => b.addEventListener('click', () => { state.vibe = b.dataset.holVibe; renderBody(); }));
    sheetEl.querySelector('[data-hol-go]')?.addEventListener('click', async () => {
      state.busy = true; state.status = 'Asking the app AI…'; renderBody();
      try { state.ideas = await ideasAI(); state.status = ''; }
      catch (_) { state.ideas = fallbackIdeas(state.vibe, state.budget); state.status = 'AI unavailable — showing saved ideas instead.'; }
      state.busy = false; renderBody();
    });
    sheetEl.querySelectorAll('[data-hol-fav]').forEach(b => b.addEventListener('click', () => {
      const idea = state.ideas[Number(b.dataset.holFav)]; if (!idea) return;
      const favs = loadFavs();
      if (!favs.some(f => f.title === idea.title)) { favs.unshift(idea); saveFavs(favs); }
      state.status = 'Saved on this device.'; renderBody();
    }));
    sheetEl.querySelectorAll('[data-hol-unfav]').forEach(b => b.addEventListener('click', () => {
      const favs = loadFavs(); favs.splice(Number(b.dataset.holUnfav), 1); saveFavs(favs); renderBody();
    }));
    sheetEl.querySelectorAll('[data-hol-remind]').forEach(b => b.addEventListener('click', async () => {
      const idea = state.ideas[Number(b.dataset.holRemind)]; if (!idea) return;
      const when = addDays(parse(planDate()), -14); when.setHours(9, 0, 0, 0);
      if (when < new Date()) when.setTime(Date.now() + 86400000);
      try {
        await window.DB.saveReminder({ title: `Holiday idea: ${idea.title}`, description: `${idea.why} ${idea.when} ${idea.cost}`.trim(), remind_at: when.toISOString() });
        state.status = `Reminder set for ${fmt(iso(when))}.`;
      } catch (err) { state.status = err.message || 'Could not set reminder.'; }
      renderBody();
    }));
    sheetEl.querySelectorAll('[data-hol-event]').forEach(b => b.addEventListener('click', async () => {
      const idea = state.ideas[Number(b.dataset.holEvent)]; if (!idea) return;
      try {
        await window.DB.addShift({ shift_date: planDate(), company: `🎉 ${idea.title}`, start_time: '09:00', end_time: '10:00', entry_type: 'Event' });
        state.status = `Event added on ${fmt(planDate())} — edit it in Roster.`;
      } catch (err) { state.status = err.message || 'Could not add event.'; }
      renderBody();
    }));
  }

  function homeCardHtml() {
    const today = iso(new Date());
    const next = upcomingHolidays(today, window.Region?.holidays?.() || {}, 1)[0];
    const sub = next ? `${next.name} · ${fmt(next.date)}${next.inDays ? ` · in ${next.inDays}d` : ' · today'}` : 'Ideas for your next break';
    return `<section class="hm-card hol-home" data-open-holiday role="button" tabindex="0" aria-label="Holiday ideas">
      <span class="hol-home-ico" aria-hidden="true">✈️</span>
      <span class="food-home-copy"><strong>Holiday ideas</strong><small>${esc(sub)}</small></span>
      <b class="food-home-add">Ideas ›</b></section>`;
  }

  async function open() {
    if (!sheetEl) {
      sheetEl = document.createElement('section');
      sheetEl.className = 'card hol-sheet';
      sheetEl.innerHTML = '<div data-hol-body></div>';
      document.body.appendChild(sheetEl);
      sheetCtl = window.UI.sheet(sheetEl, { id: 'holiday', title: 'Holiday ideas', button: 'Holiday' });
      sheetEl.previousElementSibling?.classList?.add('food-sheet-trigger');
    }
    renderBody();
    sheetCtl.open();
    await loadContext();
    renderBody();
  }
  document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-open-holiday]');
    if (!t) return;
    e.preventDefault();
    const menu = t.closest('.header-more-menu'); if (menu) menu.open = false;
    open();
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.hol-home')) { e.preventDefault(); open(); }
  });

  window.HolidayView = { open, homeCardHtml, upcomingHolidays, freeStretches, fallbackIdeas, BUDGETS, VIBES };
})();
