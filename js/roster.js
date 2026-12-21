(() => {
  const PRESET_COLORS = [
    { name: 'Blue', hex: '#2563eb' },
    { name: 'Pink', hex: '#db2777' },
    { name: 'Green', hex: '#16a34a' },
    { name: 'Purple', hex: '#7c3aed' },
    { name: 'Orange', hex: '#ea580c' },
    { name: 'Teal', hex: '#0d9488' },
    { name: 'Amber', hex: '#d97706' },
    { name: 'Red', hex: '#dc2626' }
  ];

  // Australian Public Holidays (National + Victoria) for 2026 & 2027
  const AU_PUBLIC_HOLIDAYS = {
    '2026-01-01': "New Year's Day",
    '2026-01-26': 'Australia Day',
    '2026-03-09': 'Labour Day (VIC)',
    '2026-04-03': 'Good Friday',
    '2026-04-04': 'Easter Saturday (VIC)',
    '2026-04-05': 'Easter Sunday (VIC)',
    '2026-04-06': 'Easter Monday',
    '2026-04-25': 'ANZAC Day',
    '2026-06-08': "King's Birthday (VIC)",
    '2026-09-25': 'AFL Grand Final Friday (VIC)',
    '2026-11-03': 'Melbourne Cup Day (VIC)',
    '2026-12-25': 'Christmas Day',
    '2026-12-26': 'Boxing Day',
    '2026-12-28': 'Boxing Day (Observed)',
    '2027-01-01': "New Year's Day",
    '2027-01-26': 'Australia Day',
    '2027-03-08': 'Labour Day (VIC)',
    '2027-03-26': 'Good Friday',
    '2027-03-27': 'Easter Saturday (VIC)',
    '2027-03-28': 'Easter Sunday (VIC)',
    '2027-03-29': 'Easter Monday',
    '2027-04-25': 'ANZAC Day',
    '2027-04-26': 'ANZAC Day (Observed)',
    '2027-06-14': "King's Birthday (VIC)",
    '2027-11-02': 'Melbourne Cup Day (VIC)',
    '2027-12-25': 'Christmas Day',
    '2027-12-26': 'Boxing Day',
    '2027-12-27': 'Christmas Day (Observed)',
    '2027-12-28': 'Boxing Day (Observed)'
  };

  const MINUTE_STEPS = ['00', '15', '30', '45'];

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedDate: (() => { const n=new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; })(),
    selectedShiftId: null,
    editingShiftId: null,
    selectedColor: '#2563eb',
    filterPerson: 'Both', // 'Both' | 'Sachet' | 'Sandhya'
    shifts: [],
    colorInitialized: false,
    weather: {},
    weatherStatus: 'off',
    weatherEnabled: false,
    nextWeatherEnabled: (() => { try { return localStorage.getItem('roster_next_weather') === '1'; } catch (_) { return false; } })(),
    calendarMarks: (() => { try { return JSON.parse(localStorage.getItem('roster_calendar_marks') || '{}') || {}; } catch (_) { return {}; } })()
  };

  function fmtDate(y, m, d) {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function formatDateAU(value) { const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(value||''); }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showRosterError(error) {
    const message = String(error?.message || error || 'Could not save this entry. Please try again.');
    const isOverlap = /overlap|conflict|23P01/i.test(message) || error?.code === '23P01';
    const friendlyMessage = isOverlap
      ? 'This shift overlaps with another of your own shifts. Choose a different time. Overlaps with the other household member are still allowed.'
      : message;
    document.querySelector('#roster-save-error')?.remove();
    const toast = document.createElement('div');
    toast.id = 'roster-save-error';
    toast.className = 'roster-toast-backdrop';
    toast.setAttribute('role', 'alertdialog');
    toast.setAttribute('aria-live', 'assertive');
    toast.innerHTML = `<div class="roster-toast"><button type="button" class="roster-toast-close" aria-label="Dismiss">×</button><div class="roster-toast-icon">!</div><strong>${isOverlap ? 'Shift time conflict' : 'Could not save shift'}</strong><p>${escapeHtml(friendlyMessage)}</p><button type="button" class="btn-primary roster-toast-ok">Got it</button></div>`;
    document.body.appendChild(toast);
    const close = () => toast.remove();
    toast.querySelector('.roster-toast-close')?.addEventListener('click', close);
    toast.querySelector('.roster-toast-ok')?.addEventListener('click', close);
    toast.addEventListener('click', e => { if (e.target === toast) close(); });
  }

  function clearRosterError() {
    document.querySelector('#roster-save-error')?.remove();
  }

  function to12Hour(timeStr) {
    if (!timeStr) return '';
    if (/am|pm/i.test(timeStr)) return timeStr.trim().toUpperCase();
    const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return timeStr;
    let hour = parseInt(match[1], 10);
    const min = match[2];
    const period = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12;
    return `${hour}:${min} ${period}`;
  }

  function parseTime12Parts(timeStr, fallbackHr, fallbackMin, fallbackAp) {
    const formatted = to12Hour(timeStr);
    const match = formatted.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return { hr: fallbackHr, min: fallbackMin, ap: fallbackAp };
    const rawMin = match[2];
    const closestMin = rawMin; // Preserve an existing exact minute when editing older shifts.
    return { hr: String(parseInt(match[1], 10)), min: closestMin, ap: match[3].toUpperCase() };
  }

  function parseToMinutes(timeStr) {
    if (!timeStr) return 9999;
    const m12 = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10) % 12;
      if (m12[3].toUpperCase() === 'PM') h += 12;
      return h * 60 + parseInt(m12[2], 10);
    }
    const m24 = timeStr.match(/^(\d{1,2}):(\d{2})$/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    return 9999;
  }

  function formatTimeRange(s) {
    const start = to12Hour(s.start_time);
    const end = to12Hour(s.end_time);
    if (start && end) return `${start} – ${end}`;
    return start || end || '';
  }

  function isWorkShift(entry) {
    return (entry.entry_type || 'Shift') === 'Shift';
  }

  function buildHourOptions(selected) {
    return Array.from({ length: 12 }, (_, i) => { const h=i+1; return `<option value="${h}" ${String(selected)===String(h)?'selected':''}>${h}</option>`; }).join('');
  }
  function buildMinOptions(selected) {
    const values = [...new Set([...MINUTE_STEPS, String(selected).padStart(2,'0')])].sort((a,b)=>Number(a)-Number(b));
    return values.map(m=>`<option value="${m}" ${String(selected)===m?'selected':''}>${m}</option>`).join('');
  }
  function renderTimeStepper(prefix, hr, min, ap) {
    return `<div class="time-picker" data-time-prefix="${prefix}">
      <input type="hidden" id="${prefix}-hr" value="${hr}"><input type="hidden" id="${prefix}-min" value="${min}"><input type="hidden" id="${prefix}-ap" value="${ap}">
      <button type="button" class="time-open-button" data-time-open="${prefix}" aria-label="Choose ${prefix} time"><span class="time-open-value">${hr}:${min} ${ap}</span><span class="time-open-hint">Tap to choose</span><span class="time-open-chevron">⌄</span></button>
    </div>`;
  }
  function readTime12(prefix, root) {
    const h=root.querySelector(`#${prefix}-hr`)?.value, m=root.querySelector(`#${prefix}-min`)?.value, ap=root.querySelector(`#${prefix}-ap`)?.value;
    return h && m && ap ? `${h}:${m} ${ap}` : '';
  }
  function openTimePicker(prefix, root) {
    document.querySelector('#time-picker-overlay')?.remove();
    const hour=root.querySelector(`#${prefix}-hr`)?.value || '7';
    const minute=root.querySelector(`#${prefix}-min`)?.value || '00';
    const period=root.querySelector(`#${prefix}-ap`)?.value || 'AM';
    const overlay=document.createElement('div'); overlay.id='time-picker-overlay'; overlay.className='time-modal-backdrop';
    overlay.innerHTML=`<section class="time-modal" role="dialog" aria-modal="true" aria-label="Choose ${prefix} time"><div class="time-modal-head"><div><span class="eyebrow">${prefix.includes('start')?'START TIME':'END TIME'}</span><h3>Choose a time</h3></div><button type="button" class="time-modal-close" aria-label="Close">×</button></div><div class="time-modal-preview"><span data-preview-hour>${hour}</span><b>:</b><span data-preview-minute>${minute}</span><span data-preview-period>${period}</span></div><div class="time-wheel-columns"><div class="time-wheel-column"><div class="time-modal-label">Hour</div><div class="time-option-grid hours">${Array.from({length:12},(_,i)=>i+1).map(h=>`<button type="button" data-hour="${h}" class="${String(h)===hour?'active':''}">${h}</button>`).join('')}</div></div><div class="time-wheel-column"><div class="time-modal-label">Minutes</div><div class="time-option-grid minutes">${MINUTE_STEPS.map(m=>`<button type="button" data-minute="${m}" class="${m===minute?'active':''}">${m}</button>`).join('')}</div></div><div class="time-wheel-column"><div class="time-modal-label">AM / PM</div><div class="time-option-grid periods"><button type="button" data-period="AM" class="${period==='AM'?'active':''}">AM</button><button type="button" data-period="PM" class="${period==='PM'?'active':''}">PM</button></div></div></div><button type="button" class="btn-primary time-modal-apply">Use this time</button></section>`;
    document.body.appendChild(overlay);
    let h=hour,m=minute,ap=period;
    const update=()=>{ overlay.querySelector('[data-preview-hour]').textContent=h; overlay.querySelector('[data-preview-minute]').textContent=m; overlay.querySelector('[data-preview-period]').textContent=ap; overlay.querySelectorAll('[data-hour]').forEach(b=>b.classList.toggle('active',b.dataset.hour===h)); overlay.querySelectorAll('[data-minute]').forEach(b=>b.classList.toggle('active',b.dataset.minute===m)); overlay.querySelectorAll('[data-period]').forEach(b=>b.classList.toggle('active',b.dataset.period===ap)); };
    overlay.addEventListener('click',e=>{if(e.target===overlay){overlay.remove();return;} const b=e.target.closest('button'); if(!b)return; if(b.dataset.hour){h=b.dataset.hour;update();} else if(b.dataset.minute){m=b.dataset.minute;update();} else if(b.dataset.period){ap=b.dataset.period;update();} else if(b.classList.contains('time-modal-close')||b===overlay){overlay.remove();} else if(b.classList.contains('time-modal-apply')){root.querySelector(`#${prefix}-hr`).value=h;root.querySelector(`#${prefix}-min`).value=m;root.querySelector(`#${prefix}-ap`).value=ap; const v=root.querySelector(`[data-time-open="${prefix}"] .time-open-value`) || root.querySelector(`[data-time-open-edit="${prefix}"] .time-open-value`); if(v)v.textContent=`${h}:${m} ${ap}`; overlay.remove();}});
  }

  function openTimePickerForEdit(prefix, form) {
    const hr=form.querySelector(`.${prefix}-hr`), min=form.querySelector(`.${prefix}-min`), ap=form.querySelector(`.${prefix}-ap`);
    const fake={querySelector:(sel)=>{ if(sel===`#${prefix}-hr`)return hr;if(sel===`#${prefix}-min`)return min;if(sel===`#${prefix}-ap`)return ap;if(sel===`[data-time-open=\"${prefix}\"] .time-open-value`)return form.querySelector(`[data-time-open-edit=\"${prefix}\"] .time-open-value`);if(sel===`[data-time-open-edit=\"${prefix}\"] .time-open-value`)return form.querySelector(`[data-time-open-edit=\"${prefix}\"] .time-open-value`);return null; }};
    openTimePicker(prefix,fake);
    const overlay=document.querySelector('#time-picker-overlay');
  }

  function renderEditTime(prefix, parts) { return `<div class="time-picker" data-time-prefix="${prefix}"><input type="hidden" class="${prefix}-hr" value="${parts.hr}"><input type="hidden" class="${prefix}-min" value="${parts.min}"><input type="hidden" class="${prefix}-ap" value="${parts.ap}"><button type="button" class="time-open-button" data-time-open-edit="${prefix}"><span class="time-open-value">${parts.hr}:${parts.min} ${parts.ap}</span><span class="time-open-hint">Tap to choose</span><span class="time-open-chevron">⌄</span></button></div>`; }

  async function loadWeather() {
    if (!navigator.geolocation) { state.weatherStatus='error'; alert('Weather needs location access, which this browser does not support.'); return; }
    state.weatherStatus='loading';
    try {
      const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:12000,maximumAge:3600000}));
      const url=`https://api.open-meteo.com/v1/forecast?latitude=${pos.coords.latitude}&longitude=${pos.coords.longitude}&daily=weather_code,temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=16`;
      const res=await fetch(url); if(!res.ok) throw new Error('Forecast service unavailable.'); const data=await res.json();
      const icons=(code)=>code===0?'☀️':code<=2?'🌤️':code===3?'☁️':code<=48?'🌫️':code<=67||code>=80&&code<=82?'🌧️':(code<=77||code===85||code===86)?'🌨️':code>=95?'⛈️':'🌤️';
      const desc=(code)=>code===0?'Sunny':code<=2?'Partly cloudy':code===3?'Cloudy':code<=48?'Foggy':code<=67||code>=80&&code<=82?'Rain':(code<=77||code===85||code===86)?'Snow':code>=95?'Thunderstorms':'Mixed';
      state.weather={}; (data.daily?.time||[]).forEach((date,i)=>{const code=Number(data.daily.weather_code[i]??3); const description=desc(code); state.weather[date]={icon:icons(code),description,kind:/rain|thunder/i.test(description)?'rainy':/sunny|partly/i.test(description)?'sunny':'cloudy',temp:data.daily.temperature_2m_max?.[i],rain:data.daily.precipitation_probability_max?.[i]};});
      state.weatherStatus='ready';
    } catch(err) { state.weatherStatus='error'; alert(err?.code===1?'Allow location access to show your local forecast.':(err.message||'Could not load weather forecast.')); }
  }

  async function render() {
    const container = document.getElementById('view-roster');
    if (!container) return;

    const myName = window.DB.currentPersonName || 'Sachet';
    if (!state.colorInitialized) {
      state.selectedColor = myName === 'Sandhya' ? '#db2777' : '#2563eb';
      state.colorInitialized = true;
    }

    state.shifts = await window.DB.listShifts();
    if ((state.weatherEnabled || state.nextWeatherEnabled) && !Object.keys(state.weather).length && state.weatherStatus === 'off') await loadWeather();
    const personNames = [...new Set([myName, ...state.shifts.map(x => String(x.person || '').trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
    if (state.filterPerson !== 'Both' && !personNames.includes(state.filterPerson)) state.filterPerson = 'Both';
    const personDayCounts = Object.fromEntries(personNames.map(name => [name, 0]));
    const first = new Date(state.year, state.month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const monthLabel = first.toLocaleString('en-AU', { month: 'long', year: 'numeric' });
    const nowLocal = new Date();
    const todayStr = fmtDate(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate());

    const allByDate = {};
    const filteredByDate = {};
    const companyLegend = new Map();

    for (const s of state.shifts) {
      if (!allByDate[s.shift_date]) allByDate[s.shift_date] = [];
      allByDate[s.shift_date].push(s);
          if (isWorkShift(s)) {
      const key = (s.company || '').trim();
      if (key && !companyLegend.has(key)) {
        companyLegend.set(key, s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb'));
      }
    }
      if (state.filterPerson === 'Both' || s.person === state.filterPerson) {
        if (!filteredByDate[s.shift_date]) filteredByDate[s.shift_date] = [];
        filteredByDate[s.shift_date].push(s);
      }
    }

    let bothOffDays = 0;

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push('<div class="cal-empty"></div>');
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = fmtDate(state.year, state.month, d);
      const colIndex = (startOffset + d - 1) % 7;
      const isWeekend = colIndex === 5 || colIndex === 6;
      const holidayName = AU_PUBLIC_HOLIDAYS[dateStr] || '';

      const allDayEntries = allByDate[dateStr] || [];
      const workingPeople = personNames.filter(person => allDayEntries.some(s => s.person === person && isWorkShift(s)));
      const sachetWorks = workingPeople.includes('Sachet');
      const sandhyaWorks = workingPeople.includes('Sandhya');
      if (workingPeople.length) workingPeople.forEach(person => { personDayCounts[person] = (personDayCounts[person] || 0) + 1; });
      else bothOffDays++;

      const weather = state.weather[dateStr];
      const shownWeather = state.weatherEnabled ? weather : null;
      const visibleEntries = (filteredByDate[dateStr] || []).sort(
        (a, b) => parseToMinutes(a.start_time) - parseToMinutes(b.start_time)
      );

      const earlyBucket = [];
      const dayBucket = [];
      const lateBucket = [];

      for (const s of visibleEntries) {
        const mins = parseToMinutes(s.start_time);
        const c = s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb');
        const dotHtml = `<span class="dot" style="background:${c}" title="${escapeHtml(s.person)}: ${escapeHtml(s.company || s.label)}"></span>`;
        if (mins < 12 * 60) {
          earlyBucket.push(dotHtml);
        } else if (mins < 17 * 60) {
          dayBucket.push(dotHtml);
        } else {
          lateBucket.push(dotHtml);
        }
      }

      const earlyDots = earlyBucket.slice(0, 3).join('');
      const dayDots = dayBucket.slice(0, 3).join('');
      const lateDots = lateBucket.slice(0, 3).join('');

      const visibleSachet = (state.filterPerson === 'Both' || state.filterPerson === 'Sachet') && sachetWorks;
      const visibleSandhya = (state.filterPerson === 'Both' || state.filterPerson === 'Sandhya') && sandhyaWorks;

      const cls = [
        'cal-day',
        isWeekend ? 'is-weekend' : '',
        holidayName ? 'is-holiday' : '',
        visibleSachet && !visibleSandhya ? 'is-sachet-only' : '',
        visibleSandhya && !visibleSachet ? 'is-sandhya-only' : '',
        visibleSachet && visibleSandhya ? 'is-both-working' : '',
        dateStr === todayStr ? 'is-today' : '',
        dateStr === state.selectedDate ? 'is-selected' : ''
      ].filter(Boolean).join(' ');

      cells.push(`
        <button type="button" class="${cls}" data-date="${dateStr}">
          <span class="day-top"><span>${d}</span>${allDayEntries.some((entry) => String(entry.label || entry.notes || '').trim()) ? '<span class="note-indicator" title="Has shift notes" aria-label="Has shift notes">♧</span>' : ''}${state.calendarMarks[dateStr] ? `<span class="calendar-mark" title="${escapeHtml(state.calendarMarks[dateStr].label||'Plan')}">${escapeHtml(state.calendarMarks[dateStr].icon||'★')}</span>` : ''}${shownWeather ? `<span class="day-weather" title="${escapeHtml(shownWeather.description)}${Number.isFinite(Number(shownWeather.temp))?` · ${Math.round(shownWeather.temp)}°`:''}${Number.isFinite(Number(shownWeather.rain))?` · ${Math.round(shownWeather.rain)}% rain chance`:''}">${shownWeather.icon}<small>${Number.isFinite(Number(shownWeather.temp))?`${Math.round(shownWeather.temp)}°`:''}</small></span>` : ''}</span>
          <span class="cal-dots-lanes">
            <span class="dot-lane start">${earlyDots}</span>
            <span class="dot-lane mid">${dayDots}</span>
            <span class="dot-lane end">${lateDots}</span>
          </span>
        </button>
      `);
    }

    const selectedHoliday = AU_PUBLIC_HOLIDAYS[state.selectedDate] || '';
    const selectedAllEntries = (allByDate[state.selectedDate] || []).sort(
      (a, b) => parseToMinutes(a.start_time) - parseToMinutes(b.start_time)
    );

    const dayBannerHtml = selectedAllEntries.length
      ? `
          <div class="day-summary-banner">
            ${selectedAllEntries
              .map((s) => {
                const personClass = s.person === 'Sandhya' ? 'is-sandhya' : 'is-sachet';
                const timePart = formatTimeRange(s) ? ` (${formatTimeRange(s)})` : '';
                return `
                  <div class="day-summary-item ${personClass}">
                    <strong>${escapeHtml(s.person || 'Sachet')}:</strong>
                    <span>${escapeHtml(s.company || s.entry_type || 'Shift')}${escapeHtml(timePart)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
      : '<div class="day-summary-banner"><div class="day-summary-item">No shifts or events entered for this date.</div></div>';

    const selectedShifts = (filteredByDate[state.selectedDate] || []).sort(
      (a, b) => parseToMinutes(a.start_time) - parseToMinutes(b.start_time)
    );

    const activeShift = selectedShifts.find((s) => s.id === state.selectedShiftId) || null;

    // Deduplicate company names case-insensitively, preferring capitalized versions
    const savedCompanies = Object.keys(window.DB.getCompanyColors() || {});
    const uniqueCompanyMap = new Map();

    for (const [name, hex] of companyLegend.entries()) {
      const clean = String(name || '').trim();
      const key = clean.toLowerCase();
      if (!key) continue;
      const existing = uniqueCompanyMap.get(key);
      const isAllLower = clean === clean.toLowerCase();
      if (!existing) {
        uniqueCompanyMap.set(key, { name: clean, hex });
      } else if (existing.name === existing.name.toLowerCase() && !isAllLower) {
        uniqueCompanyMap.set(key, { name: clean, hex });
      }
    }
      const shiftCompanyKeys = new Set(
    state.shifts
      .filter((s) => isWorkShift(s) && s.company)
      .map((s) => s.company.trim().toLowerCase())
  );
    for (const name of savedCompanies) {
      const clean = String(name || '').trim();
      const key = clean.toLowerCase();
      if (!key) continue;
          if (shiftCompanyKeys.size && !shiftCompanyKeys.has(key)) continue;
      const existing = uniqueCompanyMap.get(key);
      const isAllLower = clean === clean.toLowerCase();
      const savedColor =
        typeof window.DB.getSavedColorForCompany === 'function'
          ? window.DB.getSavedColorForCompany(clean, state.shifts)
          : '#2563eb';
      if (!existing) {
        uniqueCompanyMap.set(key, { name: clean, hex: savedColor || '#2563eb' });
      } else if (existing.name === existing.name.toLowerCase() && !isAllLower) {
        uniqueCompanyMap.set(key, { name: clean, hex: existing.hex });
      }
    }

    const uniqueCompanies = Array.from(uniqueCompanyMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    const datalistOptions = uniqueCompanies
      .map((item) => `<option value="${escapeHtml(item.name)}"></option>`)
      .join('');

    const companyChipsHtml = uniqueCompanies.length
      ? `
          <div class="company-chips">
            ${uniqueCompanies
              .map(
                (item) => `<button type="button" class="company-chip" data-company="${escapeHtml(item.name)}" data-color="${escapeHtml(item.hex)}">
                  <span class="dot" style="background:${escapeHtml(item.hex)}"></span>${escapeHtml(item.name)}
                </button>`
              )
              .join('')}
          </div>
        `
      : '';

    const legendItems = uniqueCompanies.length
      ? uniqueCompanies
          .slice(0, 8)
          .map(
            (item) =>
              `<span class="legend-item"><span class="dot" style="background:${escapeHtml(item.hex)}"></span>${escapeHtml(item.name)}</span>`
          )
          .join('')
      : '';

    container.innerHTML = `
      <div class="summary-strip">
        ${personNames.map((person,i)=>`<button type="button" class="stat-card ${state.filterPerson===person?'is-active':''}" data-stat-filter="${escapeHtml(person)}"><div class="stat-label">${escapeHtml(person)} Shifts</div><div class="stat-value">${personDayCounts[person]||0}</div></button>`).join('')}
        <button type="button" class="stat-card highlight ${state.filterPerson === 'Both' ? 'is-active' : ''}" data-stat-filter="Both"><div class="stat-label">Everyone Off</div><div class="stat-value">${bothOffDays}</div></button>
      </div>

      <div class="roster-top-tools"><button type="button" id="next-weather-toggle" class="weather-enable ${state.nextWeatherEnabled?'is-on':''}" aria-pressed="${state.nextWeatherEnabled}">☀ Next shift weather ${state.nextWeatherEnabled?'On':'Off'}</button></div>
      ${(() => { const now=new Date(); const nowMinutes=now.getHours()*60+now.getMinutes(); const me=window.DB.currentPersonName; const next=state.shifts.filter(x=>x.person===me && isWorkShift(x) && (x.shift_date>todayStr || (x.shift_date===todayStr && parseToMinutes(x.start_time)>=nowMinutes))).sort((a,b)=>a.shift_date.localeCompare(b.shift_date)||parseToMinutes(a.start_time)-parseToMinutes(b.start_time))[0]; const wx=state.nextWeatherEnabled&&next?state.weather[next.shift_date]:null; const user=escapeHtml(me); return next ? `<section class="next-shift-banner" aria-label="${user} next shift"><div class="next-shift-main"><span class="next-shift-icon" aria-hidden="true">➜</span><div class="next-shift-copy"><small>NEXT SHIFT</small><strong>${user}, your next shift is at ${escapeHtml(next.company||next.entry_type||'Shift')}</strong><span>${escapeHtml(formatDateAU(next.shift_date))} · ${escapeHtml(formatTimeRange(next)||'Time not set')}</span></div></div><div class="next-shift-weather-card">${wx?`<span class="next-weather-icon">${wx.icon}</span><strong>${Number.isFinite(Number(wx.temp))?`${Math.round(wx.temp)}°`:'Forecast'}</strong><small>${escapeHtml(wx.description)}</small>`:!state.nextWeatherEnabled?'<span class="next-weather-icon">☀</span><strong>Weather off</strong><small>Tap the toggle</small>':state.weatherStatus==='ready'?'<span class="next-weather-icon">—</span><strong>No forecast</strong><small>Outside forecast range</small>':state.weatherStatus==='error'?'<span class="next-weather-icon">!</span><strong>Unavailable</strong><small>Check location access</small>':'<span class="next-weather-icon">☀</span><strong>Weather off</strong><small>Tap the toggle</small>'}</div></section>` : `<section class="next-shift-banner next-shift-empty"><div class="next-shift-main"><span class="next-shift-icon">✓</span><div class="next-shift-copy"><small>YOUR NEXT SHIFT</small><strong>No upcoming shifts</strong><span>Your roster is clear for now.</span></div></div></section>`; })()}
      <div class="card">
        <div class="filter-bar">
          <div class="cal-month-title">${monthLabel}</div>
          <div class="calendar-filter-tools">
            <button type="button" id="cal-prev" class="btn-ghost">‹ Prev</button>
            <button type="button" id="cal-next" class="btn-ghost">Next ›</button>
            <button type="button" id="weather-toggle" class="weather-enable ${state.weatherEnabled?'is-on':''}" aria-pressed="${state.weatherEnabled}">${state.weatherStatus==='loading'?'◌ Loading…':state.weatherEnabled?'☀ Calendar on':'☀ Calendar off'}</button>
          </div>
        </div>

        <div class="cal-weekdays">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span class="wknd">Sat</span><span class="wknd">Sun</span>
        </div>
        <div class="cal-grid">${cells.join('')}</div>

        <div class="legend-row">
          ${legendItems}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
          <div class="selected-day-heading"><button type="button" id="selected-day-today" class="today-jump">Today</button><span class="selected-day-date"><small>Date</small><strong>${formatDateAU(state.selectedDate)}</strong></span><span class="selected-day-scope">${state.filterPerson === 'Both' ? 'All Shifts & Events' : `${escapeHtml(state.filterPerson)}'s Shifts`}</span></div>
          <span class="person-lock ${myName === 'Sandhya' ? 'person-lock-sandhya' : 'person-lock-sachet'}">Adding as: ${escapeHtml(myName)}</span>
        </div>

        ${dayBannerHtml}
        ${selectedHoliday ? `<div class="holiday-banner">Australian Public Holiday: ${escapeHtml(selectedHoliday)}</div>` : ''}
        <div class="calendar-mark-editor"><label for="calendar-mark-icon">Mark this date</label><select id="calendar-mark-icon"><option value="★">★ Plan</option><option value="♥">♥ Personal</option><option value="✈">✈ Travel</option><option value="🎂">🎂 Birthday</option><option value="📌">📌 Important</option><option value="🎉">🎉 Event</option></select><input id="calendar-mark-label" type="text" maxlength="40" placeholder="Optional note"/><button type="button" id="calendar-mark-save" class="btn-ghost">Save mark</button><button type="button" id="calendar-mark-clear" class="btn-ghost">Clear</button></div>

        <form id="shift-form" class="shift-form-grid">
          <div class="field full">
            <label for="shift-type">Type</label>
            <select id="shift-type">
              <option value="Shift">Shift</option>
              <option value="Event">Event</option>
              <option value="Appointment">Appointment</option>
            </select>
          </div>
          <div class="field full company-field">
            <label for="shift-company">Company / Label</label>
            ${companyChipsHtml}
            <input id="shift-company" list="company-suggestions" type="text" placeholder="e.g. Rose Lodge, Opal" required />
            <datalist id="company-suggestions">${datalistOptions}</datalist>
          </div>
          <div class="field">
            <label>Start Time (12 hr)</label>
            ${renderTimeStepper('start', '7', '00', 'AM')}
          </div>
          <div class="field">
            <label>End Time (12 hr)</label>
            ${renderTimeStepper('end', '3', '00', 'PM')}
          </div>
          <div class="field full">
            <label for="shift-label">Notes (optional)</label>
            <input id="shift-label" type="text" placeholder="e.g. Morning shift" />
          </div>
          <div class="field full">
            <label>Company Color (auto-remembered once set)</label>
            <div class="color-picker-row">
              ${PRESET_COLORS.map(
                (c) =>
                  `<button type="button" class="color-swatch ${state.selectedColor === c.hex ? 'active' : ''}" data-color="${c.hex}" style="background:${c.hex}" title="${c.name}" aria-label="${c.name}"></button>`
              ).join('')}
              <input id="shift-color-custom" type="color" value="${state.selectedColor}" style="width:42px;height:30px;padding:2px;border-radius:8px;" title="Custom color" />
            </div>
            <div id="company-color-note" class="company-auto-note">Type a company name to automatically reuse its saved color.</div>
          </div>
          <div class="full">
            <button type="submit" class="btn-primary">Save to ${state.selectedDate}</button>
          </div>
        </form>

        <div id="shift-list" style="display:flex;flex-direction:column;gap:8px;">
          ${
            selectedShifts.length
              ? selectedShifts
                  .map((s) => {
                    const color = s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb');
                    const personClass = s.person === 'Sandhya' ? 'is-sandhya' : 'is-sachet';
                    const timeText = formatTimeRange(s);
                    const canDelete =
                      s.person === myName || (s.owner_id && s.owner_id === window.DB.currentUser?.id);
                    const isSelected = activeShift?.id === s.id;
                    const isEditing = state.editingShiftId === s.id;
                    const sParts = parseTime12Parts(s.start_time, '7', '00', 'AM');
                    const eParts = parseTime12Parts(s.end_time, '3', '00', 'PM');

                    return `
                      <div class="shift-row is-clickable ${personClass} ${isSelected ? 'is-selected' : ''}" data-id="${escapeHtml(s.id)}" style="border-left:4px solid ${color};">
                        <div class="shift-meta">
                          <div class="shift-title-line">
                            <strong>${escapeHtml(s.person || 'Sachet')}</strong>
                            <span class="tag-pill" style="background:${color};">${escapeHtml(s.company || s.entry_type || 'Shift')}</span>
                            ${timeText ? `<span style="font-size:0.84rem;font-weight:700;color:#334155;">${escapeHtml(timeText)}</span>` : ''}
                          </div>
                          ${s.label ? `<span style="font-size:0.86rem;color:#475569;">${escapeHtml(s.label)}</span>` : ''}
                        </div>
                        ${
                          canDelete
                            ? `<div class="shift-actions">
                                 <button type="button" class="btn-ghost edit-shift" data-id="${escapeHtml(s.id)}" title="Edit company / label, date, time and notes">Edit</button>
                                 <button type="button" class="btn-ghost del-shift" data-id="${escapeHtml(s.id)}">Delete</button>
                               </div>`
                            : '<span style="font-size:0.75rem;color:#94a3b8;">View only</span>'
                        }
                      </div>
                      ${
                        isEditing
                          ? `
                            <form class="shift-detail-box edit-shift-form" data-id="${escapeHtml(s.id)}" style="border-left:4px solid ${color};">
                              <div class="shift-form-grid" style="margin-bottom:8px;">
                                <div class="field edit-date-field">
                                  <label>Date</label>
                                  <input class="edit-date" type="date" value="${escapeHtml(s.shift_date || '')}" required />
                                </div>
                                <div class="field edit-company-field">
                                  <label>Company / Label <span class="edit-hint">Editable</span></label>
                                  <input class="edit-company" type="text" value="${escapeHtml(s.company || '')}" placeholder="Company or label" required />
                                </div>
                                <div class="field"><label>Start Time</label>${renderEditTime('edit-start', sParts)}</div>
                                <div class="field"><label>End Time</label>${renderEditTime('edit-end', eParts)}</div>
                                <div class="field">
                                  <label>Notes</label>
                                  <input class="edit-label" type="text" value="${escapeHtml(s.label || '')}" />
                                </div>
                                <div class="field">
                                  <label>Color</label>
                                  <input class="edit-color" type="color" value="${escapeHtml(color)}" style="width:100%;height:38px;padding:2px;border-radius:8px;" />
                                </div>
                              </div>
                              <div style="display:flex;gap:8px;justify-content:flex-end;">
                                <button type="button" class="btn-ghost cancel-edit-shift">Cancel</button>
                                <button type="submit" class="btn-primary" style="width:auto;">Save</button>
                              </div>
                            </form>
                          `
                          : ''
                      }
                    `;
                  })
                  .join('')
              : '<p style="margin:0;color:#64748b;font-size:0.9rem;">No shifts or events matching this filter.</p>'
          }
        </div>

        ${
          activeShift
            ? `
              <div class="shift-detail-box" style="border-left:4px solid ${activeShift.color || (activeShift.person === 'Sandhya' ? '#db2777' : '#2563eb')};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong>${escapeHtml(activeShift.person || 'Sachet')} · ${escapeHtml(activeShift.entry_type || 'Shift')}</strong>
                  <button type="button" id="close-shift-detail" class="btn-ghost">Close</button>
                </div>
                <div style="margin-top:6px;font-size:0.9rem;display:flex;flex-direction:column;gap:3px;">
                  <div><strong>Company / Label:</strong> ${escapeHtml(activeShift.company || activeShift.label || '—')}</div>
                  <div><strong>Date:</strong> ${escapeHtml(formatDateAU(activeShift.shift_date))}</div>
                  <div><strong>Time:</strong> ${escapeHtml(formatTimeRange(activeShift) || 'Not set')}</div>
                  ${activeShift.label ? `<div><strong>Notes:</strong> ${escapeHtml(activeShift.label)}</div>` : ''}
                </div>
              </div>
            `
            : ''
        }
      </div>
    `;

    container.querySelector('#cal-prev')?.addEventListener('click', () => {
      const prev = new Date(state.year, state.month - 1, 1);
      state.year = prev.getFullYear();
      state.month = prev.getMonth();
      state.selectedShiftId = null;
      state.editingShiftId = null;
      render();
    });

    container.querySelector('#cal-next')?.addEventListener('click', () => {
      const next = new Date(state.year, state.month + 1, 1);
      state.year = next.getFullYear();
      state.month = next.getMonth();
      state.selectedShiftId = null;
      state.editingShiftId = null;
      render();
    });

    container.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterPerson = btn.dataset.filter;
        state.selectedShiftId = null;
        state.editingShiftId = null;
        render();
      });
    });

    container.querySelectorAll('[data-stat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.statFilter;
        state.filterPerson = state.filterPerson === picked && picked !== 'Both' ? 'Both' : picked;
        state.selectedShiftId = null;
        state.editingShiftId = null;
        render();
      });
    });

    container.querySelectorAll('.cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedDate = btn.dataset.date;
        state.selectedShiftId = null;
        state.editingShiftId = null;
        render();
      });
    });

    // Tap a saved company chip to fill name + color
    container.querySelectorAll('.company-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const input = container.querySelector('#shift-company');
        const name = chip.dataset.company || '';
        const color = chip.dataset.color || '#2563eb';
        if (input) {
          input.value = name;
          input.dispatchEvent(new Event('input'));
        }
        state.selectedColor = color;
        container.querySelectorAll('.company-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
        container.querySelectorAll('.color-swatch').forEach((b) => {
          b.classList.toggle('active', b.dataset.color.toLowerCase() === color.toLowerCase());
        });
        const custom = container.querySelector('#shift-color-custom');
        if (custom) custom.value = color;
      });
    });

    container.querySelectorAll('[data-time-open]').forEach(btn => btn.addEventListener('click', () => openTimePicker(btn.dataset.timeOpen, container)));
    container.querySelectorAll('[data-time-open-edit]').forEach(btn => btn.addEventListener('click', () => { const p=btn.dataset.timeOpenEdit; const form=btn.closest('.edit-shift-form'); openTimePickerForEdit(p,form); }));
    container.querySelector('#selected-day-today')?.addEventListener('click',()=>{const n=new Date();state.selectedDate=fmtDate(n.getFullYear(),n.getMonth(),n.getDate());state.year=n.getFullYear();state.month=n.getMonth();render();});
    container.querySelector('#weather-toggle')?.addEventListener('click', async () => { state.weatherEnabled=!state.weatherEnabled; if((state.weatherEnabled||state.nextWeatherEnabled) && !Object.keys(state.weather).length) { render(); await loadWeather(); } await render(); });
    container.querySelector('#next-weather-toggle')?.addEventListener('click', async () => { state.nextWeatherEnabled=!state.nextWeatherEnabled; try{localStorage.setItem('roster_next_weather',state.nextWeatherEnabled?'1':'0');}catch(_){} if((state.weatherEnabled||state.nextWeatherEnabled) && !Object.keys(state.weather).length) { render(); await loadWeather(); } await render(); });
    container.querySelector('#calendar-mark-save')?.addEventListener('click',()=>{const icon=container.querySelector('#calendar-mark-icon')?.value||'★';const label=container.querySelector('#calendar-mark-label')?.value.trim()||'';state.calendarMarks[state.selectedDate]={icon,label};try{localStorage.setItem('roster_calendar_marks',JSON.stringify(state.calendarMarks));}catch(_){}render();});
    container.querySelector('#calendar-mark-clear')?.addEventListener('click',()=>{delete state.calendarMarks[state.selectedDate];try{localStorage.setItem('roster_calendar_marks',JSON.stringify(state.calendarMarks));}catch(_){}render();});

    // One-tap AM/PM toggle
    container.querySelectorAll('.ampm-toggle .ampm-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.closest('.ampm-toggle');
        group?.querySelectorAll('.ampm-btn').forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
      });
    });

    const companyInput = container.querySelector('#shift-company');
    const colorNote = container.querySelector('#company-color-note');
    companyInput?.addEventListener('input', () => {
      const saved =
        typeof window.DB.getSavedColorForCompany === 'function'
          ? window.DB.getSavedColorForCompany(companyInput.value, state.shifts)
          : null;
      if (saved) {
        state.selectedColor = saved;
        container.querySelectorAll('.color-swatch').forEach((b) => {
          b.classList.toggle('active', b.dataset.color.toLowerCase() === saved.toLowerCase());
        });
        const custom = container.querySelector('#shift-color-custom');
        if (custom) custom.value = saved;
        if (colorNote) colorNote.textContent = `Using saved color for "${companyInput.value.trim()}".`;
      } else if (colorNote) {
        colorNote.textContent = 'Pick a color once—it will be saved for this company.';
      }
    });

    container.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedColor = btn.dataset.color;
        container.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const custom = container.querySelector('#shift-color-custom');
        if (custom) custom.value = state.selectedColor;
      });
    });

    container.querySelector('#shift-color-custom')?.addEventListener('input', (e) => {
      state.selectedColor = e.target.value;
      container.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
    });

    container.querySelector('#shift-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entry_type = container.querySelector('#shift-type').value;
      const company = container.querySelector('#shift-company').value.trim();
      const start_time = readTime12('start', container);
      const end_time = readTime12('end', container);
      const label = container.querySelector('#shift-label').value.trim();
      if (!company) return;

      const colorToUse =
        (typeof window.DB.getSavedColorForCompany === 'function'
          ? window.DB.getSavedColorForCompany(company, state.shifts)
          : null) || state.selectedColor;
      try {
        clearRosterError();
        await window.DB.addShift({
          shift_date: state.selectedDate,
          entry_type,
          company,
          start_time,
          end_time,
          label,
          color: colorToUse
        });
        await render();
        if (window.HistoryView) window.HistoryView.render();
      } catch (error) {
        console.error('Could not add shift:', error);
        showRosterError(error);
      }
    });

    container.querySelector('#shift-list')?.addEventListener('click', async (e) => {
      const delBtn = e.target.closest('.del-shift');
      if (delBtn) {
        const target = state.shifts.find((s) => s.id === delBtn.dataset.id);
        if (!target) return;
        try {
          await window.DB.deleteShift(target);
          if (state.selectedShiftId === target.id) state.selectedShiftId = null;
          if (state.editingShiftId === target.id) state.editingShiftId = null;
          await render();
          if (window.HistoryView) window.HistoryView.render();
        } catch (error) {
          console.error('Could not delete shift:', error);
          window.alert(error?.message || 'Could not delete this shift.');
        }
        return;
      }

      const editBtn = e.target.closest('.edit-shift');
      if (editBtn) {
        const id = editBtn.dataset.id;
        state.editingShiftId = state.editingShiftId === id ? null : id;
        render();
        return;
      }

      if (e.target.closest('.cancel-edit-shift')) {
        state.editingShiftId = null;
        render();
        return;
      }

      const row = e.target.closest('.shift-row');
      if (!row) return;
      state.selectedShiftId = state.selectedShiftId === row.dataset.id ? null : row.dataset.id;
      render();
    });

    container.querySelectorAll('.edit-shift-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = form.dataset.id;
        const shift_date = form.querySelector('.edit-date')?.value || state.selectedDate;
        const company = form.querySelector('.edit-company')?.value.trim() || '';
        const start_time = `${form.querySelector('.edit-start-hr')?.value}:${form.querySelector('.edit-start-min')?.value} ${form.querySelector('.edit-start-ap')?.value}`;
        const end_time = `${form.querySelector('.edit-end-hr')?.value}:${form.querySelector('.edit-end-min')?.value} ${form.querySelector('.edit-end-ap')?.value}`;
        const label = form.querySelector('.edit-label')?.value.trim() || '';
        const color = form.querySelector('.edit-color')?.value || '#2563eb';

        try {
          if (typeof window.DB.updateShift === 'function') {
            clearRosterError();
            await window.DB.updateShift(id, { shift_date, company, start_time, end_time, label, color });
          }
          state.editingShiftId = null;
          await render();
          if (window.HistoryView) window.HistoryView.render();
        } catch (error) {
          console.error('Could not update shift:', error);
          showRosterError(error);
        }
      });
    });

    container.querySelector('#close-shift-detail')?.addEventListener('click', () => {
      state.selectedShiftId = null;
      render();
    });
  }

  window.RosterView = { render, resetToToday: () => { const n=new Date(); state.selectedDate=fmtDate(n.getFullYear(),n.getMonth(),n.getDate()); state.year=n.getFullYear(); state.month=n.getMonth(); state.selectedShiftId=null; state.editingShiftId=null; } };
})();
