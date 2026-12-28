(() => {
  const PayUtils = window.PayUtils;
  if (!PayUtils) throw new Error('Pay utilities must load before the Pay screen.');
  const getDayType = PayUtils.getDayType;

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    filterPerson: 'All', // 'All' or a member name
    shifts: [],
    ratesMode: null // null = auto (collapsed once set), 'shown', 'editing'
  };
  const ratesPref = () => { try { return localStorage.getItem('couple_pwa_rates_view'); } catch { return null; } };
  const setRatesPref = v => { try { localStorage.setItem('couple_pwa_rates_view', v); } catch {} };

    function formatDateAU(value) { const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(value||''); }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(amount) {
    return window.Region.money(amount);
  }

  function fmtHrs(hrs) {
    return (Math.round((Number(hrs) || 0) * 100) / 100).toFixed(2).replace(/\.00$/, '') + ' hrs';
  }

  const calcDurationHours = PayUtils.durationHours;

  function personColor(person) { return window.DB.memberColor(person); }
  function buildWeeklyBarChart(shifts, people) {
    const weeks=Array.from({length:5},(_,i)=>({label:`W${i+1}`,full:`Days ${i*7+1}–${Math.min(31,(i+1)*7)}`,total:0,byPerson:{}}));
    for(const s of shifts){const day=parseInt((s.shift_date||'').slice(8,10),10)||1;const w=weeks[Math.min(4,Math.floor((day-1)/7))];w.total+=s._displayPay;w.byPerson[s.person]=(w.byPerson[s.person]||0)+s._displayPay;}
    const maxVal=Math.max(...weeks.map(w=>w.total),100);
    return `<div class="pay-chart-bars">${weeks.map(w=>{const pct=Math.max(0,Math.round(w.total/maxVal*100));return `<div class="pay-bar-col" title="${w.full}: ${fmtMoney(w.total)}"><span class="pay-bar-val">${w.total>0?window.Region.currencySymbol()+Math.round(w.total):window.Region.currencySymbol()+'0'}</span><div class="pay-bar-track"><div class="pay-bar-fill" style="height:${pct}%;">${people.map((person,i)=>{const share=w.total>0?(w.byPerson[person]||0)/w.total*100:0;return share>0?`<div class="pay-bar-seg" style="height:${share}%;background:${personColor(person,i)}"></div>`:''}).join('')}</div></div><span class="pay-bar-label">${w.label}</span></div>`}).join('')}</div><div class="pay-chart-legend">${people.map((person,i)=>`<span class="company-pill" style="${window.UI.companyVars(personColor(person,i))}">${escapeHtml(person)}</span>`).join('')}</div>`;
  }

  function buildCompanyBreakdown(companyStats, totalPay) {
    if (!companyStats.length) {
      return '<p class="pay-empty">No shifts with hours logged for this month yet.</p>';
    }
    return companyStats
      .map((c) => {
        const share = totalPay > 0 ? Math.min(100, Math.max(0, Math.round((c.pay / totalPay) * 100))) : 0;
        return `
          <div class="pay-comp-row">
            <div class="pay-comp-top">
              <span class="pay-comp-name company-pill" style="${window.UI.companyVars(c.color)}">${escapeHtml(c.name)}</span>
              <span class="pay-comp-amt">${fmtMoney(c.pay)}</span>
            </div>
            <div class="pay-progress-track">
              <div class="pay-progress-fill" style="width:${share}%;background:${escapeHtml(c.color)}"></div>
            </div>
            <div class="pay-comp-sub">
              <span>${c.count} shift${c.count === 1 ? '' : 's'} · ${fmtHrs(c.hours)}</span>
              <span>${c.rate > 0 ? fmtMoney(c.rate) + '/hr avg' : 'Rate not set'} · ${share}%</span>
            </div>
          </div>
        `;
      })
      .join('');
  }


  function localDateOnly(date) { const d=new Date(date); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function addDays(date,days) { const d=new Date(`${date}T12:00:00`); d.setDate(d.getDate()+days); return localDateOnly(d); }
  function nextPayDate(schedule, today=localDateOnly(new Date())) {
    const anchor=/^\d{4}-\d{2}-\d{2}$/.test(schedule.anchorDate || '') && !Number.isNaN(Date.parse(schedule.anchorDate + 'T12:00:00')) ? schedule.anchorDate : today, freq=schedule.frequency;
    if(freq==='monthly') { const day=Number(anchor.slice(8,10))||1; let d=new Date(`${today.slice(0,7)}-01T12:00:00`); let candidate=localDateOnly(new Date(d.getFullYear(),d.getMonth(),Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()),12)); if(candidate<today) candidate=localDateOnly(new Date(d.getFullYear(),d.getMonth()+1,Math.min(day,new Date(d.getFullYear(),d.getMonth()+2,0).getDate()),12)); return candidate; }
    const step=freq==='daily'?1:freq==='weekly'?7:14; const diff=Math.round((new Date(`${today}T12:00:00`)-new Date(`${anchor}T12:00:00`))/86400000); const jumps=Math.max(0,Math.ceil(diff/step)); let candidate=addDays(anchor,jumps*step); while(candidate<today) candidate=addDays(candidate,step); return candidate;
  }
  function payPeriod(schedule,today=localDateOnly(new Date())) {
    const next=nextPayDate(schedule,today); const freq=schedule.frequency; let previous;
    if(freq==='monthly') { const d=new Date(`${next}T12:00:00`); const prevMonth=new Date(d.getFullYear(),d.getMonth()-1,1,12); const day=Number(String(schedule.anchorDate || '').slice(8,10))||1; previous=localDateOnly(new Date(prevMonth.getFullYear(),prevMonth.getMonth(),Math.min(day,new Date(prevMonth.getFullYear(),prevMonth.getMonth()+1,0).getDate()),12)); }
    else previous=addDays(next,-(freq==='daily'?1:freq==='weekly'?7:14));
    return {from:addDays(previous,1),to:next,next};
  }

  async function render() {
    const container = document.getElementById('view-pay');
    if (!container) return;

    const currentPerson = String(window.DB.currentPersonName || '');
    if (!currentPerson) { if (!container.children.length) container.innerHTML = '<p class="label-hint">Loading your pay…</p>'; return; }
    try { state.shifts = await window.DB.listShifts(); }
    catch (err) { container.innerHTML = '<p class="label-hint label-error">' + escapeHtml(err?.message || 'Could not load your pay.') + '</p>'; return; }
    const memberNames = window.DB.members.map(m => String(m.display_name || '').trim()).filter(Boolean);
    const people = [...new Set([currentPerson, ...memberNames, ...state.shifts.map(s=>String(s.person||'').trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
    if(state.filterPerson!=='All' && !people.includes(state.filterPerson)) state.filterPerson='All';
    const monthPrefix = `${state.year}-${String(state.month + 1).padStart(2, '0')}`;
    const monthLabel = new Date(state.year, state.month, 1).toLocaleString('en-AU', {
      month: 'long',
      year: 'numeric'
    });

    // Only collect companies from actual Shifts
    const companyMap = new Map();
    for (const s of state.shifts) {
      if ((s.entry_type || 'Shift') !== 'Shift') continue;
      const clean = String(s.company || '').trim();
      const key = clean.toLowerCase();
      if (!key) continue;
      const existing = companyMap.get(key);
      const isAllLower = clean === clean.toLowerCase();
      const color = window.DB.entryColor(s);
      if (!existing) {
        companyMap.set(key, { key, name: clean, color });
      } else if (existing.name === existing.name.toLowerCase() && !isAllLower) {
        companyMap.set(key, { key, name: clean, color });
      }
    }

      // 1. Make a list of ONLY real shift company names (lowercase)
  const shiftOnlyKeys = new Set(
    state.shifts
      .filter((s) => (s.entry_type || 'Shift') === 'Shift' && s.company)
      .map((s) => String(s.company).trim().toLowerCase())
  );

  // 2. Load all previously saved rates
  const savedRates = window.DB.getPayRates ? window.DB.getPayRates() : {};

  // 3. Only show a saved rate if its name is actually in shiftOnlyKeys
  for (const key of Object.keys(savedRates)) {
    if (shiftOnlyKeys.has(key) && !companyMap.has(key)) {
      const pretty = key.replace(/\b\w/g, (l) => l.toUpperCase());
      companyMap.set(key, { key, name: pretty, color: '#2563eb' });
    }
  }

    // Pay settings are private to the signed-in user and only appear for companies they have shifts with.
    const ownShiftKeys = new Set(state.shifts.filter(s=>s.person===currentPerson && (s.entry_type||'Shift')==='Shift' && s.company).map(s=>String(s.company).trim().toLowerCase()));
    const allCompanies = Array.from(companyMap.values()).filter(c=>ownShiftKeys.has(c.key)).sort((a, b) => a.name.localeCompare(b.name));
    const paySchedules = window.DB.getPaySchedules ? window.DB.getPaySchedules() : {};
    const configuredSchedules = Object.values(paySchedules).filter(x => x && x.company && x.person===currentPerson && x.frequency && ownShiftKeys.has(String(x.company).trim().toLowerCase()));

    const monthShiftsAll = state.shifts
      .filter((s) => (s.shift_date || '').startsWith(monthPrefix) && (s.entry_type || 'Shift') === 'Shift')
      .map((s) => {
        const hours = calcDurationHours(s.start_time, s.end_time);
        const dayType = getDayType(s.shift_date);
        const rate = window.DB.getRateForCompany ? window.DB.getRateForCompany(s.company, dayType) : 0;
        const gross = hours * rate;
        return {
          ...s,
          _hours: hours,
          _dayType: dayType,
          _rate: rate,
          _gross: gross,
          _displayPay: gross
        };
      })
      .sort((a, b) => (b.shift_date || '').localeCompare(a.shift_date || ''));

    const monthShifts = monthShiftsAll.filter(s => PayUtils.matchesPerson(s, state.filterPerson));
    const overlapWarnings = PayUtils.findOverlaps(monthShiftsAll);
    const combinedMonthShifts = monthShiftsAll;
    const scheduleSummary = configuredSchedules.map(x => {
      const period=payPeriod(x);
      const amount=state.shifts.filter(s=>s.person===x.person && String(s.company||'').trim().toLowerCase()===String(x.company||'').trim().toLowerCase() && s.shift_date>=period.from && s.shift_date<=period.to && (s.entry_type||'Shift')==='Shift').reduce((sum,s)=>sum+calcDurationHours(s.start_time,s.end_time)*(window.DB.getRateForCompany?.(s.company,getDayType(s.shift_date))||0),0);
      return {...x,...period,amount,color:companyMap.get(String(x.company||'').trim().toLowerCase())?.color || window.DB.getSavedColorForCompany?.(x.company, state.shifts) || '#2563eb'};
    }).sort((a,b)=>a.next.localeCompare(b.next));

    const totalPay = monthShifts.reduce((sum, s) => sum + s._displayPay, 0);
    const combinedTotalPay = combinedMonthShifts.reduce((sum,s)=>sum+s._displayPay,0);
    const totalHours = monthShifts.reduce((sum, s) => sum + s._hours, 0);
    const personPay = Object.fromEntries(people.map(person=>[person,monthShiftsAll.filter(s=>s.person===person).reduce((sum,s)=>sum+s._displayPay,0)]));
    const avgRate = totalHours > 0 ? totalPay / totalHours : 0;

    const compStatsMap = new Map();
    for (const s of monthShifts) {
      const clean = String(s.company || 'Other').trim();
      const key = clean.toLowerCase();
      if (!compStatsMap.has(key)) {
        const meta = companyMap.get(key) || { name: clean, color: s.color || '#2563eb' };
        compStatsMap.set(key, { name: meta.name, color: s.color || meta.color, hours: 0, pay: 0, count: 0, rate: 0 });
      }
      const stat = compStatsMap.get(key);
      stat.hours += s._hours;
      stat.pay += s._displayPay;
      stat.count += 1;
      stat.rate = stat.hours > 0 ? stat.pay / stat.hours : 0;
    }
    const companyStats = Array.from(compStatsMap.values()).sort((a, b) => b.pay - a.pay || b.hours - a.hours);
    const ratesAllSet = allCompanies.length > 0 && allCompanies.every(c => window.DB.getRateForCompany(c.name, 'weekday') > 0);
    const ratesMode = !ratesAllSet ? 'editing' : (state.ratesMode || (ratesPref() === 'shown' ? 'shown' : 'collapsed'));
    const ratesLocked = ratesMode !== 'editing';

    let __html = `
      <div class="pay-hero-card">
        <div class="pay-hero-top">
          <div>
            <div class="pay-hero-label">Estimated pay · ${escapeHtml(monthLabel)}</div>
            <div class="pay-hero-amount">${fmtMoney(totalPay)}</div>
          </div>
          <div class="pay-month-nav">
            <button type="button" id="pay-prev" class="pay-nav-btn" aria-label="Previous month">&#8249;</button>
            <button type="button" id="pay-next" class="pay-nav-btn" aria-label="Next month">&#8250;</button>
          </div>
        </div>
        <div class="pay-hero-stats">
          <div><span>Hours</span><strong>${fmtHrs(totalHours)}</strong></div>
          <div><span>Shifts</span><strong>${monthShifts.length}</strong></div>
          <div><span>Avg Rate</span><strong>${fmtMoney(avgRate)}/hr</strong></div>
        </div>
      </div>

      <div class="pay-export-actions"><span>Export this month’s pay and roster details</span><div><button type="button" id="pay-export-csv">Export CSV</button><button type="button" id="pay-export-ics">Export ICS</button></div></div>
      ${overlapWarnings.length ? `<section class="pay-overlap-warning" role="status"><strong>${overlapWarnings.length} shift overlap${overlapWarnings.length===1?'':'s'} detected</strong><span>${overlapWarnings.slice(0,4).map(x=>escapeHtml(x.first.person)+': '+escapeHtml(x.first.company||'Shift')+' and '+escapeHtml(x.second.company||'Shift')+' on '+escapeHtml(formatDateAU(x.first.shift_date))).join(' · ')}${overlapWarnings.length>4?' · and more':''}</span></section>` : ''}
      <section class="card pd-card">
        <h3 class="pay-card-title">Payday planner</h3>
        ${scheduleSummary.length ? scheduleSummary.map(x=>{
          const short=v=>new Date(v+'T12:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short'});
          const next=new Date(x.next+'T12:00:00');
          const away=Math.round((next-new Date(localDateOnly(new Date())+'T12:00:00'))/86400000);
          return `<article class="pd-item"><div class="pd-date" style="${window.UI.companyVars(x.color)}"><b>${next.getDate()}</b><span>${next.toLocaleDateString('en-AU',{month:'short'})}</span></div>
            <div class="pd-info"><strong><span class="company-pill" style="${window.UI.companyVars(x.color)}">${escapeHtml(x.company)}</span></strong><span>${escapeHtml(x.frequency[0].toUpperCase()+x.frequency.slice(1))}</span><span>${short(x.from)} to ${short(x.to)}</span></div>
            <div class="pd-amt"><b>${fmtMoney(x.amount)}</b><em>${away===0?'Today':away===1?'Tomorrow':'in '+away+' days'}</em></div></article>`;
        }).join('') : '<p class="pay-schedule-empty">No paydays yet. Set a pay cycle under your company below.</p>'}
      </section>

      <div class="pay-person-strip">
        ${people.map((person,i)=>`<button type="button" class="pay-person-card ${state.filterPerson===person?'is-active':''}" data-pay-filter="${escapeHtml(person)}"><div class="label"><span class="dot" style="background:${personColor(person,i)}"></span>${escapeHtml(person)}</div><div class="val">${fmtMoney(personPay[person]||0)}</div></button>`).join('')}
        <button type="button" class="pay-person-card ${state.filterPerson === 'All' ? 'is-active' : ''}" data-pay-filter="All"><div class="label">Combined</div><div class="val">${fmtMoney(combinedTotalPay)}</div></button>
      </div>

      <div class="card">
        <h3 class="pay-card-title">Weekly Earnings Breakdown</h3>
        ${buildWeeklyBarChart(monthShifts, people)}
      </div>

      <div class="card">
        <h3 class="pay-card-title">Earnings by Company</h3>
        ${buildCompanyBreakdown(companyStats, totalPay)}
      </div>

      <div class="card pay-rates-card">
        <div class="pay-rates-head">
          <h3 class="pay-card-title">Your Company Hourly Rates</h3>
          <span class="pay-saved-badge">Saved Forever</span>
          ${ratesMode === 'collapsed' ? '<button type="button" class="btn-ghost lock-toggle" id="rates-show">Show</button>' : ''}
          ${ratesMode === 'shown' ? '<span class="lock-actions"><button type="button" class="btn-ghost lock-toggle" id="rates-edit">Edit</button><button type="button" class="btn-ghost lock-toggle" id="rates-hide">Hide</button></span>' : ''}
        </div>
        ${ratesMode === 'collapsed' ? '<p class="pay-card-sub">Rates are set and locked. Tap Show to view.</p>' : `<p class="pay-card-sub">Only companies in your own roster are shown here. ${ratesMode === 'shown' ? 'Locked — tap Edit to change.' : 'Set your weekday, weekend and public holiday rates.'}</p>

        <div class="pay-rates-list" ${ratesLocked ? 'aria-readonly="true"' : ''}>
          ${allCompanies.length
        ? allCompanies
          .map((c) => {
            const wd = window.DB.getRateForCompany(c.name, 'weekday');
            const we = window.DB.getRateForCompany(c.name, 'weekend');
            const ph = window.DB.getRateForCompany(c.name, 'holiday');
            return `
                      <div class="pay-rate-row">
                        <span class="pay-comp-name company-pill" style="${window.UI.companyVars(c.color)}">${escapeHtml(c.name)}</span>
                        <div class="pay-rate-fields">
                          <label class="pay-rate-field"><span>Weekday</span><span class="pay-rate-control"><i aria-hidden="true">$</i><input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="weekday" enterkeyhint="done" ${ratesLocked ? 'disabled readonly' : ''} aria-label="Weekday hourly rate for ${escapeHtml(c.name)}" value="${wd > 0 ? wd : ''}" placeholder="0.00" /></span>
                          </label>
                          <label class="pay-rate-field"><span>Weekend</span><span class="pay-rate-control"><i aria-hidden="true">$</i><input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="weekend" enterkeyhint="done" ${ratesLocked ? 'disabled readonly' : ''} aria-label="Weekend hourly rate for ${escapeHtml(c.name)}" value="${we > 0 ? we : ''}" placeholder="0.00" /></span>
                          </label>
                          <label class="pay-rate-field"><span>Holiday</span><span class="pay-rate-control"><i aria-hidden="true">$</i><input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="holiday" enterkeyhint="done" ${ratesLocked ? 'disabled readonly' : ''} aria-label="Holiday hourly rate for ${escapeHtml(c.name)}" value="${ph > 0 ? ph : ''}" placeholder="0.00" /></span>
                          </label>
                        </div>
                        <div class="company-pay-schedules">
                          ${[currentPerson].map(person=>{const k=`${person.toLowerCase()}|${c.name.toLowerCase()}`;const saved=paySchedules[k]||{};return `<div class="company-pay-schedule" data-schedule-key="${escapeHtml(k)}"><div class="company-pay-fields"><label class="pay-frequency-label"><span>Pay cycle</span><select class="pay-frequency" aria-label="Pay cycle for ${escapeHtml(c.name)}" ${ratesLocked ? 'disabled' : ''} data-person="${escapeHtml(person)}" data-company="${escapeHtml(c.name)}"><option value="" ${!saved.frequency?'selected':''}>Not set</option><option value="daily" ${saved.frequency==='daily'?'selected':''}>Daily</option><option value="weekly" ${saved.frequency==='weekly'?'selected':''}>Weekly</option><option value="fortnightly" ${saved.frequency==='fortnightly'?'selected':''}>Fortnightly</option><option value="monthly" ${saved.frequency==='monthly'?'selected':''}>Monthly</option></select></label><label class="pay-anchor-label"><span>Choose the pay date</span><input type="date" class="pay-anchor-date" ${ratesLocked ? 'disabled readonly' : ''} data-person="${escapeHtml(person)}" data-company="${escapeHtml(c.name)}" value="${escapeHtml(saved.anchorDate||'')}" aria-label="Choose the pay date for ${escapeHtml(c.name)}" /></label></div><small>${saved.frequency==='fortnightly'?'One actual payday = 14-day anchor.':'Reference payday / anchor.'}</small></div>`;}).join('')}
                        </div>
                      </div>
                    `;
          })
          .join('')
        : '<p class="pay-empty">Add a shift in Roster or add a company below to set its hourly rate.</p>'
      }
        </div>
        ${ratesMode === 'editing' ? '<div class="expense-form-actions lock-save-row"><button type="button" class="btn-ghost" id="rates-cancel">Cancel</button><button type="button" class="btn-primary" id="rates-save">Save</button></div>' : ''}`}

      </div>

      <details class="card pay-shift-details"><summary class="pay-card-title">Shift Pay Details · ${monthLabel}<span>Tap to expand</span></summary>
        <div class="pay-shift-list">
          ${monthShifts.length
        ? monthShifts
          .map((s) => {
            const personClass = '';
            const color = window.DB.entryColor(s);
            const dayBadge = s._dayType === 'holiday' ? 'Holiday' : s._dayType === 'weekend' ? 'Weekend' : 'Weekday';
            const canDeleteShift = s.person === currentPerson || (s.owner_id && s.owner_id === window.DB.currentUser?.id);
            return `
                      <div class="pay-shift-item ${personClass}" style="border-left:4px solid ${escapeHtml(color)}">
                        <div class="pay-shift-left">
                          <strong>${escapeHtml(formatDateAU(s.shift_date))} · ${escapeHtml(s.person || 'Household member')} · ${dayBadge}</strong>
                          <span>${escapeHtml(s.company || 'Shift')} · ${fmtHrs(s._hours)} (${escapeHtml(s.start_time || '')}–${escapeHtml(s.end_time || '')})</span>
                        </div>
                        <div class="pay-shift-right">
                          <strong>${fmtMoney(s._displayPay)}</strong>
                          <span>${s._rate > 0 ? fmtMoney(s._rate) + '/hr' : 'Set rate'}</span>
                        </div>
                        ${canDeleteShift ? `<button type="button" class="pay-shift-delete" tabindex="-1" aria-hidden="true" data-pay-delete-shift="${escapeHtml(s.id)}" aria-label="Delete ${escapeHtml(s.company || 'shift')} on ${escapeHtml(formatDateAU(s.shift_date))}">Delete</button>` : ''}
                      </div>
                    `;
          })
          .join('')
        : '<p class="pay-empty">No shifts found for this month.</p>'
      }
        </div>
      </details>
    `;
    __html += window.LifeView?.payHtml?.() || '';
    if (!window.UI.setHTML(container, __html)) return;
    window.LifeView?.bind?.(container);

    container.querySelectorAll('[data-pay-delete-shift]').forEach(btn => btn.addEventListener('click', async () => {
      const target = monthShifts.find(x => String(x.id) === String(btn.dataset.payDeleteShift));
      if (!target) return;
      if (!await window.UI.confirm(`Delete “${target.company || 'Shift'}” on ${formatDateAU(target.shift_date)}?`)) return;
      btn.disabled = true;
      try { await window.DB.deleteShift(target); await render(); window.HistoryView?.render?.(); }
      catch (error) { window.UI.notify(error?.message || 'Could not delete this shift.'); btn.disabled = false; }
    }));

    container.querySelector('#pay-export-csv')?.addEventListener('click', () => PayUtils.exportCSV(monthShifts, 'our-pay-' + monthPrefix + '.csv'));
    container.querySelector('#pay-export-ics')?.addEventListener('click', () => PayUtils.exportICS(monthShifts, 'our-roster-' + monthPrefix + '.ics'));

    container.querySelector('#pay-prev')?.addEventListener('click', () => {
      const prev = new Date(state.year, state.month - 1, 1);
      state.year = prev.getFullYear();
      state.month = prev.getMonth();
      render();
    });

    container.querySelector('#pay-next')?.addEventListener('click', () => {
      const next = new Date(state.year, state.month + 1, 1);
      state.year = next.getFullYear();
      state.month = next.getMonth();
      render();
    });

    container.querySelectorAll('[data-pay-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.payFilter;
        state.filterPerson = state.filterPerson === picked && picked !== 'All' ? 'All' : picked;
        render();
      });
    });

    const saveControl = async (scope, control, save, errorMessage) => {
      if (scope?.dataset.saving === 'true') return false;
      if (scope) scope.dataset.saving = 'true';
      const controls = scope ? Array.from(scope.querySelectorAll('input,select,button')) : [control];
      controls.forEach(item => { item.disabled = true; });
      if (control) {
        control.dataset.previousText = control.textContent || '';
        if (control.tagName === 'BUTTON') control.textContent = 'Saving…';
        control.setAttribute('aria-busy', 'true');
      }
      try {
        await save();
        await render();
        return true;
      } catch (error) {
        window.UI.notify(error?.message || errorMessage);
        return false;
      } finally {
        if (scope) delete scope.dataset.saving;
        controls.forEach(item => {
          if (item.isConnected) item.disabled = false;
          item.removeAttribute('aria-busy');
        });
        if (control?.isConnected && control.tagName === 'BUTTON') control.textContent = control.dataset.previousText || 'Save';
      }
    };


    const savePaySchedule = async (person, company, frequency, anchorDate) => {
      if (!frequency) {
        const map = window.DB.getPaySchedules();
        delete map[`${person.toLowerCase()}|${company.toLowerCase()}`];
        await window.DB.syncSetting('pay_schedules', map);
        return;
      }
      if (!anchorDate) throw new Error('Choose a confirmed reference payday to anchor this pay cycle.');
      await window.DB.setPaySchedule(person, company, frequency, anchorDate);
    };

    const runScheduleSave = async control => {
      const group = control.closest('.company-pay-schedule');
      const company = control.dataset.company, person = control.dataset.person;
      const frequencyControl = group?.querySelector('.pay-frequency');
      const anchorControl = group?.querySelector('.pay-anchor-date');
      const frequency = frequencyControl?.value || '';
      const anchorDate = anchorControl?.value || '';
      if (!frequency && control.classList.contains('pay-anchor-date')) return;
      await saveControl(group, control, () => savePaySchedule(person, company, frequency, anchorDate), 'Could not save pay cycle.');
    };

    container.querySelector('#rates-show')?.addEventListener('click', () => { state.ratesMode = 'shown'; setRatesPref('shown'); render(); });
    container.querySelector('#rates-hide')?.addEventListener('click', () => { state.ratesMode = 'collapsed'; setRatesPref('collapsed'); render(); });
    container.querySelector('#rates-edit')?.addEventListener('click', () => { state.ratesMode = 'editing'; render(); });
    container.querySelector('#rates-cancel')?.addEventListener('click', () => { state.ratesMode = ratesAllSet ? 'shown' : null; render(); });
    container.querySelector('#rates-save')?.addEventListener('click', async event => {
      const btn = event.currentTarget;
      const inputs = Array.from(container.querySelectorAll('.pay-rate-input'));
      const input = inputs.find(i => i.value !== '' && !(Number(i.value) >= 0));
      if (input) { window.UI.shakeFields?.([input], 'Enter a valid rate.'); return; }
      const schedules = Array.from(container.querySelectorAll('.company-pay-schedule')).map(g => ({
        person: g.querySelector('.pay-frequency')?.dataset.person,
        company: g.querySelector('.pay-frequency')?.dataset.company,
        frequency: g.querySelector('.pay-frequency')?.value || '',
        anchor: g.querySelector('.pay-anchor-date')?.value || ''
      }));
      const badSched = schedules.find(x => x.frequency && !x.anchor);
      if (badSched) { window.UI.notify('Choose a confirmed reference payday to anchor this pay cycle.'); return; }
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        for (const i of inputs) await window.DB.setPayRate(i.dataset.company, { [i.dataset.daytype]: i.value });
        for (const x of schedules) await savePaySchedule(x.person, x.company, x.frequency, x.anchor);
        state.ratesMode = 'collapsed'; setRatesPref('collapsed');
        window.UI.notify('Rates saved and locked.');
        await render();
      } catch (error) {
        window.UI.notify(error?.message || 'Could not sync pay rate.');
        btn.disabled = false; btn.textContent = 'Save';
      }
    });

    container.querySelector('#pay-add-company-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (form.dataset.saving === 'true') return;
      const name = container.querySelector('#pay-new-company')?.value.trim();
      const rate = container.querySelector('#pay-new-rate')?.value;
      if (!name) return;
      form.dataset.saving = 'true';
      const button = form.querySelector('button[type="submit"]');
      if (button) { button.disabled = true; button.textContent = 'Saving…'; }
      try {
        await window.DB.setPayRate(name, rate);
        await render();
      } catch (error) {
        window.UI.notify(error?.message || 'Could not sync pay rate.');
        if (button) { button.disabled = false; button.textContent = 'Add company'; }
        delete form.dataset.saving;
      }
    });
  }

  // Next payday per company for the signed-in person (used by Home).
  function upcomingPaydays() {
    const me = String(window.DB.currentPersonName || 'Member');
    return Object.values(window.DB.getPaySchedules?.() || {}).filter(x => x && x.person === me && x.company && x.frequency && x.frequency !== 'daily')
      .map(x => ({ company: x.company, date: nextPayDate(x) }));
  }

  window.PayView = { render, upcomingPaydays };
})();
