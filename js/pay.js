(() => {
  const PayUtils = window.PayUtils;
  if (!PayUtils) throw new Error('Pay utilities must load before the Pay screen.');
  const getDayType = PayUtils.getDayType;

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    filterPerson: 'Both', // 'Both' | 'Sachet' | 'Sandhya'
    shifts: []
  };

    function formatDateAU(value) { const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(value||''); }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtMoney(amount) {
    return '$' + (Number(amount) || 0).toLocaleString('en-AU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtHrs(hrs) {
    return (Math.round((Number(hrs) || 0) * 100) / 100).toFixed(2).replace(/\.00$/, '') + ' hrs';
  }

  const calcDurationHours = PayUtils.durationHours;

  function personColor(person,index=0) { if(person==='Sandhya') return '#db2777'; if(person==='Sachet') return '#2563eb'; return ['#0d9488','#7c3aed','#d97706','#0891b2'][index%4]; }
  function buildWeeklyBarChart(shifts, people) {
    const weeks=Array.from({length:5},(_,i)=>({label:`W${i+1}`,full:`Days ${i*7+1}–${Math.min(31,(i+1)*7)}`,total:0,byPerson:{}}));
    for(const s of shifts){const day=parseInt((s.shift_date||'').slice(8,10),10)||1;const w=weeks[Math.min(4,Math.floor((day-1)/7))];w.total+=s._displayPay;w.byPerson[s.person]=(w.byPerson[s.person]||0)+s._displayPay;}
    const maxVal=Math.max(...weeks.map(w=>w.total),100);
    return `<div class="pay-chart-bars">${weeks.map(w=>{const pct=Math.max(0,Math.round(w.total/maxVal*100));return `<div class="pay-bar-col" title="${w.full}: ${fmtMoney(w.total)}"><span class="pay-bar-val">${w.total>0?'$'+Math.round(w.total):'$0'}</span><div class="pay-bar-track"><div class="pay-bar-fill" style="height:${pct}%;">${people.map((person,i)=>{const share=w.total>0?(w.byPerson[person]||0)/w.total*100:0;return share>0?`<div class="pay-bar-seg" style="height:${share}%;background:${personColor(person,i)}"></div>`:''}).join('')}</div></div><span class="pay-bar-label">${w.label}</span></div>`}).join('')}</div><div class="pay-chart-legend">${people.map((person,i)=>`<span><i class="dot" style="background:${personColor(person,i)}"></i>${escapeHtml(person)}</span>`).join('')}</div>`;
  }

  function buildCompanyBreakdown(companyStats, totalPay) {
    if (!companyStats.length) {
      return '<p class="pay-empty">No shifts with hours logged for this month yet.</p>';
    }
    return companyStats
      .map((c) => {
        const share = totalPay > 0 ? Math.round((c.pay / totalPay) * 100) : 0;
        return `
          <div class="pay-comp-row">
            <div class="pay-comp-top">
              <span class="pay-comp-name">
                <span class="dot" style="background:${escapeHtml(c.color)}"></span>
                ${escapeHtml(c.name)}
              </span>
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
    const anchor=schedule.anchorDate || today, freq=schedule.frequency;
    if(freq==='monthly') { const day=Number(anchor.slice(8,10))||1; let d=new Date(`${today.slice(0,7)}-01T12:00:00`); let candidate=localDateOnly(new Date(d.getFullYear(),d.getMonth(),Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()),12)); if(candidate<today) candidate=localDateOnly(new Date(d.getFullYear(),d.getMonth()+1,Math.min(day,new Date(d.getFullYear(),d.getMonth()+2,0).getDate()),12)); return candidate; }
    const step=freq==='daily'?1:freq==='weekly'?7:14; const diff=Math.round((new Date(`${today}T12:00:00`)-new Date(`${anchor}T12:00:00`))/86400000); const jumps=Math.max(0,Math.ceil(diff/step)); let candidate=addDays(anchor,jumps*step); while(candidate<today) candidate=addDays(candidate,step); return candidate;
  }
  function payPeriod(schedule,today=localDateOnly(new Date())) {
    const next=nextPayDate(schedule,today); const freq=schedule.frequency; let previous;
    if(freq==='monthly') { const d=new Date(`${next}T12:00:00`); const prevMonth=new Date(d.getFullYear(),d.getMonth()-1,1,12); const day=Number(schedule.anchorDate.slice(8,10))||1; previous=localDateOnly(new Date(prevMonth.getFullYear(),prevMonth.getMonth(),Math.min(day,new Date(prevMonth.getFullYear(),prevMonth.getMonth()+1,0).getDate()),12)); }
    else previous=addDays(next,-(freq==='daily'?1:freq==='weekly'?7:14));
    return {from:addDays(previous,1),to:next,next};
  }

  async function render() {
    const container = document.getElementById('view-pay');
    if (!container) return;

    state.shifts = await window.DB.listShifts();
    const currentPerson = String(window.DB.currentPersonName || 'Member');
    const people = [...new Set([currentPerson, ...state.shifts.map(s=>String(s.person||'').trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
    if(state.filterPerson!=='Both' && !people.includes(state.filterPerson)) state.filterPerson='Both';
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
      const color = s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb');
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

    const monthShifts = monthShiftsAll.filter(s => state.filterPerson==='Both' || s.person===state.filterPerson);
    const overlapWarnings = PayUtils.findOverlaps(monthShiftsAll);
    const combinedMonthShifts = monthShiftsAll;
    const scheduleSummary = configuredSchedules.map(x => {
      const period=payPeriod(x);
      const amount=state.shifts.filter(s=>s.person===x.person && String(s.company||'').trim().toLowerCase()===String(x.company||'').trim().toLowerCase() && s.shift_date>=period.from && s.shift_date<=period.to && (s.entry_type||'Shift')==='Shift').reduce((sum,s)=>sum+calcDurationHours(s.start_time,s.end_time)*(window.DB.getRateForCompany?.(s.company,getDayType(s.shift_date))||0),0);
      return {...x,...period,amount};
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
    const unpricedShifts = monthShifts.filter(s => !(s._rate > 0));
    const unpricedHours = unpricedShifts.reduce((sum, s) => sum + s._hours, 0);
    const dayTypeStats = ['weekday', 'weekend', 'holiday'].map(type => {
      const rows = monthShifts.filter(s => s._dayType === type);
      return { type, hours: rows.reduce((sum, s) => sum + s._hours, 0), pay: rows.reduce((sum, s) => sum + s._displayPay, 0), count: rows.length };
    });

    container.innerHTML = `
      <div class="pay-hero-card">
        <div class="pay-hero-top">
          <div>
            <div class="pay-hero-label">Estimated pay · ${escapeHtml(monthLabel)}</div>
            <div class="pay-hero-amount">${fmtMoney(totalPay)}</div>
          </div>
          <div class="pay-month-nav">
            <button type="button" id="pay-prev" class="pay-nav-btn" aria-label="Previous month">&#9664;</button>
            <button type="button" id="pay-next" class="pay-nav-btn" aria-label="Next month">&#9654;</button>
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
          return `<article class="pd-item"><div class="pd-date"><b>${next.getDate()}</b><span>${next.toLocaleDateString('en-AU',{month:'short'})}</span></div>
            <div class="pd-info"><strong>${escapeHtml(x.company)}</strong><span>${escapeHtml(x.frequency[0].toUpperCase()+x.frequency.slice(1))}</span><span>${short(x.from)} to ${short(x.to)}</span></div>
            <div class="pd-amt"><b>${fmtMoney(x.amount)}</b><em>${away===0?'Today':away===1?'Tomorrow':'in '+away+' days'}</em></div></article>`;
        }).join('') : '<p class="pay-schedule-empty">No paydays yet. Set a pay cycle under your company below.</p>'}
      </section>

      <div class="pay-person-strip">
        ${people.map((person,i)=>`<button type="button" class="pay-person-card ${state.filterPerson===person?'is-active':''}" data-pay-filter="${escapeHtml(person)}"><span class="dot" style="background:${personColor(person,i)}"></span><div><div class="label">${escapeHtml(person)}</div><div class="val">${fmtMoney(personPay[person]||0)}</div></div></button>`).join('')}
        <button type="button" class="pay-person-card ${state.filterPerson === 'Both' ? 'is-active' : ''}" data-pay-filter="Both"><div><div class="label">Combined</div><div class="val">${fmtMoney(combinedTotalPay)}</div></div></button>
      </div>

      <div class="card">
        <h3 class="pay-card-title">Weekly Earnings Breakdown</h3>
        ${buildWeeklyBarChart(monthShifts, people)}
      </div>

      <section class="card pay-accuracy-card">
        <div class="pay-accuracy-head"><div><span class="pay-insight-kicker">MONTHLY CHECK-IN</span><h3 class="pay-card-title">Pay accuracy &amp; breakdown</h3></div><span class="pay-accuracy-icon">↗</span></div>
        ${unpricedShifts.length ? `<div class="pay-unpriced-warning" role="status"><strong>${fmtHrs(unpricedHours)} need a rate</strong><span>${unpricedShifts.length} shift${unpricedShifts.length===1?'':'s'} have no hourly rate configured, so they currently contribute $0 to this estimate. Add the correct company rate below.</span></div>` : `<div class="pay-priced-ok"><strong>All logged shifts have a rate</strong><span>Every shift in this month has a configured hourly rate.</span></div>`}
        <div class="pay-daytype-grid">${dayTypeStats.map(x=>`<div class="pay-daytype-item"><span>${x.type==='weekday'?'Weekdays':x.type==='weekend'?'Weekends':'Public holidays'}</span><strong>${fmtMoney(x.pay)}</strong><small>${fmtHrs(x.hours)} · ${x.count} shift${x.count===1?'':'s'}</small></div>`).join('')}</div>
        <p class="pay-accuracy-note">Estimates use your saved company rates, before tax. Actual payslips may differ due to breaks, penalties, allowances or payroll adjustments.</p>
      </section>

      <div class="card">
        <h3 class="pay-card-title">Earnings by Company</h3>
        ${buildCompanyBreakdown(companyStats, totalPay)}
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h3 class="pay-card-title" style="margin:0;">Your Company Hourly Rates</h3>
          <span class="pay-saved-badge">Saved Forever</span>
        </div>
        <p class="pay-card-sub">Only companies in your own roster are shown here. Set your weekday, weekend and public holiday rates.</p>

        <div class="pay-rates-list">
          ${allCompanies.length
        ? allCompanies
          .map((c) => {
            const wd = window.DB.getRateForCompany(c.name, 'weekday');
            const we = window.DB.getRateForCompany(c.name, 'weekend');
            const ph = window.DB.getRateForCompany(c.name, 'holiday');
            return `
                      <div class="pay-rate-row" style="flex-direction:column;align-items:stretch;gap:8px;">
                        <span class="pay-comp-name">
                          <span class="dot" style="background:${escapeHtml(c.color)}"></span>
                          ${escapeHtml(c.name)}
                        </span>
                        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
                          <label style="font-size:0.72rem;font-weight:700;color:#475569;">
                            Weekday
                            <input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="weekday" value="${wd > 0 ? wd : ''}" placeholder="0.00" style="width:100%;border:1px solid var(--border);border-radius:8px;background:#fff;padding:6px;text-align:left;" />
                          </label>
                          <label style="font-size:0.72rem;font-weight:700;color:#475569;">
                            Weekend
                            <input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="weekend" value="${we > 0 ? we : ''}" placeholder="0.00" style="width:100%;border:1px solid var(--border);border-radius:8px;background:#fff;padding:6px;text-align:left;" />
                          </label>
                          <label style="font-size:0.72rem;font-weight:700;color:#475569;">
                            Holiday
                            <input type="number" step="0.01" min="0" inputmode="decimal" class="pay-rate-input" data-company="${escapeHtml(c.name)}" data-daytype="holiday" value="${ph > 0 ? ph : ''}" placeholder="0.00" style="width:100%;border:1px solid var(--border);border-radius:8px;background:#fff;padding:6px;text-align:left;" />
                          </label>
                        </div>
                        <div class="company-pay-schedules">
                          ${[currentPerson].map(person=>{const k=`${person.toLowerCase()}|${c.name.toLowerCase()}`;const saved=paySchedules[k]||{};return `<div class="company-pay-schedule" data-schedule-key="${escapeHtml(k)}"><strong>Pay cycle</strong><div class="company-pay-fields"><select class="pay-frequency" data-person="${escapeHtml(person)}" data-company="${escapeHtml(c.name)}"><option value="" ${!saved.frequency?'selected':''}>Not set</option><option value="daily" ${saved.frequency==='daily'?'selected':''}>Daily</option><option value="weekly" ${saved.frequency==='weekly'?'selected':''}>Weekly</option><option value="fortnightly" ${saved.frequency==='fortnightly'?'selected':''}>Fortnightly</option><option value="monthly" ${saved.frequency==='monthly'?'selected':''}>Monthly</option></select><label class="pay-anchor-label">Choose the pay date<input type="date" class="pay-anchor-date" data-person="${escapeHtml(person)}" data-company="${escapeHtml(c.name)}" value="${escapeHtml(saved.anchorDate||'')}" aria-label="Choose the pay date for ${escapeHtml(c.name)}" /></label></div><small>${saved.frequency==='fortnightly'?'Choose one actual payday as the 14-day cycle anchor.':'Reference payday / cycle anchor'}</small></div>`;}).join('')}
                        </div>
                      </div>
                    `;
          })
          .join('')
        : '<p class="pay-empty">Add a shift in Roster or add a company below to set its hourly rate.</p>'
      }
        </div>

      </div>

      <details class="card pay-shift-details"><summary class="pay-card-title">Shift Pay Details · ${monthLabel}<span>Tap to expand</span></summary>
        <div class="pay-shift-list">
          ${monthShifts.length
        ? monthShifts
          .map((s) => {
            const personClass = s.person === 'Sandhya' ? 'is-sandhya' : 'is-sachet';
            const color = s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb');
            const dayBadge = s._dayType === 'holiday' ? 'Holiday' : s._dayType === 'weekend' ? 'Weekend' : 'Weekday';
            return `
                      <div class="pay-shift-item ${personClass}" style="border-left:4px solid ${escapeHtml(color)}">
                        <div class="pay-shift-left">
                          <strong>${escapeHtml(formatDateAU(s.shift_date))} · ${escapeHtml(s.person || 'Sachet')} · ${dayBadge}</strong>
                          <span>${escapeHtml(s.company || 'Shift')} · ${fmtHrs(s._hours)} (${escapeHtml(s.start_time || '')}–${escapeHtml(s.end_time || '')})</span>
                        </div>
                        <div class="pay-shift-right">
                          <strong>${fmtMoney(s._displayPay)}</strong>
                          <span>${s._rate > 0 ? fmtMoney(s._rate) + '/hr' : 'Set rate'}</span>
                        </div>
                      </div>
                    `;
          })
          .join('')
        : '<p class="pay-empty">No shifts found for this month.</p>'
      }
        </div>
      </details>
    `;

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
        state.filterPerson = state.filterPerson === picked && picked !== 'Both' ? 'Both' : picked;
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
        alert(error?.message || errorMessage);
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

    container.querySelectorAll('.pay-rate-input').forEach(input => {
      input.addEventListener('change', async () => {
        const company = input.dataset.company || '';
        const dayType = input.dataset.daytype || 'weekday';
        if (input.dataset.saving === 'true') return;
        input.dataset.saving = 'true';
        input.disabled = true;
        input.setAttribute('aria-busy', 'true');
        try {
          await window.DB.setPayRate(company, { [dayType]: input.value });
          await render();
        } catch (error) {
          alert(error?.message || 'Could not sync pay rate.');
          input.disabled = false;
        } finally {
          delete input.dataset.saving;
          input.removeAttribute('aria-busy');
        }
      });
    });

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
    container.querySelectorAll('.pay-frequency,.pay-anchor-date').forEach(control => {
      control.addEventListener('change', () => runScheduleSave(control));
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
        alert(error?.message || 'Could not sync pay rate.');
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
