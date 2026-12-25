(() => {
  const $ = (id) => document.getElementById(id);
  const stored = (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  // The household-wide roster overview stays hidden until the person asks to see it.
  const state = { rows: [], reminders: [], shopping: [], recurring: null, expenses: [], loans: null, dueHorizonDays: 14, recentFilter: 'all', from: '', to: '', person: 'all', type: 'all', search: '', open: stored('couple_pwa_home_overview_open') === 'true', moreUpcoming: false };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iso = (d) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const plusDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const parseTime = (s) => window.PayUtils.parseTimeMinutes(s);
  const isShift = (s) => (s.entry_type || 'Shift') === 'Shift';
  const hours = (s) => window.PayUtils.durationHours(s.start_time, s.end_time);
  const byStart = (a, b) => a.shift_date.localeCompare(b.shift_date) || (parseTime(a.start_time) ?? -1) - (parseTime(b.start_time) ?? -1);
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
    return s.owner_id ? s.owner_id === id : s.person === window.DB.currentPersonName;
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
    return `<section class="hm-hero">
      <h1>${greeting}, ${esc(person)}</h1>
      <button type="button" class="hm-next" data-go="roster" ${next ? `data-date="${next.s.shift_date}"` : 'data-add="shift"'}>
        <span class="hm-next-label">${running ? 'On shift now' : 'Your next shift'}</span>
        ${next ? `<strong>${esc(title(next.s))}</strong>
          <span>${esc(dayLabel(next.s.shift_date, today))} · ${esc(timeRange(next.s))}</span>
          <em>${running ? 'Ends in ' + countdown(next.t.to - now) : 'Starts in ' + countdown(next.t.from - now)}</em>`
        : '<strong>Nothing scheduled</strong><span>Tap to add your next shift.</span>'}
      </button>
    </section>`;
  }

  const nextSevenDays = today => Array.from({ length: 7 }, (_, i) => plusDays(today, i));

  function weekHtml(mine, today, now) {
    const week = nextSevenDays(today);
    const shifts = mine.filter(s => isShift(s) && s.shift_date >= week[0] && s.shift_date <= week[6]);
    const total = shifts.reduce((n, s) => n + hours(s), 0);
    const pay = shifts.reduce((n, s) => n + hours(s) * (window.DB.getRateForCompany(s.company, window.PayUtils.getDayType(s.shift_date)) || 0), 0);
    const toBuy = state.shopping.filter(i => !i.checked).length;
    const stat = (tab, label, value) => \`<button type="button" class="hm-stat" data-go="\${tab}"><span>\${label}</span><strong>\${value}</strong></button>\`;
    return \`<section class="hm-stats" aria-label="Next 7 days">
        \${stat('roster', 'My hours next 7 days', total.toFixed(1) + 'h')}
        \${stat('pay', 'Est. gross pay', pay > 0 ? '$' + pay.toFixed(0) : 'Set rates')}
        \${stat('shopping', 'To buy', toBuy)}
      </section>
      <section class="hm-card">
        <div class="hm-card-head"><h2>Next 7 days</h2><span>\${shifts.length} shift\${shifts.length === 1 ? '' : 's'}</span></div>
        <div class="hm-week">\${week.map(date => {
          const day = shifts.filter(s => s.shift_date === date).sort(byStart);
          const shiftIsFuture = s => {
            if (date > today) return true;
            const timing = span(s);
            return Boolean(timing && timing.from > now);
          };
          const future = day.some(shiftIsFuture);
          const d = new Date(date + 'T12:00:00');
          return \`<button type="button" class="hm-day\${date === today ? ' is-today' : ''}\${future ? ' is-working' : ''}" data-go="roster" data-date="\${date}" aria-label="\${esc(dayLabel(date, today))}: \${day.length ? esc(day.map(s => title(s) + ' ' + timeRange(s)).join(', ')) : 'off'}">
            <small>\${d.toLocaleDateString('en-AU', { weekday: 'narrow' })}</small><b>\${d.getDate()}</b>
            <i>\${day.length ? esc(clock(day[0].start_time)) : 'off'}</i></button>\`;
        }).join('')}</div>
      </section>\`;
  }

  function actionsHtml() {
    const item = (action, name, label, add) => `<button type="button" data-go="${action}"${add ? ` data-add="${add}"` : ''}><span>${icon(name, 22)}</span>${label}</button>`;
    return `<section class="hm-actions" aria-label="Quick actions">
      ${item('roster', 'calendar', 'Add shift', 'shift')}${item('shopping', 'cart', 'Shopping', 'shopping')}${item('expenses', 'wallet', 'Expense', 'expense')}
      ${item('reminders', 'bell', 'Reminder', 'reminder')}${item('chat', 'chat', 'Chat')}${item('ai', 'sparkle', 'Ask AI')}
    </section>`;
  }

  function upcomingHtml(today, now) {
    const me = String(window.DB.currentPersonName || '').toLowerCase();
    const at = date => new Date(date + 'T12:00:00');
    const reminders = state.reminders
      .filter(r => r.status === 'pending' && new Date(r.remind_at) >= now && ['both', 'all', me].includes(String(r.for_person || 'both').toLowerCase()))
      .map(r => ({ date: iso(new Date(r.remind_at)), name: r.title, kind: 'reminder', go: 'reminders',
        meta: 'Reminder · ' + new Date(r.remind_at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) }));
    const events = state.rows.filter(s => !isShift(s)).map(s => {
      let date = s.shift_date;
      // Birthdays come round every year.
      if (s.entry_type === 'Birthday') { let y = Number(today.slice(0, 4)); date = y + s.shift_date.slice(4); if (date < today) date = (y + 1) + s.shift_date.slice(4); }
      return { date, name: title(s), kind: 'event', go: 'roster', meta: (s.entry_type || 'Event') + ' · ' + timeRange(s) };
    }).filter(x => x.date >= today);
    const holidays = Object.entries(window.Region?.holidays() || {}).filter(([d]) => d >= today).sort().slice(0, 2)
      .map(([date, name]) => ({ date, name, kind: 'holiday', go: 'roster', meta: 'Public holiday' }));
    const paydays = (window.PayView?.upcomingPaydays?.() || []).map(p => ({ date: p.date, name: 'Payday: ' + p.company, kind: 'payday', go: 'pay', meta: 'Pay cycle' }));
    const sorted = [...reminders, ...events, ...holidays, ...paydays].sort((a, b) => a.date.localeCompare(b.date));
    const items = sorted;
    const UPCOMING = 3;
    const shown = state.moreUpcoming ? items : items.slice(0, UPCOMING);
    const away = date => { const n = Math.round((at(date) - at(today)) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days'; };
    return `<section class="hm-card">
      <div class="hm-card-head"><h2>Coming up</h2><button type="button" class="hm-add" data-go="reminders" data-add="reminder">+ Reminder</button></div>
      ${items.length ? shown.map(x => `<button type="button" class="hm-event is-${x.kind}" data-go="${x.go}" ${x.go === 'roster' ? `data-date="${x.date}"` : ''}>
          <span class="hm-date-badge"><b>${at(x.date).getDate()}</b><small>${at(x.date).toLocaleDateString('en-AU', { month: 'short' })}</small></span>
          <span class="hm-event-text"><strong>${esc(x.name)}</strong><small>${esc(x.meta)}${x.date.slice(0, 4) !== today.slice(0, 4) ? ' · ' + x.date.slice(0, 4) : ''}</small></span>
          <em>${away(x.date)}</em></button>`).join('')
        : '<p class="hm-empty">Nothing coming up yet.</p>'}
      ${items.length > UPCOMING ? `<button type="button" class="hm-more" data-more aria-expanded="${state.moreUpcoming}">${state.moreUpcoming ? 'Show less' : `Show ${items.length - UPCOMING} more`}</button>` : ''}
    </section>`;
  }

  function dueInLabel(date, today) {
    const days=Math.round((new Date(date+'T00:00:00Z')-new Date(today+'T00:00:00Z'))/86400000);
    return days<0?`Overdue ${Math.abs(days)}d`:days===0?'Due today':days===1?'Due tomorrow':`Due in ${days}d`;
  }

  function duesHtml(today) {
    if (!Array.isArray(state.recurring)) return '';
    const horizon=state.dueHorizonDays||14;
    const summary = window.Settle.dueSummary(state.recurring, today, horizon);
    const money = value => window.Region.money(value);
    const gap = summary.neededCents / 100;
    const pace = gap / horizon;
    const names = summary.upcoming.slice(0,3).map(x=>x.description).join(', ');
    return `<section class="hm-card hm-dues-card">
      <div class="hm-card-head"><h2>Upcoming Bills</h2><button type="button" class="hm-add" data-go="expenses" data-add="recurring">+ Add bill</button></div>
      <div class="hm-horizon-tabs" role="group" aria-label="Upcoming bill period">${[7,14,30].map(days=>`<button type="button" data-due-horizon="${days}" class="${horizon===days?'active':''}">${days} days</button>`).join('')}</div>
      <div class="hm-dues-totals"><div><small>Due in next ${horizon} days</small><strong>${money(summary.totalCents/100)}</strong></div><div><small>Funding gap</small><strong>${money(gap)}</strong></div></div>
      <div class="hm-dues-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.progress}"><span style="width:${summary.progress}%"></span></div>
      <div class="hm-dues-pace">${summary.totalCents ? `${summary.progress}% funded · ${gap ? `${money(gap)} still needed for ${esc(names || 'upcoming bills')} (about ${money(pace)} per day).` : 'Your upcoming bills are fully funded.'}` : `No active bills due in the next ${horizon} days.`}</div>
      ${summary.upcoming.length ? summary.upcoming.map(item=>`<div class="hm-due-row">
        <span class="hm-category-symbol" aria-hidden="true">${window.Settle.categorySymbol(item.category)}</span><span class="hm-due-date">${esc(dueInLabel(item.next_due,today))}</span><span class="hm-due-name"><strong>${esc(item.description)}</strong><small>${esc(item.category)} · ${esc(item.billing_cycle||'monthly')}${Number(item.covered_amount||0)>0?' · '+money(item.covered_amount)+' set aside':''}</small></span>
        <strong class="hm-due-amount">${money(item.amount)}</strong><button type="button" class="hm-due-paid" data-pay-due="${esc(item.id)}">Mark Paid</button>
      </div>`).join('') : '<p class="hm-empty">No active bills in this period.</p>'}
      <small class="hm-dues-note">Bills are listed by due date. Mark Paid records the expense and advances its next due date.</small>
    </section>`;
  }

  function recentExpensesHtml() {
    const all=(state.expenses||[]).filter(row=>window.Settle.isSpending(row));
    const isFixed=row=>row.expense_type==='fixed'||Boolean(row.recurring_id);
    const rows=all.filter(row=>state.recentFilter==='all'||(state.recentFilter==='fixed'&&isFixed(row))||(state.recentFilter==='variable'&&!isFixed(row))||(state.recentFilter==='pending'&&row.pending)).slice(0,4);
    const totals=Object.entries(all.reduce((map,row)=>{const key=row.category||'General';map[key]=(map[key]||0)+Number(row.amount||0);return map;},{})).sort((a,b)=>b[1]-a[1]).slice(0,4);
    return `<section class="hm-card hm-recent-expenses">
      <div class="hm-card-head"><h2>Recent Expenses</h2><button type="button" class="hm-add" data-go="expenses">View all</button></div>
      <div class="hm-recent-filters" role="group" aria-label="Filter recent expenses">${[['all','All'],['fixed','Fixed'],['variable','Variable'],['pending','Pending Sync']].map(([value,label])=>`<button type="button" data-recent-filter="${value}" class="${state.recentFilter===value?'active':''}">${label}</button>`).join('')}</div>
      <div class="hm-category-totals">${totals.map(([name,value])=>`<span><small>${esc(name)}</small><strong>${window.Region.money(value)}</strong></span>`).join('')}</div>
      ${rows.length ? rows.map(row=>`<div class="hm-recent-row"><span class="hm-category-symbol" aria-hidden="true">${window.Settle.categorySymbol(row.category)}</span><span class="hm-recent-copy"><strong>${esc(row.description)}</strong><small>${esc(row.category)} · ${new Date(row.spent_on+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'})}${row.pending?' · Pending sync':''}</small></span><strong class="hm-recent-amount">${window.Region.money(row.amount)}</strong></div>`).join('') : '<p class="hm-empty">No expenses match this filter.</p>'}
    </section>`;
  }

  function loansHtml() {
    if (!Array.isArray(state.loans)) return '';
    const loans=state.loans;
    const total=loans.reduce((sum,loan)=>sum+window.Settle.loanRecovery(loan).outstandingCents,0)/100;
    return `<section class="hm-card hm-loans-card">
      <div class="hm-card-head"><h2>Loans Given</h2><button type="button" class="hm-add" data-go="expenses">Manage</button></div>
      <div class="hm-loans-total"><small>Still owed to you</small><strong>${window.Region.money(total)}</strong></div>
      ${loans.length?loans.slice(0,3).map(loan=>{const balance=window.Settle.loanRecovery(loan);return `<div class="hm-loan-row"><span><strong>${esc(loan.borrower_name)}</strong><small>${loan.relationship==='family'?'Family':'Friend'} · ${loan.due_on?'Due '+new Date(loan.due_on+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'}):'No due date'}</small></span><strong>${window.Region.money(balance.outstandingCents/100)}</strong></div>`;}).join(''):'<p class="hm-empty">No loans recorded.</p>'}
      <small class="hm-dues-note">Loans are tracked separately and never included in expense totals.</small>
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
        <span><strong>${esc(title(s))}</strong><small>${esc(s.person || 'Household')} · ${esc(timeRange(s))}</small></span></div>`).join('') || '<p class="hm-empty">No entries match.</p>'}</div>
      ${rows.length > 60 ? '<p class="hm-empty">Showing the first 60. Narrow the dates to see others.</p>' : ''}`;
  }

  function overviewHtml() {
    const options = (values, selected) => values.map(v => `<option ${selected === v ? 'selected' : ''}>${esc(v)}</option>`).join('');
    const people = [...new Set(state.rows.map(s => s.person).filter(Boolean))].sort();
    const types = [...new Set(state.rows.map(s => s.entry_type || 'Shift'))].sort();
    const multiMember = Number(window.DB?.currentHouseholdMemberCount || 1) > 1;
    return `<section class="hm-card">
      <button type="button" class="hm-toggle" data-overview aria-expanded="${state.open}"><span><h2>${multiMember ? 'Household roster overview' : 'My roster overview'}</h2><small>${multiMember ? "Everyone's entries, filters and export" : 'Your entries and export'}</small></span><b>${state.open ? 'Hide' : 'Show'}</b></button>
      ${state.open ? `<div class="hm-filters">
          <label>From<input type="date" data-filter="from" value="${esc(state.from)}"></label>
          <label>To<input type="date" data-filter="to" value="${esc(state.to)}"></label>
          <label>Person<select data-filter="person"><option value="all">Everyone</option>${options(people, state.person)}</select></label>
          <label>Type<select data-filter="type"><option value="all">All types</option>${options(types, state.type)}</select></label>
          <label class="hm-wide">Search<input type="search" data-filter="search" placeholder="Company, person or note" value="${esc(state.search)}"></label>
        </div>
        <div class="hm-tools"><button type="button" data-reset>Reset filters</button><details class="hm-export"><summary>Export roster</summary><div><button type="button" data-export="csv">Export CSV</button><button type="button" data-export="ics">Export calendar</button></div></details></div>
        <div data-overview-list>${listHtml()}</div>` : ''}
    </section>`;
  }

  function focusBridge() {
    const input = document.createElement('input');
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(input); input.focus();
    return input;
  }
  function focusWhenReady(selector, bridge, tries = 40) {
    const target = document.querySelector(selector);
    if (target && target.offsetParent) { target.focus(); bridge.remove(); }
    else if (tries) setTimeout(() => focusWhenReady(selector, bridge, tries - 1), 100);
    else bridge.remove();
  }

  function render() {
    const root = $('view-home'); if (!root) return;
    const now = new Date(), today = iso(now);
    const mine = state.rows.filter(isMine);
    root.innerHTML = `<div class="home-page">${heroHtml(mine, today, now)}${weekHtml(mine, today)}${actionsHtml()}${duesHtml(today)}${recentExpensesHtml()}${loansHtml()}${upcomingHtml(today, now)}${overviewHtml()}</div>`;

    root.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => {
      const { go, add, date } = button.dataset;
      if (go === 'ai') return window.AIWidget?.openPage?.();
      if (go === 'chat') { window.AIView?.setMode?.('household'); return window.AIWidget?.open?.(); }
      // Shortcuts open the exact form, not just the page.
      if (add === 'shift') window.RosterView?.openAdd?.();
      else if (add === 'expense') window.ExpensesView?.openAdd?.();
      else if (add === 'recurring') window.ExpensesView?.openRecurring?.();
      else if (add === 'reminder') window.RemindersView?.openAdd?.();
      else if (date) window.RosterView?.goTo?.(date);
      // Focused inside the tap so the iPhone keyboard can open.
      const bridge = add === 'shopping' ? focusBridge() : null;
      if (bridge) { const view = $('view-shopping'); if (view) view.innerHTML = ''; }
      document.querySelector(`.nav-item[data-tab="${go}"]`)?.click();
      if (bridge) focusWhenReady('#shop-input', bridge);
    }));
    root.querySelectorAll('[data-pay-due]').forEach(button=>button.addEventListener('click',async()=>{
      const item=state.recurring?.find(x=>x.id===button.dataset.payDue); if(!item || button.disabled)return;
      if(!await window.UI.confirm(`Mark ${item.description} (${window.Region.money(item.amount)}) as paid for ${item.next_due}?`,'Mark paid'))return;
      button.disabled=true;
      try { const result=await window.DB.markRecurringPaid(item); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await refresh(); }
      catch(err) { window.UI.notify(err.message); button.disabled=false; }
    }));
    root.querySelectorAll('[data-due-horizon]').forEach(button=>button.addEventListener('click',()=>{state.dueHorizonDays=Number(button.dataset.dueHorizon);render();}));
    root.querySelectorAll('[data-recent-filter]').forEach(button=>button.addEventListener('click',()=>{state.recentFilter=button.dataset.recentFilter;render();}));
    root.querySelector('[data-more]')?.addEventListener('click', () => { state.moreUpcoming = !state.moreUpcoming; render(); });
    root.querySelector('[data-overview]')?.addEventListener('click', () => {
      state.open = !state.open;
      try { localStorage.setItem('couple_pwa_home_overview_open', String(state.open)); } catch (_) {}
      render();
    });
    const redrawList = () => { const list = root.querySelector('[data-overview-list]'); if (list) list.innerHTML = listHtml(); };
    root.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('input', () => { state[el.dataset.filter] = el.value; redrawList(); }));
    root.querySelector('[data-reset]')?.addEventListener('click', () => { Object.assign(state, { from: '', to: '', person: 'all', type: 'all', search: '' }); render(); });
    root.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
      const rows = filtered().map(s => ({ ...s, company: title(s) }));
      if (b.dataset.export === 'ics') return window.PayUtils.exportICS(rows);
      const quote = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = [['Date','Person','Type','Company / label','Start','End','Hours'], ...rows.map(s => [s.shift_date, s.person, s.entry_type || 'Shift', s.company, s.start_time, s.end_time, hours(s).toFixed(2)])];
      const url = URL.createObjectURL(new Blob([lines.map(r => r.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = 'our-roster.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
  }

  async function refresh() {
    const root = $('view-home'); if (!root) return;
    if (!root.querySelector('.home-page')) root.innerHTML = '<div class="hm-empty">Loading your day…</div>';
    try {
      const [rows, reminders, shopping, recurring, expenses, loans] = await Promise.all([
        window.DB.listShifts(),
        window.DB.listReminders().catch(() => []),
        window.DB.listShopping().catch(() => []),
        window.DB.listRecurring().catch(() => null),
        window.DB.listExpenses().catch(() => []),
        window.DB.listLoans().catch(() => null)
      ]);
      Object.assign(state, { rows, reminders, shopping, recurring, expenses, loans });
      render();
    } catch (err) {
      root.innerHTML = '<div class="hm-empty"><strong>Could not load your roster</strong><br>' + esc(err?.message || 'Please refresh and try again.') + '</div>';
    }
  }
  window.HomeView = { render: refresh, refresh, weekDates: nextSevenDays };
})();
 + pay.toFixed(0) : 'Set rates')}
        ${stat('shopping', 'To buy', toBuy)}
      </section>
      <section class="hm-card">
        <div class="hm-card-head"><h2>Next 7 days</h2><span>${shifts.length} shift${shifts.length === 1 ? '' : 's'}</span></div>
        <div class="hm-week">${week.map(date => {
          const day = shifts.filter(s => s.shift_date === date).sort(byStart);
          const future = day.some(s => date > today || (span(s)?.from && span(s).from > now));
          const d = new Date(date + 'T12:00:00');
          return `<button type="button" class="hm-day${date === today ? ' is-today' : ''}${future ? ' is-working' : ''}" data-go="roster" data-date="${date}" aria-label="${esc(dayLabel(date, today))}: ${day.length ? esc(day.map(s => title(s) + ' ' + timeRange(s)).join(', ')) : 'off'}">
            <small>${d.toLocaleDateString('en-AU', { weekday: 'narrow' })}</small><b>${d.getDate()}</b>
            <i>${day.length ? esc(clock(day[0].start_time)) : 'off'}</i></button>`;
        }).join('')}</div>
      </section>`;
  }

  function actionsHtml() {
    const item = (action, name, label, add) => `<button type="button" data-go="${action}"${add ? ` data-add="${add}"` : ''}><span>${icon(name, 22)}</span>${label}</button>`;
    return `<section class="hm-actions" aria-label="Quick actions">
      ${item('roster', 'calendar', 'Add shift', 'shift')}${item('shopping', 'cart', 'Shopping', 'shopping')}${item('expenses', 'wallet', 'Expense', 'expense')}
      ${item('reminders', 'bell', 'Reminder', 'reminder')}${item('chat', 'chat', 'Chat')}${item('ai', 'sparkle', 'Ask AI')}
    </section>`;
  }

  function upcomingHtml(today, now) {
    const me = String(window.DB.currentPersonName || '').toLowerCase();
    const at = date => new Date(date + 'T12:00:00');
    const reminders = state.reminders
      .filter(r => r.status === 'pending' && new Date(r.remind_at) >= now && ['both', 'all', me].includes(String(r.for_person || 'both').toLowerCase()))
      .map(r => ({ date: iso(new Date(r.remind_at)), name: r.title, kind: 'reminder', go: 'reminders',
        meta: 'Reminder · ' + new Date(r.remind_at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) }));
    const events = state.rows.filter(s => !isShift(s)).map(s => {
      let date = s.shift_date;
      // Birthdays come round every year.
      if (s.entry_type === 'Birthday') { let y = Number(today.slice(0, 4)); date = y + s.shift_date.slice(4); if (date < today) date = (y + 1) + s.shift_date.slice(4); }
      return { date, name: title(s), kind: 'event', go: 'roster', meta: (s.entry_type || 'Event') + ' · ' + timeRange(s) };
    }).filter(x => x.date >= today);
    const holidays = Object.entries(window.Region?.holidays() || {}).filter(([d]) => d >= today).sort().slice(0, 2)
      .map(([date, name]) => ({ date, name, kind: 'holiday', go: 'roster', meta: 'Public holiday' }));
    const paydays = (window.PayView?.upcomingPaydays?.() || []).map(p => ({ date: p.date, name: 'Payday: ' + p.company, kind: 'payday', go: 'pay', meta: 'Pay cycle' }));
    const sorted = [...reminders, ...events, ...holidays, ...paydays].sort((a, b) => a.date.localeCompare(b.date));
    const items = sorted;
    const UPCOMING = 3;
    const shown = state.moreUpcoming ? items : items.slice(0, UPCOMING);
    const away = date => { const n = Math.round((at(date) - at(today)) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days'; };
    return `<section class="hm-card">
      <div class="hm-card-head"><h2>Coming up</h2><button type="button" class="hm-add" data-go="reminders" data-add="reminder">+ Reminder</button></div>
      ${items.length ? shown.map(x => `<button type="button" class="hm-event is-${x.kind}" data-go="${x.go}" ${x.go === 'roster' ? `data-date="${x.date}"` : ''}>
          <span class="hm-date-badge"><b>${at(x.date).getDate()}</b><small>${at(x.date).toLocaleDateString('en-AU', { month: 'short' })}</small></span>
          <span class="hm-event-text"><strong>${esc(x.name)}</strong><small>${esc(x.meta)}${x.date.slice(0, 4) !== today.slice(0, 4) ? ' · ' + x.date.slice(0, 4) : ''}</small></span>
          <em>${away(x.date)}</em></button>`).join('')
        : '<p class="hm-empty">Nothing coming up yet.</p>'}
      ${items.length > UPCOMING ? `<button type="button" class="hm-more" data-more aria-expanded="${state.moreUpcoming}">${state.moreUpcoming ? 'Show less' : `Show ${items.length - UPCOMING} more`}</button>` : ''}
    </section>`;
  }

  function dueInLabel(date, today) {
    const days=Math.round((new Date(date+'T00:00:00Z')-new Date(today+'T00:00:00Z'))/86400000);
    return days<0?`Overdue ${Math.abs(days)}d`:days===0?'Due today':days===1?'Due tomorrow':`Due in ${days}d`;
  }

  function duesHtml(today) {
    if (!Array.isArray(state.recurring)) return '';
    const horizon=state.dueHorizonDays||14;
    const summary = window.Settle.dueSummary(state.recurring, today, horizon);
    const money = value => window.Region.money(value);
    const gap = summary.neededCents / 100;
    const pace = gap / horizon;
    const names = summary.upcoming.slice(0,3).map(x=>x.description).join(', ');
    return `<section class="hm-card hm-dues-card">
      <div class="hm-card-head"><h2>Upcoming Bills</h2><button type="button" class="hm-add" data-go="expenses" data-add="recurring">+ Add bill</button></div>
      <div class="hm-horizon-tabs" role="group" aria-label="Upcoming bill period">${[7,14,30].map(days=>`<button type="button" data-due-horizon="${days}" class="${horizon===days?'active':''}">${days} days</button>`).join('')}</div>
      <div class="hm-dues-totals"><div><small>Due in next ${horizon} days</small><strong>${money(summary.totalCents/100)}</strong></div><div><small>Funding gap</small><strong>${money(gap)}</strong></div></div>
      <div class="hm-dues-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.progress}"><span style="width:${summary.progress}%"></span></div>
      <div class="hm-dues-pace">${summary.totalCents ? `${summary.progress}% funded · ${gap ? `${money(gap)} still needed for ${esc(names || 'upcoming bills')} (about ${money(pace)} per day).` : 'Your upcoming bills are fully funded.'}` : `No active bills due in the next ${horizon} days.`}</div>
      ${summary.upcoming.length ? summary.upcoming.map(item=>`<div class="hm-due-row">
        <span class="hm-category-symbol" aria-hidden="true">${window.Settle.categorySymbol(item.category)}</span><span class="hm-due-date">${esc(dueInLabel(item.next_due,today))}</span><span class="hm-due-name"><strong>${esc(item.description)}</strong><small>${esc(item.category)} · ${esc(item.billing_cycle||'monthly')}${Number(item.covered_amount||0)>0?' · '+money(item.covered_amount)+' set aside':''}</small></span>
        <strong class="hm-due-amount">${money(item.amount)}</strong><button type="button" class="hm-due-paid" data-pay-due="${esc(item.id)}">Mark Paid</button>
      </div>`).join('') : '<p class="hm-empty">No active bills in this period.</p>'}
      <small class="hm-dues-note">Bills are listed by due date. Mark Paid records the expense and advances its next due date.</small>
    </section>`;
  }

  function recentExpensesHtml() {
    const all=(state.expenses||[]).filter(row=>window.Settle.isSpending(row));
    const isFixed=row=>row.expense_type==='fixed'||Boolean(row.recurring_id);
    const rows=all.filter(row=>state.recentFilter==='all'||(state.recentFilter==='fixed'&&isFixed(row))||(state.recentFilter==='variable'&&!isFixed(row))||(state.recentFilter==='pending'&&row.pending)).slice(0,4);
    const totals=Object.entries(all.reduce((map,row)=>{const key=row.category||'General';map[key]=(map[key]||0)+Number(row.amount||0);return map;},{})).sort((a,b)=>b[1]-a[1]).slice(0,4);
    return `<section class="hm-card hm-recent-expenses">
      <div class="hm-card-head"><h2>Recent Expenses</h2><button type="button" class="hm-add" data-go="expenses">View all</button></div>
      <div class="hm-recent-filters" role="group" aria-label="Filter recent expenses">${[['all','All'],['fixed','Fixed'],['variable','Variable'],['pending','Pending Sync']].map(([value,label])=>`<button type="button" data-recent-filter="${value}" class="${state.recentFilter===value?'active':''}">${label}</button>`).join('')}</div>
      <div class="hm-category-totals">${totals.map(([name,value])=>`<span><small>${esc(name)}</small><strong>${window.Region.money(value)}</strong></span>`).join('')}</div>
      ${rows.length ? rows.map(row=>`<div class="hm-recent-row"><span class="hm-category-symbol" aria-hidden="true">${window.Settle.categorySymbol(row.category)}</span><span class="hm-recent-copy"><strong>${esc(row.description)}</strong><small>${esc(row.category)} · ${new Date(row.spent_on+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'})}${row.pending?' · Pending sync':''}</small></span><strong class="hm-recent-amount">${window.Region.money(row.amount)}</strong></div>`).join('') : '<p class="hm-empty">No expenses match this filter.</p>'}
    </section>`;
  }

  function loansHtml() {
    if (!Array.isArray(state.loans)) return '';
    const loans=state.loans;
    const total=loans.reduce((sum,loan)=>sum+window.Settle.loanRecovery(loan).outstandingCents,0)/100;
    return `<section class="hm-card hm-loans-card">
      <div class="hm-card-head"><h2>Loans Given</h2><button type="button" class="hm-add" data-go="expenses">Manage</button></div>
      <div class="hm-loans-total"><small>Still owed to you</small><strong>${window.Region.money(total)}</strong></div>
      ${loans.length?loans.slice(0,3).map(loan=>{const balance=window.Settle.loanRecovery(loan);return `<div class="hm-loan-row"><span><strong>${esc(loan.borrower_name)}</strong><small>${loan.relationship==='family'?'Family':'Friend'} · ${loan.due_on?'Due '+new Date(loan.due_on+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'}):'No due date'}</small></span><strong>${window.Region.money(balance.outstandingCents/100)}</strong></div>`;}).join(''):'<p class="hm-empty">No loans recorded.</p>'}
      <small class="hm-dues-note">Loans are tracked separately and never included in expense totals.</small>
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
        <span><strong>${esc(title(s))}</strong><small>${esc(s.person || 'Household')} · ${esc(timeRange(s))}</small></span></div>`).join('') || '<p class="hm-empty">No entries match.</p>'}</div>
      ${rows.length > 60 ? '<p class="hm-empty">Showing the first 60. Narrow the dates to see others.</p>' : ''}`;
  }

  function overviewHtml() {
    const options = (values, selected) => values.map(v => `<option ${selected === v ? 'selected' : ''}>${esc(v)}</option>`).join('');
    const people = [...new Set(state.rows.map(s => s.person).filter(Boolean))].sort();
    const types = [...new Set(state.rows.map(s => s.entry_type || 'Shift'))].sort();
    const multiMember = Number(window.DB?.currentHouseholdMemberCount || 1) > 1;
    return `<section class="hm-card">
      <button type="button" class="hm-toggle" data-overview aria-expanded="${state.open}"><span><h2>${multiMember ? 'Household roster overview' : 'My roster overview'}</h2><small>${multiMember ? "Everyone's entries, filters and export" : 'Your entries and export'}</small></span><b>${state.open ? 'Hide' : 'Show'}</b></button>
      ${state.open ? `<div class="hm-filters">
          <label>From<input type="date" data-filter="from" value="${esc(state.from)}"></label>
          <label>To<input type="date" data-filter="to" value="${esc(state.to)}"></label>
          <label>Person<select data-filter="person"><option value="all">Everyone</option>${options(people, state.person)}</select></label>
          <label>Type<select data-filter="type"><option value="all">All types</option>${options(types, state.type)}</select></label>
          <label class="hm-wide">Search<input type="search" data-filter="search" placeholder="Company, person or note" value="${esc(state.search)}"></label>
        </div>
        <div class="hm-tools"><button type="button" data-reset>Reset filters</button><details class="hm-export"><summary>Export roster</summary><div><button type="button" data-export="csv">Export CSV</button><button type="button" data-export="ics">Export calendar</button></div></details></div>
        <div data-overview-list>${listHtml()}</div>` : ''}
    </section>`;
  }

  function focusBridge() {
    const input = document.createElement('input');
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(input); input.focus();
    return input;
  }
  function focusWhenReady(selector, bridge, tries = 40) {
    const target = document.querySelector(selector);
    if (target && target.offsetParent) { target.focus(); bridge.remove(); }
    else if (tries) setTimeout(() => focusWhenReady(selector, bridge, tries - 1), 100);
    else bridge.remove();
  }

  function render() {
    const root = $('view-home'); if (!root) return;
    const now = new Date(), today = iso(now);
    const mine = state.rows.filter(isMine);
    root.innerHTML = `<div class="home-page">${heroHtml(mine, today, now)}${weekHtml(mine, today)}${actionsHtml()}${duesHtml(today)}${recentExpensesHtml()}${loansHtml()}${upcomingHtml(today, now)}${overviewHtml()}</div>`;

    root.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => {
      const { go, add, date } = button.dataset;
      if (go === 'ai') return window.AIWidget?.openPage?.();
      if (go === 'chat') { window.AIView?.setMode?.('household'); return window.AIWidget?.open?.(); }
      // Shortcuts open the exact form, not just the page.
      if (add === 'shift') window.RosterView?.openAdd?.();
      else if (add === 'expense') window.ExpensesView?.openAdd?.();
      else if (add === 'recurring') window.ExpensesView?.openRecurring?.();
      else if (add === 'reminder') window.RemindersView?.openAdd?.();
      else if (date) window.RosterView?.goTo?.(date);
      // Focused inside the tap so the iPhone keyboard can open.
      const bridge = add === 'shopping' ? focusBridge() : null;
      if (bridge) { const view = $('view-shopping'); if (view) view.innerHTML = ''; }
      document.querySelector(`.nav-item[data-tab="${go}"]`)?.click();
      if (bridge) focusWhenReady('#shop-input', bridge);
    }));
    root.querySelectorAll('[data-pay-due]').forEach(button=>button.addEventListener('click',async()=>{
      const item=state.recurring?.find(x=>x.id===button.dataset.payDue); if(!item || button.disabled)return;
      button.disabled=true;
      try { const result=await window.DB.markRecurringPaid(item); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await refresh(); }
      catch(err) { window.UI.notify(err.message); button.disabled=false; }
    }));
    root.querySelectorAll('[data-due-horizon]').forEach(button=>button.addEventListener('click',()=>{state.dueHorizonDays=Number(button.dataset.dueHorizon);render();}));
    root.querySelectorAll('[data-recent-filter]').forEach(button=>button.addEventListener('click',()=>{state.recentFilter=button.dataset.recentFilter;render();}));
    root.querySelector('[data-more]')?.addEventListener('click', () => { state.moreUpcoming = !state.moreUpcoming; render(); });
    root.querySelector('[data-overview]')?.addEventListener('click', () => {
      state.open = !state.open;
      try { localStorage.setItem('couple_pwa_home_overview_open', String(state.open)); } catch (_) {}
      render();
    });
    const redrawList = () => { const list = root.querySelector('[data-overview-list]'); if (list) list.innerHTML = listHtml(); };
    root.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('input', () => { state[el.dataset.filter] = el.value; redrawList(); }));
    root.querySelector('[data-reset]')?.addEventListener('click', () => { Object.assign(state, { from: '', to: '', person: 'all', type: 'all', search: '' }); render(); });
    root.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
      const rows = filtered().map(s => ({ ...s, company: title(s) }));
      if (b.dataset.export === 'ics') return window.PayUtils.exportICS(rows);
      const quote = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = [['Date','Person','Type','Company / label','Start','End','Hours'], ...rows.map(s => [s.shift_date, s.person, s.entry_type || 'Shift', s.company, s.start_time, s.end_time, hours(s).toFixed(2)])];
      const url = URL.createObjectURL(new Blob([lines.map(r => r.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = 'our-roster.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
  }

  async function refresh() {
    const root = $('view-home'); if (!root) return;
    if (!root.querySelector('.home-page')) root.innerHTML = '<div class="hm-empty">Loading your day…</div>';
    try {
      const [rows, reminders, shopping, recurring, expenses, loans] = await Promise.all([
        window.DB.listShifts(),
        window.DB.listReminders().catch(() => []),
        window.DB.listShopping().catch(() => []),
        window.DB.listRecurring().catch(() => null),
        window.DB.listExpenses().catch(() => []),
        window.DB.listLoans().catch(() => null)
      ]);
      Object.assign(state, { rows, reminders, shopping, recurring, expenses, loans });
      render();
    } catch (err) {
      root.innerHTML = '<div class="hm-empty"><strong>Could not load your roster</strong><br>' + esc(err?.message || 'Please refresh and try again.') + '</div>';
    }
  }
  window.HomeView = { render: refresh, refresh };
})();
