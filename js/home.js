(() => {
  const $ = (id) => document.getElementById(id);
  const stored = (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  // The household-wide roster overview stays hidden until the person asks to see it.
  const state = { rows: [], reminders: [], shopping: [], recurring: null, expenses: [], from: '', to: '', person: 'all', type: 'all', search: '', open: stored('couple_pwa_home_overview_open') === 'true', moreUpcoming: false };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iso = (d) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const plusDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const parseTime = (s) => window.PayUtils.parseTimeMinutes(s);
  const isShift = (s) => (s.entry_type || 'Shift') === 'Shift';
  const hours = (s) => window.PayUtils.durationHours(s.start_time, s.end_time);
  const byStart = (a, b) => String(a.shift_date || '').localeCompare(String(b.shift_date || '')) || (parseTime(a.start_time) ?? -1) - (parseTime(b.start_time) ?? -1);
  const title = (s) => s.company || s.label || s.entry_type || 'Roster entry';
  const clock = (t) => {
    const m = parseTime(t);
    if (m === null || m === undefined || Number.isNaN(m)) return 'on';
    const h = Math.floor(m / 60), min = m % 60;
    return (h % 12 || 12) + (min ? ':' + String(min).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm');
  };
  const timeRange = (s) => s.start_time ? s.start_time + (s.end_time ? ' – ' + s.end_time : '') : 'All day';
  const dayLabel = (date, today) => date === today ? 'Today' : date === plusDays(today, 1) ? 'Tomorrow'
    : new Date(date + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const icon = (name, size) => window.UIIcons?.[name]?.(size) || '';

  // "Mine" is always the signed-in person, never the other household member.
  function isMine(s) {
    const id = window.DB.currentUser?.id;
    return (s.owner_id && s.owner_id === id) || String(s.person || '').trim().toLowerCase() === String(window.DB.currentPersonName || '').trim().toLowerCase();
  }

  // Start/end of a shift as real Date objects, so overnight shifts still count while running.
  function span(s) {
    const start = parseTime(s.start_time), end = parseTime(s.end_time);
    if (start === null) return null;
    const from = new Date(s.shift_date + 'T00:00:00'); from.setMinutes(start);
    const to = new Date(s.shift_date + 'T00:00:00'); to.setMinutes(end === null ? start : end);
    if (to <= from) to.setDate(to.getDate() + 1);
    return { from, to };
  }

  function countdown(ms) {
    const mins = Math.max(1, Math.round(ms / 60000));
    if (mins < 60) return `${mins} min`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    const days = Math.round(mins / 1440);
    return `${days} day${days === 1 ? '' : 's'}`;
  }

  function heroHtml(mine, today, now) {
    const next = mine.filter(isShift).map(s => ({ s, t: span(s) })).filter(x => x.t && x.t.to > now).sort((a, b) => a.t.from - b.t.from)[0];
    const running = next && next.t.from <= now;
    const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
    const person = window.DB.currentPersonName || 'there';
    const companyColor = next ? window.DB.entryColor(next.s) : '';
    return `<section class="hm-hero">
      <h1>${greeting}, ${esc(person)}</h1><span class="wx-chip" data-wx-chip hidden></span>
      <button type="button" class="hm-next${next ? ' has-company' : ''}" data-go="roster" ${next ? `data-date="${esc(next.s.shift_date)}" style="${window.UI.companyVars(companyColor)}"` : 'data-add="shift"'}>
        <span class="hm-next-bar" aria-hidden="true"></span>
        <span class="hm-next-main"><span class="hm-next-label">${running ? 'On shift now' : 'Your next shift'}</span>
        ${next ? `<strong><span class="company-pill hm-company-pill">${esc(title(next.s))}</span></strong></span>
          <span class="hm-next-meta"><span class="hm-next-when">${esc(dayLabel(next.s.shift_date, today))}<br>${esc(timeRange(next.s))}</span>
          <em class="hm-next-countdown">${running ? 'Ends in ' + countdown(next.t.to - now) : 'Starts in ' + countdown(next.t.from - now)}</em></span>`
        : '<strong>Nothing scheduled</strong></span><span class="hm-next-meta"><span class="hm-next-when">Tap to add your next shift.</span></span>'}
      </button>
    </section>`;
  }

  function weekHtml(mine, today) {
    // A rolling window: today plus the following six calendar days.
    const nextSevenDays = Array.from({ length: 7 }, (_, i) => plusDays(today, i));
    const shifts = mine.filter(s => isShift(s) && s.shift_date >= nextSevenDays[0] && s.shift_date <= nextSevenDays[6]);
    const total = shifts.reduce((n, s) => n + hours(s), 0);
    const pay = shifts.reduce((n, s) => n + hours(s) * (window.DB.getRateForCompany(s.company, window.PayUtils.getDayType(s.shift_date)) || 0), 0);
    const toBuy = state.shopping.filter(i => !i.checked).length;
    const stat = (tab, label, value, align) => `<button type="button" class="home-stat home-stat--${align}" data-go="${tab}"><span>${label}</span><strong>${value}</strong></button>`;
    return `<section class="home-stats" aria-label="Next seven days">
        ${stat('roster', 'Hours · 7 days', total.toFixed(1) + 'h', 'left')}
        ${stat('pay', 'Est. pay', pay > 0 ? esc(window.Region.money(pay)) : 'Set rates', 'center')}
        ${stat('shopping', 'To buy', toBuy, 'right')}
      </section>
      <section class="hm-card hm-next7-card">
        <div class="hm-card-head">
          <h2>My next 7 days</h2>
          <span class="hm-next7-count">${shifts.length} shift${shifts.length === 1 ? '' : 's'}</span>
        </div>
        <div class="hm-week">${nextSevenDays.map(date => {
          const day = shifts.filter(s => s.shift_date === date).sort(byStart);
          const d = new Date(date + 'T12:00:00');
          const dayName = d.toLocaleDateString('en-AU', { weekday: 'short' });
          const dayDetail = day.length > 1 ? `${day.length} shifts` : day.length ? clock(day[0].start_time) : 'Rest';
          return `<button type="button" class="hm-day${date === today ? ' is-today' : ''}${day.length ? ' is-working' : ' is-off'}" data-go="roster" data-date="${date}" aria-label="${esc(dayLabel(date, today))}: ${day.length ? esc(day.map(s => title(s) + ' ' + timeRange(s)).join(', ')) : 'off'}">
            <span class="hm-day-dots">${[...new Set(day.map(s2 => window.DB.entryColor(s2)))].slice(0,3).map(c => `<i style="background:${esc(c)}"></i>`).join('')}</span><small>${esc(dayName)}</small><b>${d.getDate()}</b>
            <i>${esc(dayDetail)}</i></button>`;
        }).join('')}</div>
      </section>`;
  }

  function actionsHtml() {
    const item = (action, name, label, add) => `<button type="button" data-go="${action}"${add ? ` data-add="${add}"` : ''}><span>${icon(name, 22)}</span>${label}</button>`;
    return `<section class="hm-actions" aria-label="Quick actions">
      ${item('roster', 'calendar', 'Add shift', 'shift')}${item('shopping', 'cart', 'Shopping', 'shopping')}${item('expenses', 'wallet', 'Expense', 'expense')}
      ${item('reminders', 'bell', 'Reminder', 'reminder')}<button type="button" data-open-food><span>${icon('utensils', 22)}</span>Food</button>${item('ai', 'chat', 'Ask AI')}
    </section>`;
  }

  function upcomingHtml(today, now) {
    const me = String(window.DB.currentPersonName || '').toLowerCase();
    const at = date => new Date(date + 'T12:00:00');
    const reminders = state.reminders
      .filter(r => r.status === 'pending' && new Date(r.remind_at) >= now && ['both', 'all', me].includes(String(r.for_person || 'both').toLowerCase()))
      .map(r => ({ id: r.id, date: iso(new Date(r.remind_at)), name: r.title, kind: 'reminder', go: 'reminders',
        meta: 'Reminder · ' + new Date(r.remind_at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) }));
    const events = state.rows.filter(s => !isShift(s)).map(s => {
      let date = s.shift_date;
      // Birthdays come round every year.
      if (s.entry_type === 'Birthday') { const md = s.shift_date.slice(4); const inYear = (y) => { const d = y + md; return Number.isNaN(Date.parse(d + 'T12:00:00')) || new Date(d + 'T12:00:00').getMonth() !== Number(md.slice(1, 3)) - 1 ? y + '-02-28' : d; }; let y = Number(today.slice(0, 4)); date = inYear(y); if (date < today) date = inYear(y + 1); }
      return { id: s.id, own: isMine(s), date, rawDate: s.shift_date, name: title(s), kind: 'event', go: 'roster', meta: (s.entry_type || 'Event') + ' · ' + timeRange(s) + (isMine(s) ? '' : ' · View only') };
    }).filter(x => x.date >= today);
    const holidays = Object.entries(window.Region?.holidays() || {}).filter(([d]) => d >= today).sort().slice(0, 2)
      .map(([date, name]) => ({ date, name, kind: 'holiday', go: 'roster', meta: 'Public holiday' }));
    const paydays = (window.PayView?.upcomingPaydays?.() || []).map(p => ({ date: p.date, name: 'Payday: ' + p.company, kind: 'payday', go: 'pay', meta: 'Pay cycle' }));
    const sorted = [...events, ...holidays, ...paydays] // v244 reminders once: Essential reminders.sort((a, b) => a.date.localeCompare(b.date));
    const items = sorted;
    const UPCOMING = 3;
    const shown = state.moreUpcoming ? items : items.slice(0, UPCOMING);
    const away = date => { const n = Math.round((at(date) - at(today)) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days'; };
    return `<section class="hm-card hm-coming-card">
      <div class="hm-card-head"><h2>Coming up</h2><button type="button" class="hm-add" data-go="reminders" data-add="reminder">+ Reminder</button></div>
      ${items.length ? shown.map(x => `<div class="hm-event is-${x.kind}" role="button" tabindex="0" data-go="${x.go}" ${x.go === 'roster' ? `data-date="${esc(x.date)}"` : ''} ${x.kind === 'event' && x.own ? `data-event-id="${esc(x.id)}" data-event-date="${esc(x.rawDate)}" aria-label="${esc(x.name)}. Tap to edit, swipe left to delete."` : ''}>
          <span class="hm-date-badge"><b>${at(x.date).getDate()}</b><small>${at(x.date).toLocaleDateString('en-AU', { month: 'short' })}</small></span>
          <span class="hm-event-text"><strong>${esc(x.name)}</strong><small>${esc(x.meta)}${x.date.slice(0, 4) !== today.slice(0, 4) ? ' · ' + x.date.slice(0, 4) : ''}</small></span>
          <em>${away(x.date)}</em>${(x.kind === 'reminder' || (x.kind === 'event' && x.own)) ? `<button type="button" class="hm-swipe-delete" tabindex="-1" aria-hidden="true" data-home-delete-upcoming="${esc(x.kind)}:${esc(x.id)}" aria-label="Delete ${esc(x.name)}">Delete</button>` : ''}</div>`).join('')
        : '<p class="hm-empty">Nothing coming up yet.</p>'}
      ${items.length > UPCOMING ? `<button type="button" class="hm-more" data-more aria-expanded="${state.moreUpcoming}">${state.moreUpcoming ? 'Show less' : `Show ${items.length - UPCOMING} more`}</button>` : ''}
    </section>`;
  }

  function duesHtml(today) {
    if (!Array.isArray(state.recurring)) return '';
    const summary = window.Settle.dueSummary(state.recurring, today, 30);
    window.UI.updateAppBadge?.(window.Settle.dueSoonCount(state.recurring, today));
    const money = value => window.Region.money(value);
    const dateText = date => date === today ? 'Today' : new Date(date + 'T12:00:00').toLocaleDateString('en-AU', { day:'numeric', month:'short' });
    const gap = summary.neededCents / 100;
    const pace = gap / 30;
    const names = summary.upcoming.slice(0,3).map(x=>x.description).join(', ');
    return `<section class="hm-card hm-dues-card">
      <div class="hm-card-head"><h2>Next Dues &amp; Target Needed</h2><button type="button" class="hm-add" data-go="expenses" data-add="recurring">+ Add bill</button></div>
      <div class="hm-dues-totals"><div><small>Due · 30 days</small><strong>${money(summary.totalCents/100)}</strong></div><div><small>Still needed</small><strong>${money(gap)}</strong></div></div>
      ${summary.upcoming.length ? `<div class="hm-dues-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.progress}"><span style="width:${summary.progress}%"></span></div>
      <div class="hm-dues-pace">${summary.progress}% covered · ${gap ? `Earn ${money(gap)} more to cover ${esc(names || 'your upcoming bills')} (about ${money(pace)} per day).` : 'Your upcoming bills are covered.'}</div>` : ''}
      ${summary.upcoming.length ? summary.upcoming.map(item=>`<div class="hm-due-row ${window.Settle.urgency(item.next_due, today)}">
        <span class="hm-category-symbol" aria-hidden="true">${window.UI.expenseSymbol(item.description, item.category)}</span><span class="hm-due-date">${esc(dateText(item.next_due))} <span class="due-badge ${window.Settle.urgency(item.next_due, today)}">${esc(window.Settle.relativeLabel(item.next_due, today))}</span></span><span class="hm-due-name"><strong>${esc(item.description)}</strong><small>${window.Settle.isInstallment(item) ? `Installment ${window.Settle.installmentInfo(item).paymentsMade+1} of ${window.Settle.installmentInfo(item).paymentsTotal}` : esc(item.category)} · ${esc(item.billing_cycle||'monthly')}${Number(item.covered_amount||0)>0?' · '+money(item.covered_amount)+' saved':''}</small></span>
        <strong class="hm-due-amount">${money(window.Settle.isInstallment(item) ? window.Settle.installmentInfo(item).nextAmountCents/100 : item.amount)}</strong><button type="button" class="hm-due-paid" data-pay-due="${esc(item.id)}">Mark paid</button><button type="button" class="hm-swipe-delete" tabindex="-1" aria-hidden="true" data-home-delete-recurring="${esc(item.id)}" aria-label="Delete ${esc(item.description)}">Delete</button>
      </div>`).join('') : '<p class="hm-empty hm-dues-empty">No active bills due · Next 30 days</p>'}
      ${summary.upcoming.length ? '<small class="hm-dues-note">Next 30 days</small>' : ''}
    </section>`;
  }

  function recentExpensesHtml() {
    const rows=(state.expenses||[]).filter(row=>window.Settle.isSpending(row) && !row.recurring_id).slice(0,4);
    return `<section class="hm-card hm-recent-expenses">
      <div class="hm-card-head"><h2>Recent spending</h2><button type="button" class="hm-add" data-go="expenses">View all</button></div>
      ${rows.length ? rows.map(row=>`<div class="hm-recent-row" ${row.settled_at ? 'data-swipe-locked="1"' : ''}><span class="hm-category-symbol" aria-hidden="true">${window.UI.expenseSymbol(row.description, row.category)}</span><span class="hm-recent-copy"><strong>${esc(row.description)}</strong><small>${esc(row.category)} · ${new Date(row.spent_on+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</small></span><strong class="hm-recent-amount">${window.Region.money(row.amount)}</strong>${row.settled_at ? '' : `<button type="button" class="hm-swipe-delete" tabindex="-1" aria-hidden="true" data-home-delete-expense="${esc(row.id)}" aria-label="Delete ${esc(row.description)}">Delete</button>`}</div>`).join('') : '<p class="hm-empty">Your one-time expenses will appear here.</p>'}
    </section>`;
  }
  function filtered() {
    const q = state.search.trim().toLowerCase();
    return state.rows.filter(s => (!state.from || s.shift_date >= state.from) && (!state.to || s.shift_date <= state.to)
      && (state.person === 'all' || s.person === state.person)
      && (state.type === 'all' || (s.entry_type || 'Shift') === state.type)
      && (!q || [s.person, s.company, s.label].join(' ').toLowerCase().includes(q))).sort(byStart);
  }

  function listHtml() {
    const rows = filtered();
    const total = rows.filter(isShift).reduce((n, s) => n + hours(s), 0);
    const clashes = window.PayUtils.findOverlaps(rows).length;
    return `<p class="hm-summary">${rows.length} entries · ${total.toFixed(1)} work hours${clashes ? ` · <b>${clashes} overlap${clashes === 1 ? '' : 's'}</b>` : ''}</p>
      <div class="hm-list">${rows.slice(0, 60).map(s => `<div class="hm-row"><span class="hm-row-date">${esc(new Date(s.shift_date + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }))}</span>
        <span><strong>${esc(title(s))}</strong><small>${esc(s.person || 'Household')} · ${esc(timeRange(s))}</small></span>${isMine(s) ? `<button type="button" class="hm-swipe-delete" tabindex="-1" aria-hidden="true" data-home-delete-shift="${esc(s.id)}" aria-label="Delete ${esc(title(s))}">Delete</button>` : ''}</div>`).join('') || '<p class="hm-empty">No entries match.</p>'}</div>
      ${rows.length > 60 ? '<p class="hm-empty">Showing the first 60. Narrow the dates to see others.</p>' : ''}`;
  }

  function overviewHtml() {
    const options = (values, selected) => values.map(v => `<option ${selected === v ? 'selected' : ''}>${esc(v)}</option>`).join('');
    const people = [...new Set(state.rows.map(s => s.person).filter(Boolean))].sort();
    const typeOrder = ['Shift', 'Event', 'Appointment', 'Plan', 'Personal', 'Travel', 'Birthday', 'Other'];
    const types = [...new Set(state.rows.map(s => s.entry_type || 'Shift'))].sort((a,b) => (typeOrder.indexOf(a) + 1 || 99) - (typeOrder.indexOf(b) + 1 || 99) || a.localeCompare(b));
    const multiMember = Number(window.DB?.currentHouseholdMemberCount || 1) > 1;
    return `<section class="hm-card hm-overview-card">
      <button type="button" class="hm-toggle" data-overview aria-expanded="${state.open}"><span><h2>${multiMember ? 'Household roster overview' : 'My roster overview'}</h2><small>${multiMember ? "Everyone's entries, filters and export" : 'Your entries and export'}</small></span><b>${state.open ? 'Hide' : 'Show'}</b></button>
      ${state.open ? `<div class="hm-filters">
          <label>From<span class="hm-date${state.from ? '' : ' is-empty'}"><input type="date" data-filter="from" placeholder="Any date" aria-label="From date" value="${esc(state.from)}"><i aria-hidden="true">Any date</i></span></label>
          <label>To<span class="hm-date${state.to ? '' : ' is-empty'}"><input type="date" data-filter="to" placeholder="Any date" aria-label="To date" value="${esc(state.to)}"><i aria-hidden="true">Any date</i></span></label>
          <label>Person<select data-filter="person"><option value="all">Everyone</option>${options(people, state.person)}</select></label>
          <label>Type<select data-filter="type"><option value="all">All types</option>${options(types, state.type)}</select></label>
          <label class="hm-wide">Search<input type="search" data-filter="search" autocomplete="off" enterkeyhint="search" placeholder="Company, person or note" value="${esc(state.search)}"></label>
        </div>
        <div class="hm-tools"><button type="button" data-reset>Reset filters</button><details class="hm-export"><summary>Export roster</summary><div><button type="button" data-export="csv">Export CSV</button><button type="button" data-export="ics">Export calendar</button></div></details></div>
        <div data-overview-list>${listHtml()}</div>` : ''}
    </section>`;
  }

  function focusHtml(today) {
    const life = window.LifeView?.load?.() || {};
    const chores = (life.chores || []).filter(c => c.doneOn !== today).length;
    const watch = [...(life.monitors || []).filter(m => (m.nextCheckDate || today) <= today || (m.lastStatus || 'ok') !== 'ok'), ...(life.pantry || []), ...(life.docs || [])].filter(x => x.expiry && x.expiry <= plusDays(today, 14)).length;
    const bills = (state.recurring || []).filter(x => x.next_due && x.next_due <= plusDays(today, 7)).length;
    const rems = (state.reminders || []).filter(r => !r.done && String(r.remind_at || '').slice(0, 10) <= plusDays(today, 7)).length;
    const cell = (label, n, go) => `<button type="button" class="hm-focus-cell" data-go="${go}"><span>${label}</span><strong>${n}</strong></button>`;
    return `<section class="hm-card hm-focus-card"><div class="hm-card-head"><h2>Today's home focus</h2></div>
      <div class="hm-focus-grid">${cell('Cleaning', chores, 'shopping')}${cell('Monitoring', watch, 'shopping')}${cell('Bills due', bills, 'expenses')}${cell('Reminders', rems, 'reminders')}</div>
      </section>${window.LifeView?.todaySectionsHtml?.({ bills: state.recurring || [], reminders: state.reminders || [] }) || ''}`;
  }


  const BENTO_KEY='couple_pwa_bento_v1';
  const BENTO_DEFAULT=['shift','bills','focus','coming','week','pulse','recent','food','holiday','life','overview']; // v244 exactly once each; Quick actions = centre +
  function bentoPrefs(){try{const v=JSON.parse(localStorage.getItem(BENTO_KEY)||'{}');return{order:Array.isArray(v.order)?[...new Set(v.order.filter(id=>BENTO_DEFAULT.includes(id)))]:BENTO_DEFAULT,hidden:v.hidden||{},edit:false}}catch(_){return{order:BENTO_DEFAULT,hidden:{},edit:false}}}
  let bentoEdit=false;
  function bentoWrap(id,label,html,wide){const pr=bentoPrefs(),hid=!!pr.hidden[id];if(hid&&!bentoEdit)return'';const i=pr.order.indexOf(id);
    // v246 Hide = body gone immediately, only compact Arrange head stays.
    return `<div class="bento-card ${wide?'bento-card--wide':'bento-card--half'}${hid?' bento-card--hidden':''}" style="--bento-i:${i}" data-bento="${id}"${hid?' data-bento-hidden="1"':''}><div class="bento-head"><h2>${label}</h2><span class="bento-move"><button type="button" data-bento-move="${id}:-1" aria-label="Move ${label} up">↑</button><button type="button" data-bento-move="${id}:1" aria-label="Move ${label} down">↓</button><button type="button" data-bento-hide="${id}" aria-label="${hid?'Show':'Hide'} ${label}">${hid?'Show':'Hide'}</button></span></div>${hid?'':html}</div>`}
  function pulseHtml(){const on=navigator.onLine!==false;return `<section class="bento-pulse"><span class="sync-dot${on?'':' is-off'}" aria-hidden="true"></span><span><strong>${on?'Synced':'Offline'}</strong><br><small>${on?'Household up to date':'Saved here, syncs later'}</small></span></section>`}
  function render() {
    const root = $('view-home'); if (!root) return;
    const now = new Date(), today = iso(now);
    const mine = state.rows.filter(isMine);
    const bentoCards={shift:['Next shift',heroHtml(mine,today,now),true],bills:['Bills & dues',duesHtml(today),false],focus:['Cleaning · Monitoring · Reminders',focusHtml(today),true],coming:['Coming up',upcomingHtml(today,now),false],week:['My next 7 days',weekHtml(mine,today),true],pulse:['Shared pulse',pulseHtml(),false],recent:['Recent spending',recentExpensesHtml(),false],food:['Food today',window.FoodView?.homeCardHtml?.() || '',false],holiday:['Holiday ideas',window.HolidayView?.homeCardHtml?.() || '',false],life:['Us today',window.LifeView?.homeHtml?.() || '',false],overview:['Roster overview',overviewHtml(),true]};
    const bentoOrder=[...new Set([...bentoPrefs().order,...BENTO_DEFAULT])].filter((id,i,a)=>a.indexOf(id)===i&&bentoCards[id]&&bentoCards[id][1]); // v248 user order wins (default hero first)
    if (!window.UI.setHTML(root, `<div class="home-page${bentoEdit?' bento-edit':''}"><div class="bento-tools"><button type="button" data-bento-edit aria-pressed="${bentoEdit}">${bentoEdit?'Done':'Arrange'}</button></div><div class="bento-grid">${bentoOrder.map(id=>bentoWrap(id,...bentoCards[id])).join('')}</div></div>`)) return;
    // v247: delegate once on the persistent root. The Arrange/Done button
    // is moved into the preserved toggle row and replaced by morph, so a
    // per-render listener landed on a stale duplicate and Done was dead.
    // v248: delegate edit/move/hide ONCE on persistent root. Morph
    // preserves button nodes, so per-render listeners stacked and one
    // arrow tap swapped forth+back (net zero = not responding).
    if(!root.dataset.bentoEditBound){root.dataset.bentoEditBound='1';
      root.addEventListener('click',e=>{
        if(e.target.closest('[data-bento-edit]')){bentoEdit=!bentoEdit;render();return}
        const mv=e.target.closest('[data-bento-move]');
        if(mv){const[id,d]=mv.dataset.bentoMove.split(':');const card=mv.closest('[data-bento]');
          let target=Number(d)<0?card?.previousElementSibling:card?.nextElementSibling;
          while(target&&!target.dataset?.bento)target=Number(d)<0?target.previousElementSibling:target.nextElementSibling;
          if(!card||!target||target===card)return;
          // Move in DOM now, persist DOM order, then render to confirm.
          if(Number(d)<0)card.parentElement.insertBefore(card,target);else card.parentElement.insertBefore(target,card);
          const pr=bentoPrefs();const dom=[...card.parentElement.querySelectorAll(':scope > [data-bento]')].map(c=>c.dataset.bento);
          pr.order=[...dom,...BENTO_DEFAULT.filter(x=>!dom.includes(x))];
          try{localStorage.setItem(BENTO_KEY,JSON.stringify(pr))}catch(_){}
          render();return}
        const hd=e.target.closest('[data-bento-hide]');
        if(hd){const pr=bentoPrefs(),id=hd.dataset.bentoHide;pr.hidden[id]=!pr.hidden[id];try{localStorage.setItem(BENTO_KEY,JSON.stringify(pr))}catch(_){}
          const card=hd.closest('[data-bento]');if(card&&pr.hidden[id]){card.classList.add('bento-card--hidden');card.dataset.bentoHidden='1';[...card.children].forEach(c=>{if(!c.classList.contains('bento-head'))c.remove()});hd.textContent='Show'}
          render()}
      })}
    window.Weather?.load?.().then(w=>{const chip=root.querySelector('[data-wx-chip]');const day=w?.days?.[today];if(!chip||!day)return;chip.hidden=false;chip.textContent=`${day.icon||''} ${Math.round(day.temp??0)}° · ${day.description||'Weather'}`;root.querySelector('.hm-hero')?.setAttribute('data-weather-mood',window.Weather.condition?.(day.code,day.temp)||'');}).catch(()=>{});
    // Cache Today (scoped, wiped on sign-out) so reopening paints instantly.
    try { localStorage.setItem(`couple_pwa_${window.DB.currentUser?.id || 'guest'}_${window.DB.currentHouseholdId || 'unassigned'}_today_cache`,
      JSON.stringify({ at: Date.now(), html: (()=>{const c=root.querySelector('.home-page')?.cloneNode(true);if(!c)return '';c.querySelectorAll('[data-rd-home],.bento-tools').forEach(n=>n.remove());return c.outerHTML.slice(0,200000)})() })); } catch (_) {}

    root.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', (e) => { if (e.target.closest('[data-home-delete-upcoming], .swipe-action')) return;
      const { go, add, date } = button.dataset;
      if (go === 'ai') return window.AIWidget?.openPage?.();
      if (go === 'chat') { window.AIView?.setMode?.('household'); return window.AIWidget?.open?.(); }
      // Shortcuts open the exact form, not just the page.
      if (add === 'shift') window.RosterView?.openAdd?.();
      else if (add === 'expense') window.ExpensesView?.openAdd?.();
      else if (add === 'recurring') window.ExpensesView?.openRecurring?.();
      else if (add === 'reminder') window.RemindersView?.openAdd?.();
      else if (button.dataset.eventId) window.RosterView?.openEdit?.(button.dataset.eventDate || date, button.dataset.eventId);
      else if (date) window.RosterView?.goTo?.(date);
      // No auto-focus: the keyboard opens only when they tap into a field.
      if(window.AppNav?.go)window.AppNav.go(go);else document.querySelector(`.nav-item[data-tab="${go}"]`)?.click();
    }));
    root.querySelectorAll('[data-pay-due]').forEach(button=>button.addEventListener('click',async()=>{
      const item=state.recurring?.find(x=>x.id===button.dataset.payDue); if(!item || button.disabled)return;
      const amt=window.Settle.isInstallment(item)?window.Settle.installmentInfo(item).nextAmountCents/100:item.amount; if(!await window.UI.confirm(`Mark ${item.description} (${window.Region.money(amt)}) as paid for ${item.next_due}?`,'Mark paid'))return;
      button.disabled=true;
      try { const result=await window.DB.markRecurringPaid(item); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await refresh(); }
      catch(err) { window.UI.notify(err.message); button.disabled=false; }
    }));
    root.querySelectorAll('.hm-event[data-go]').forEach(el => el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    }));
    const homeDelete = (selector, find, message, remove) => root.querySelectorAll(selector).forEach(button => button.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation();
      const item = find(button); if (!item || button.disabled) return;
      if (!await window.UI.confirm(message(item))) return;
      button.disabled = true;
      try { await remove(item); await refresh(); }
      catch (err) { window.UI.notify('Could not delete: ' + (err.message || err)); button.disabled = false; }
    }));
    homeDelete('[data-home-delete-recurring]',
      b => state.recurring?.find(x => String(x.id) === b.dataset.homeDeleteRecurring),
      item => window.Settle.isInstallment(item) ? `Delete “${item.description}” installment plan? Past payments stay.` : `Remove “${item.description}” regular bill? Past payments stay.`,
      item => window.DB.deleteRecurring(item.id));
    homeDelete('[data-home-delete-expense]',
      b => state.expenses?.find(x => String(x.id) === b.dataset.homeDeleteExpense),
      item => `Delete “${item.description}” expense?`,
      item => window.DB.deleteExpense(item.id));
    homeDelete('[data-home-delete-shift]',
      b => state.rows.find(x => String(x.id) === b.dataset.homeDeleteShift),
      item => `Delete “${title(item)}” on ${item.shift_date}?`,
      item => window.DB.deleteShift(item));
    homeDelete('[data-home-delete-upcoming]',
      b => { const [kind, id] = b.dataset.homeDeleteUpcoming.split(/:(.+)/); return kind === 'reminder'
        ? state.reminders.find(x => String(x.id) === id)
        : state.rows.find(x => String(x.id) === id); },
      item => `Delete “${item.title || title(item)}”?`,
      item => item.title && item.remind_at ? window.DB.deleteReminder(item.id) : window.DB.deleteShift(item));
    root.querySelector('[data-more]')?.addEventListener('click', () => { state.moreUpcoming = !state.moreUpcoming; render(); });
    root.querySelector('[data-overview]')?.addEventListener('click', () => {
      state.open = !state.open;
      try { localStorage.setItem('couple_pwa_home_overview_open', String(state.open)); } catch (_) {}
      render();
    });
    const redrawList = () => { const list = root.querySelector('[data-overview-list]'); if (list) list.innerHTML = listHtml(); };
    root.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('input', () => { state[el.dataset.filter] = el.value; el.closest('.hm-date')?.classList.toggle('is-empty', !el.value); redrawList(); }));
    root.querySelector('[data-reset]')?.addEventListener('click', () => { Object.assign(state, { from: '', to: '', person: 'all', type: 'all', search: '' }); render(); });
    root.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
      b.closest('.hm-export')?.removeAttribute('open'); // panel is an overlay; close it once chosen
      const rows = filtered().map(s => ({ ...s, company: title(s) }));
      if (b.dataset.export === 'ics') return window.PayUtils.exportICS(rows);
      const quote = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"'; // neutralise spreadsheet formulas
      const lines = [['Date','Person','Type','Company / label','Start','End','Hours'], ...rows.map(s => [s.shift_date, s.person, s.entry_type || 'Shift', s.company, s.start_time, s.end_time, hours(s).toFixed(2)])];
      const url = URL.createObjectURL(new Blob([lines.map(r => r.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = 'our-roster.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
  }

  let refreshSeq = 0;
  async function refresh() {
    const root = $('view-home'); if (!root) return;
    const seq = ++refreshSeq;
    if (!root.querySelector('.home-page')) {
      // Instant cached Today, no spinner; fresh data replaces it in place.
      let cached = '';
      try { const raw = localStorage.getItem(`couple_pwa_${window.DB.currentUser?.id || 'guest'}_${window.DB.currentHouseholdId || 'unassigned'}_today_cache`);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.html && Date.now() - parsed.at < 86400000) cached = parsed.html; } catch (_) {}
      root.innerHTML = cached || '<div class="hm-empty">Today</div>';
      root.setAttribute('aria-busy', 'true');
    }
    try {
      const [rows, reminders, shopping, recurring, expenses] = await Promise.all([
        window.DB.listShifts(),
        window.DB.listReminders().catch(() => []),
        window.DB.listShopping().catch(() => []),
        window.DB.listRecurring().catch(() => null),
        window.DB.listExpenses().catch(() => [])
      ]);
      if (seq !== refreshSeq) return;
      Object.assign(state, { rows, reminders, shopping, recurring, expenses });
      root.removeAttribute('aria-busy');
      render();
    } catch (err) {
      if (seq !== refreshSeq) return;
      root.innerHTML = '<div class="hm-empty"><strong>Could not load your roster</strong><br>' + esc(err?.message || 'Please refresh and try again.') + '</div>';
    }
  }
  window.HomeView = { render: refresh, refresh };
})();
