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

  let dateTapTimer = null;
  let lastDateTap = null;
  let activeDatePopover = null;

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedDate: (() => { const n=new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; })(),
    selectedShiftId: null,
    editingShiftId: null,
    selectedColor: '#2563eb',
    filterPerson: 'Both', // 'Both' | 'Sachet' | 'Sandhya'
    calendarView: 'month',
    shifts: [],
    colorInitialized: false,
    weather: {},
    weatherStatus: 'off',
    weatherEnabled: (() => { try { return localStorage.getItem('roster_calendar_weather') !== '0'; } catch (_) { return true; } })(),
    nextWeatherEnabled: (() => { try { return localStorage.getItem('roster_next_weather') === '1'; } catch (_) { return false; } })(),
    legacyMarks: (() => { try { return JSON.parse(localStorage.getItem('roster_calendar_marks') || '{}') || {}; } catch (_) { return {}; } })(),
    saving: false
  };

  // Every entry type is stored in the shared `shifts` table (entry_type column), so all of them sync between devices.
  const ENTRY_TYPES = [
    { value: 'Shift', icon: '💼', allDay: false, title: 'Company / Label', placeholder: 'e.g. Rose Lodge, Opal' },
    { value: 'Event', icon: '🎉', allDay: false, title: 'Event name', placeholder: 'e.g. Dinner with friends' },
    { value: 'Appointment', icon: '🗓️', allDay: false, title: 'Appointment', placeholder: 'e.g. Dentist' },
    { value: 'Plan', icon: '★', allDay: true, title: 'Plan', placeholder: 'e.g. Weekend away' },
    { value: 'Personal', icon: '♥', allDay: true, title: 'Personal', placeholder: 'e.g. Anniversary' },
    { value: 'Travel', icon: '✈️', allDay: true, title: 'Trip', placeholder: 'e.g. Flight to Sydney' },
    { value: 'Birthday', icon: '🎂', allDay: true, title: 'Whose birthday?', placeholder: 'e.g. Mum' },
    { value: 'Other', icon: '📌', allDay: true, title: 'Title', placeholder: 'e.g. Pay rego' }
  ];
  const typeMeta = (value) => ENTRY_TYPES.find(t => t.value === (value || 'Shift')) || ENTRY_TYPES[ENTRY_TYPES.length - 1];
  const LEGACY_MARK_TYPES = { '★': 'Plan', '♥': 'Personal', '✈': 'Travel', '🎂': 'Birthday', '📌': 'Other', '🎉': 'Event' };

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

  // Detect overlaps against this person's saved work shifts, including shifts that cross midnight.
  function findShiftConflict(shiftDate, startTime, endTime, person, excludeId = null) {
    const startMinutes = parseToMinutes(startTime);
    const endMinutes = parseToMinutes(endTime);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(shiftDate || '') || startMinutes >= 1440 || endMinutes >= 1440) return null;
    const dayNumber = (value) => Math.floor(Date.parse(value + 'T00:00:00Z') / 86400000);
    const newStart = dayNumber(shiftDate) * 1440 + startMinutes;
    const newEnd = dayNumber(shiftDate) * 1440 + endMinutes + (endMinutes <= startMinutes ? 1440 : 0);
    if (newEnd <= newStart) return null;
    return state.shifts.find(existing => {
      if (!isWorkShift(existing) || existing.person !== person || String(existing.id) === String(excludeId || '')) return false;
      const existingStartMinutes = parseToMinutes(existing.start_time);
      const existingEndMinutes = parseToMinutes(existing.end_time);
      if (existingStartMinutes >= 1440 || existingEndMinutes >= 1440 || !/^\d{4}-\d{2}-\d{2}$/.test(existing.shift_date || '')) return false;
      const existingStart = dayNumber(existing.shift_date) * 1440 + existingStartMinutes;
      const existingEnd = dayNumber(existing.shift_date) * 1440 + existingEndMinutes + (existingEndMinutes <= existingStartMinutes ? 1440 : 0);
      return newStart < existingEnd && existingStart < newEnd;
    }) || null;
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

  // All-day entries (no start/end time) sort first within a day.
  function sortMinutes(entry) {
    const t = String(entry.start_time || '').trim();
    return t ? parseToMinutes(t) : -1;
  }
  const bySortTime = (a, b) => sortMinutes(a) - sortMinutes(b);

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
    overlay.innerHTML=`<section class="time-modal time-sheet" role="dialog" aria-modal="true" aria-label="Choose ${prefix} time"><span class="time-sheet-grabber" aria-hidden="true"></span><div class="time-modal-head"><div><span class="eyebrow">${prefix.includes('start')?'START TIME':'END TIME'}</span><h3>Choose a time</h3></div><button type="button" class="time-modal-close" aria-label="Close">×</button></div><div class="time-modal-preview"><span data-preview-hour>${hour}</span><b>:</b><span data-preview-minute>${minute}</span><span data-preview-period>${period}</span></div><div class="time-sheet-sections"><div class="time-wheel-column"><div class="time-modal-label">Hour</div><div class="time-option-grid hours">${Array.from({length:12},(_,i)=>i+1).map(h=>`<button type="button" data-hour="${h}" class="${String(h)===hour?'active':''}">${h}</button>`).join('')}</div></div><div class="time-wheel-column"><div class="time-modal-label">Minutes</div><div class="time-option-grid minutes">${[...new Set([...MINUTE_STEPS, minute])].sort().map(m=>`<button type="button" data-minute="${m}" class="${m===minute?'active':''}">${m}</button>`).join('')}</div></div><div class="time-wheel-column"><div class="time-modal-label">AM / PM</div><div class="time-option-grid periods"><button type="button" data-period="AM" class="${period==='AM'?'active':''}">AM</button><button type="button" data-period="PM" class="${period==='PM'?'active':''}">PM</button></div></div></div><button type="button" class="btn-primary time-modal-apply">Use this time</button></section>`;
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

  async function loadWeather(silent = false) {
    if (!navigator.geolocation) { state.weatherStatus='error'; if(!silent) alert('Weather needs location access, which this browser does not support.'); return; }
    state.weatherStatus='loading';
    try {
      const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:12000,maximumAge:3600000}));
      const url=`https://api.open-meteo.com/v1/forecast?latitude=${pos.coords.latitude}&longitude=${pos.coords.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=16`;
      const res=await fetch(url); if(!res.ok) throw new Error('Forecast service unavailable.'); const data=await res.json();
      const icons=(code)=>code===0?'☀️':code<=2?'🌤️':code===3?'☁️':code<=48?'🌫️':code<=67||code>=80&&code<=82?'🌧️':(code<=77||code===85||code===86)?'🌨️':code>=95?'⛈️':'🌤️';
      const desc=(code)=>code===0?'Sunny':code<=2?'Partly cloudy':code===3?'Cloudy':code<=48?'Foggy':code<=67||code>=80&&code<=82?'Rain':(code<=77||code===85||code===86)?'Snow':code>=95?'Thunderstorms':'Mixed';
      state.weather={}; (data.daily?.time||[]).forEach((date,i)=>{const code=Number(data.daily.weather_code[i]??3); const description=desc(code); state.weather[date]={icon:icons(code),description,kind:/rain|thunder/i.test(description)?'rainy':/sunny|partly/i.test(description)?'sunny':'cloudy',temp:data.daily.temperature_2m_max?.[i],min:data.daily.temperature_2m_min?.[i],feels:data.daily.apparent_temperature_max?.[i],rain:data.daily.precipitation_probability_max?.[i],rainMm:data.daily.precipitation_sum?.[i],wind:data.daily.wind_speed_10m_max?.[i],uv:data.daily.uv_index_max?.[i],sunrise:data.daily.sunrise?.[i],sunset:data.daily.sunset?.[i]};});
      state.weatherStatus='ready';
    } catch(err) { state.weatherStatus='error'; if(!silent) alert(err?.code===1?'Allow location access to show your local forecast.':(err.message||'Could not load weather forecast.')); }
  }

  function renderCalendarWeatherStrip(todayStr) {
    if (!state.weatherEnabled) return '';
    const days = Object.entries(state.weather)
      .filter(([date]) => date >= todayStr)
      .sort(([a],[b]) => a.localeCompare(b))
      .slice(0, 5);
    if (state.weatherStatus === 'loading') return '<div class="calendar-weather-strip is-loading"><span class="weather-strip-symbol">◌</span><div><strong>Getting your local forecast</strong><small>Weather for your calendar dates</small></div></div>';
    if (state.weatherStatus === 'error') return '<div class="calendar-weather-strip is-error"><span class="weather-strip-symbol">!</span><div><strong>Weather unavailable</strong><small>Allow location access, then tap the weather button to retry.</small></div></div>';
    if (!days.length) return '<div class="calendar-weather-strip"><span class="weather-strip-symbol">☀️</span><div><strong>Forecast not available yet</strong><small>Open-Meteo provides up to 16 days of forecast data.</small></div></div>';
    return `<div class="calendar-weather-strip" aria-label="Upcoming local weather forecast">
      <div class="weather-strip-heading"><div><span class="weather-strip-eyebrow">YOUR LOCAL FORECAST</span><strong>Weather ahead</strong></div><span class="weather-live-dot">LIVE FORECAST</span></div>
      <div class="weather-strip-days">${days.map(([date,w])=>{const d=new Date(date+'T12:00:00');return `<div class="weather-strip-day"><small>${d.toLocaleDateString('en-AU',{weekday:'short'})}</small><span>${w.icon}</span><strong>${Number.isFinite(Number(w.temp))?`${Math.round(w.temp)}°`:'—'}</strong><em>${Number.isFinite(Number(w.rain))?`${Math.round(w.rain)}% rain`:w.description}</em></div>`;}).join('')}</div>
    </div>`;
  }

  function renderSelectedDayWeather(dateStr) {
    if (!state.weatherEnabled) return '';
    const date = new Date(dateStr + 'T12:00:00');
    const label = date.toLocaleDateString('en-AU', { weekday:'long', day:'numeric', month:'long' });
    const wx = state.weather[dateStr];
    if (!wx) {
      const status = state.weatherStatus === 'loading' ? 'Loading your local forecast…' : state.weatherStatus === 'error' ? 'Location access is needed to show this forecast.' : 'Forecast is available for dates within the next 16 days.';
      return `<section class="selected-weather-card is-muted" aria-label="Weather for ${escapeHtml(label)}"><div class="selected-weather-main"><span class="selected-weather-icon">${state.weatherStatus==='loading'?'◌':'🌤️'}</span><div><small>WEATHER · ${escapeHtml(label.toUpperCase())}</small><strong>${escapeHtml(status)}</strong></div></div></section>`;
    }
    const value = (n, suffix) => Number.isFinite(Number(n)) ? String(Math.round(Number(n))) + (suffix || '') : '—';
    const clock = v => v ? new Date(v).toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'}) : '—';
    return '<section class="selected-weather-card" aria-label="Weather for ' + escapeHtml(label) + '">' +
      '<div class="selected-weather-top"><div class="selected-weather-main"><span class="selected-weather-icon">' + wx.icon + '</span><div><small>LOCAL FORECAST · ' + escapeHtml(label.toUpperCase()) + '</small><strong>' + escapeHtml(wx.description) + '</strong><span class="selected-weather-range">' + value(wx.min,'°C') + ' low · ' + value(wx.temp,'°C') + ' high</span></div></div><div class="selected-weather-feels"><small>FEELS LIKE</small><strong>' + value(wx.feels,'°') + '</strong></div></div>' +
      '<div class="selected-weather-stats"><div><small>RAIN CHANCE</small><strong>' + value(wx.rain,'%') + '</strong><em>' + value(wx.rainMm,' mm') + '</em></div><div><small>WIND</small><strong>' + value(wx.wind,' km/h') + '</strong></div><div><small>UV MAX</small><strong>' + value(wx.uv) + '</strong></div><div><small>SUNRISE</small><strong>' + clock(wx.sunrise) + '</strong></div><div><small>SUNSET</small><strong>' + clock(wx.sunset) + '</strong></div></div></section>';
  }

  function renderNextShiftBanner(todayStr) {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const me = window.DB.currentPersonName;
    const next = state.shifts
      .filter(x => x.person === me && isWorkShift(x) && (x.shift_date > todayStr || (x.shift_date === todayStr && parseToMinutes(x.start_time) >= nowMinutes)))
      .sort((a, b) => a.shift_date.localeCompare(b.shift_date) || parseToMinutes(a.start_time) - parseToMinutes(b.start_time))[0];
    const user = escapeHtml(me);
    if (!next) {
      return `<section class="next-shift-banner next-shift-empty"><div class="next-shift-main"><div class="next-shift-head"><span class="next-shift-icon" aria-hidden="true">✓</span><small>NEXT SHIFT</small></div><strong class="next-shift-title">No upcoming shifts</strong><span class="next-shift-when">Your roster is clear for now.</span></div></section>`;
    }
    const wx = state.nextWeatherEnabled ? state.weather[next.shift_date] : null;
    const shiftColor = /^#[0-9a-f]{6}$/i.test(String(next.color || '')) ? next.color : (next.person === 'Sandhya' ? '#db2777' : '#2563eb');
    let weatherInner;
    if (!state.nextWeatherEnabled) {
      weatherInner = `<span class="next-weather-icon" aria-hidden="true">🌙</span><small>Weather is off</small><button type="button" id="next-weather-toggle" class="weather-link" aria-pressed="false">Turn on</button>`;
    } else {
      let body;
      if (wx) body = `<span class="next-weather-icon">${wx.icon}</span><strong>${Number.isFinite(Number(wx.temp)) ? `${Math.round(wx.temp)}°` : 'Forecast'}</strong><small>${escapeHtml(wx.description)}</small>`;
      else if (state.weatherStatus === 'loading') body = '<span class="next-weather-icon">◌</span><small>Loading…</small>';
      else if (state.weatherStatus === 'error') body = '<span class="next-weather-icon">!</span><small>Check location access</small>';
      else if (state.weatherStatus === 'ready') body = '<span class="next-weather-icon">—</span><small>Beyond 16-day forecast</small>';
      else body = '<span class="next-weather-icon">☀️</span><small>Loading…</small>';
      weatherInner = `${body}<button type="button" id="next-weather-toggle" class="weather-link" aria-pressed="true">Turn off</button>`;
    }
    return `<section class="next-shift-banner" aria-label="${user} next shift"><div class="next-shift-main"><div class="next-shift-head"><span class="next-shift-icon" aria-hidden="true">➜</span><small>NEXT SHIFT</small></div><strong class="next-shift-title">${user}, your next shift is at <span class="tag-pill next-shift-company" style="background:${escapeHtml(shiftColor)};">${escapeHtml(next.company || next.entry_type || 'Shift')}</span></strong><span class="next-shift-when">${escapeHtml(formatDateAU(next.shift_date))} · ${escapeHtml(formatTimeRange(next) || 'Time not set')}</span></div><div class="next-shift-weather-card">${weatherInner}</div></section>`;
  }

  function renderUpcomingAgenda(todayStr) {
    const end = new Date(`${todayStr}T12:00:00`);
    end.setDate(end.getDate() + 7);
    const endStr = fmtDate(end.getFullYear(), end.getMonth(), end.getDate());
    const currentPerson = window.DB.currentPersonName || 'Sachet';
    // Work shifts belong to one person; non-shift household events and appointments stay shared.
    const items = state.shifts
      .filter(s => s.shift_date >= todayStr && s.shift_date <= endStr && ((s.entry_type || 'Shift') !== 'Shift' || s.person === currentPerson))
      .sort((a,b) => a.shift_date.localeCompare(b.shift_date) || bySortTime(a,b))
      .slice(0, 6);
    const rows = items.map(s => {
      const date = new Date(`${s.shift_date}T12:00:00`);
      const dateLabel = date.toLocaleDateString('en-AU', { weekday:'short', day:'numeric', month:'short' });
      const work = isWorkShift(s);
      const meta = typeMeta(s.entry_type);
      const time = work || (s.start_time || s.end_time) ? formatTimeRange(s) : 'All day';
      return `<div class="roster-agenda-item ${s.person === 'Sandhya' ? 'sandhya' : 'sachet'}">
        <div class="roster-agenda-date"><strong>${escapeHtml(dateLabel)}</strong><span>${escapeHtml(s.person || 'Household')}</span></div>
        <span class="roster-agenda-type" aria-hidden="true">${meta.icon}</span>
        <div class="roster-agenda-copy"><strong>${escapeHtml(s.company || s.label || s.entry_type || 'Entry')}</strong><small>${escapeHtml(work ? 'Work shift' : (s.entry_type || 'Event'))} · ${escapeHtml(time)}</small></div>
      </div>`;
    }).join('');
    return `<section class="roster-agenda-card" aria-label="Upcoming 7-day agenda">
      <div class="roster-agenda-heading"><div><span class="roster-agenda-kicker">THE WEEK AHEAD</span><h3>Upcoming agenda</h3></div><span class="roster-agenda-count">${items.length} upcoming</span></div>
      ${rows || '<p class="roster-agenda-empty">Nothing planned in the next 7 days. Enjoy the breathing room.</p>'}
    </section>`;
  }

  function renderAgendaList(byDate, year, month) {
    const prefix = year + '-' + String(month + 1).padStart(2,'0') + '-';
    const groups = Object.entries(byDate).filter(([date, entries]) => date.startsWith(prefix) && entries.length).sort(([a],[b]) => a.localeCompare(b));
    if (!groups.length) return '<div class="roster-agenda-full-empty"><span>🗓️</span><strong>No entries this month</strong><small>Add a shift, appointment or event to start your agenda.</small></div>';
    const sections = groups.map(([date, entries]) => {
      const d = new Date(date + 'T12:00:00');
      const heading = d.toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'});
      const rows = entries.sort(bySortTime).map(s => {
        const work = isWorkShift(s), meta = typeMeta(s.entry_type);
        const time = work || (s.start_time || s.end_time) ? formatTimeRange(s) : 'All day';
        const who = s.person || 'Household';
        const color = s.color || (who === 'Sandhya' ? '#db2777' : '#2563eb');
        return '<article class="roster-agenda-full-item"><i style="--entry-color:' + escapeHtml(color) + '"></i><span class="roster-agenda-full-icon">' + meta.icon + '</span><div><strong>' + escapeHtml(s.company || s.label || s.entry_type || 'Entry') + '</strong><small>' + escapeHtml(work ? 'Work shift' : (s.entry_type || 'Event')) + ' · ' + escapeHtml(time) + ' · ' + escapeHtml(who) + '</small>' + (s.label ? '<p>' + escapeHtml(s.label) + '</p>' : '') + '</div></article>';
      }).join('');
      return '<section class="roster-agenda-date-group"><header><strong>' + heading + '</strong><span>' + entries.length + ' item' + (entries.length === 1 ? '' : 's') + '</span></header>' + rows + '</section>';
    }).join('');
    return '<div class="roster-agenda-list" aria-label="Monthly agenda">' + sections + '</div>';
  }


  function closeDatePopover() {
    if (!activeDatePopover) return;
    document.removeEventListener('pointerdown', activeDatePopover.outside, true);
    document.removeEventListener('keydown', activeDatePopover.escape, true);
    activeDatePopover.element.remove();
    activeDatePopover = null;
  }

  function openDatePopover(anchor, dateStr) {
    closeDatePopover();
    const entries = state.shifts.filter(item => item.shift_date === dateStr).sort(bySortTime);
    const date = new Date(dateStr + 'T12:00:00');
    const heading = date.toLocaleDateString('en-AU', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
    const popover = document.createElement('section');
    popover.className = 'roster-date-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Entries for ' + heading);
    popover.innerHTML = '<div class="roster-date-popover-head"><div><small>DAY AT A GLANCE</small><strong>' + escapeHtml(heading) + '</strong></div><button type="button" class="roster-date-popover-close" aria-label="Close date details">×</button></div>' +
      (entries.length ? '<div class="roster-date-popover-list">' + entries.map(item => {
        const work = isWorkShift(item);
        const color = item.color || (item.person === 'Sandhya' ? '#db2777' : '#2563eb');
        const title = item.company || item.label || item.entry_type || 'Calendar entry';
        const meta = (item.entry_type || 'Shift') + ' · ' + (item.person || 'Household') + ' · ' + (formatTimeRange(item) || 'All day');
        return '<article class="roster-date-popover-item"><i style="--entry-color:' + escapeHtml(color) + '"></i><span>' + escapeHtml(typeMeta(item.entry_type).icon) + '</span><div><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(meta) + '</small>' + (item.label && work ? '<p>' + escapeHtml(item.label) + '</p>' : '') + '</div></article>';
      }).join('') + '</div>' : '<p class="roster-date-popover-empty">No shifts or events on this date.</p>') +
      '<div class="roster-date-popover-foot"><button type="button" class="roster-date-popover-open">Open day in calendar</button></div>';
    document.body.appendChild(popover);
    const rect = anchor.getBoundingClientRect();
    const bounds = popover.getBoundingClientRect();
    const margin = 10;
    const left = Math.max(margin, Math.min(window.innerWidth - bounds.width - margin, rect.left + rect.width / 2 - bounds.width / 2));
    const top = Math.max(margin, Math.min(window.innerHeight - bounds.height - margin, rect.top - bounds.height - 9));
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
    const outside = event => { if (!popover.contains(event.target) && event.target !== anchor) closeDatePopover(); };
    const escape = event => { if (event.key === 'Escape') { closeDatePopover(); anchor.focus?.(); } };
    activeDatePopover = { element:popover, outside, escape };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    popover.querySelector('.roster-date-popover-close')?.addEventListener('click', closeDatePopover);
    popover.querySelector('.roster-date-popover-open')?.addEventListener('click', () => {
      state.selectedDate = dateStr; state.selectedShiftId = null; state.editingShiftId = null;
      closeDatePopover(); render();
    });
  }

  function renderCalendarMonth(cells, legendItems) {
    return '<div class="cal-weekdays"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span class="wknd">Sat</span><span class="wknd">Sun</span></div><div class="cal-grid">' + cells.join("") + '</div><div class="legend-row">' + legendItems + '</div>';
  }

  async function render() {
    const container = document.getElementById('view-roster');
    if (!container) return;
    if (dateTapTimer) { clearTimeout(dateTapTimer); dateTapTimer = null; lastDateTap = null; }
    closeDatePopover();

    const myName = window.DB.currentPersonName || 'Sachet';
    if (!state.colorInitialized) {
      state.selectedColor = myName === 'Sandhya' ? '#db2777' : '#2563eb';
      state.colorInitialized = true;
    }

    state.shifts = await window.DB.listShifts();
    if ((state.weatherEnabled || state.nextWeatherEnabled) && !Object.keys(state.weather).length && state.weatherStatus === 'off') await loadWeather(true);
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
      const visibleEntries = (filteredByDate[dateStr] || []).sort(bySortTime);
      const specialEntry = visibleEntries.find(e => !isWorkShift(e));

      const earlyBucket = [];
      const dayBucket = [];
      const lateBucket = [];

      for (const s of visibleEntries) {
        const mins = parseToMinutes(s.start_time);
        const c = s.color || (s.person === 'Sandhya' ? '#db2777' : '#2563eb');
        const dotHtml = `<span class="dot" style="background:${c}" title="${escapeHtml(s.person)}: ${escapeHtml(s.company || s.label)}"></span>`;
        if (!String(s.start_time || '').trim()) {
          dayBucket.push(dotHtml);
        } else if (mins < 12 * 60) {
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
          <span class="day-top"><span>${d}</span>${allDayEntries.some((entry) => String(entry.label || entry.notes || '').trim()) ? '<span class="note-indicator" title="Has shift notes" aria-label="Has shift notes">♧</span>' : ''}${specialEntry ? `<span class="calendar-mark" title="${escapeHtml(typeMeta(specialEntry.entry_type).value)}: ${escapeHtml(specialEntry.company || '')}">${escapeHtml(typeMeta(specialEntry.entry_type).icon)}</span>` : ''}${shownWeather ? `<span class="day-weather" title="${escapeHtml(shownWeather.description)}${Number.isFinite(Number(shownWeather.temp))?` · ${Math.round(shownWeather.temp)}°`:''}${Number.isFinite(Number(shownWeather.rain))?` · ${Math.round(shownWeather.rain)}% rain chance`:''}">${shownWeather.icon}<small>${Number.isFinite(Number(shownWeather.temp))?`${Math.round(shownWeather.temp)}°`:''}</small></span>` : ''}</span>
          <span class="cal-dots-lanes">
            <span class="dot-lane start">${earlyDots}</span>
            <span class="dot-lane mid">${dayDots}</span>
            <span class="dot-lane end">${lateDots}</span>
          </span>
        </button>
      `);
    }

    const selectedHoliday = AU_PUBLIC_HOLIDAYS[state.selectedDate] || '';
    const selectedAllEntries = (allByDate[state.selectedDate] || []).sort(bySortTime);

    const dayBannerHtml = selectedAllEntries.length
      ? `
          <div class="day-summary-banner">
            ${selectedAllEntries
              .map((s) => {
                const personClass = s.person === 'Sandhya' ? 'is-sandhya' : 'is-sachet';
                const timePart = formatTimeRange(s) ? ` (${formatTimeRange(s)})` : (isWorkShift(s) ? '' : ' (all day)');
                const typeIcon = isWorkShift(s) ? '' : `${typeMeta(s.entry_type).icon} `;
                return `
                  <div class="day-summary-item ${personClass}">
                    <strong>${escapeHtml(s.person || 'Sachet')}:</strong>
                    <span>${escapeHtml(typeIcon)}${escapeHtml(s.company || s.entry_type || 'Shift')}${escapeHtml(timePart)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
      : '<div class="day-summary-banner"><div class="day-summary-item">No shifts or events entered for this date.</div></div>';

    const selectedShifts = (filteredByDate[state.selectedDate] || []).sort(bySortTime);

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

    // Scheduled monthly hours: based on rostered start/end times (before unpaid breaks).
    const monthlyHoursByPerson = Object.fromEntries(personNames.map(name => [name, 0]));
    const monthlyWorkShiftsByPerson = Object.fromEntries(personNames.map(name => [name, 0]));
    for (const entry of state.shifts) {
      if (!isWorkShift(entry) || !String(entry.shift_date || '').startsWith(`${state.year}-${String(state.month + 1).padStart(2, '0')}-`)) continue;
      const startMinutes = parseToMinutes(entry.start_time);
      const endMinutes = parseToMinutes(entry.end_time);
      if (startMinutes === 9999 || endMinutes === 9999) continue;
      let duration = endMinutes - startMinutes;
      if (duration < 0) duration += 1440;
      if (duration <= 0 || duration > 24 * 60) continue;
      const person = String(entry.person || myName).trim();
      monthlyHoursByPerson[person] = (monthlyHoursByPerson[person] || 0) + duration / 60;
      monthlyWorkShiftsByPerson[person] = (monthlyWorkShiftsByPerson[person] || 0) + 1;
    }
    const monthlyHoursTotal = Object.values(monthlyHoursByPerson).reduce((sum, value) => sum + value, 0);
    const monthlyHoursHtml = `
      <section class="roster-month-insights" aria-label="Monthly roster hours">
        <div class="roster-insights-head"><div><span class="roster-insights-eyebrow">MONTH AT A GLANCE</span><strong>Scheduled hours</strong></div><span class="roster-insights-total">${monthlyHoursTotal.toFixed(1)}h total</span></div>
        <div class="roster-insights-people">
          ${personNames.map((person) => {
            const hours = monthlyHoursByPerson[person] || 0;
            const shifts = monthlyWorkShiftsByPerson[person] || 0;
            const width = monthlyHoursTotal > 0 ? Math.max(0, Math.min(100, hours / monthlyHoursTotal * 100)) : 0;
            const personClass = person === 'Sandhya' ? 'sandhya' : 'sachet';
            return `<div class="roster-insights-person ${personClass}"><div class="roster-insights-person-top"><strong>${escapeHtml(person)}</strong><span>${hours.toFixed(1)}h <small>· ${shifts} shifts</small></span></div><div class="roster-insights-track"><span style="width:${width.toFixed(1)}%"></span></div></div>`;
          }).join('')}
        </div>
        <p class="roster-insights-note">Based on scheduled start and finish times. Unpaid breaks are not deducted.</p>
      </section>`;
    container.innerHTML = `
      ${monthlyHoursHtml}
      <div class="summary-strip">
        ${personNames.map((person,i)=>`<button type="button" class="stat-card ${state.filterPerson===person?'is-active':''}" data-stat-filter="${escapeHtml(person)}"><div class="stat-label">${escapeHtml(person)} Shifts</div><div class="stat-value">${personDayCounts[person]||0}</div></button>`).join('')}
        <button type="button" class="stat-card highlight ${state.filterPerson === 'Both' ? 'is-active' : ''}" data-stat-filter="Both"><div class="stat-label">Everyone Off</div><div class="stat-value">${bothOffDays}</div></button>
      </div>

      ${renderNextShiftBanner(todayStr)}
      ${renderUpcomingAgenda(todayStr)}
      <div class="roster-calendar-layout">
      <div class="card roster-calendar-main">
        <div class="filter-bar">
          <div class="cal-month-title">${monthLabel}</div>
          <div class="calendar-filter-tools">
            <button type="button" id="cal-prev" class="btn-ghost cal-nav-btn" aria-label="Previous month">‹</button>
            <button type="button" id="cal-next" class="btn-ghost cal-nav-btn" aria-label="Next month">›</button><button type="button" id="cal-today" class="cal-today-btn">Today</button>
            <button type="button" id="calendar-view-toggle" class="calendar-view-toggle">${state.calendarView === 'agenda' ? 'Month view' : 'Agenda view'}</button><button type="button" id="weather-toggle" class="weather-enable weather-icon-toggle ${state.weatherEnabled?'is-on':''}" aria-pressed="${state.weatherEnabled}" aria-label="${state.weatherEnabled?'Calendar weather on. Tap to turn off':'Calendar weather off. Tap to turn on'}" title="${state.weatherEnabled?'Calendar weather on':'Calendar weather off'}">${state.weatherStatus==='loading'&&state.weatherEnabled?'◌':state.weatherEnabled?'☀️':'🌙'}</button>
          </div>
        </div>

        ${renderCalendarWeatherStrip(todayStr)}

        ${state.calendarView === "month" ? renderCalendarMonth(cells,legendItems) : renderAgendaList(filteredByDate,state.year,state.month)}
      </div>

      <div class="card roster-day-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
          <div class="selected-day-heading"><button type="button" id="selected-day-today" class="today-jump">Today</button><span class="selected-day-date"><strong>${formatDateAU(state.selectedDate)}</strong></span><span class="selected-day-scope">${state.filterPerson === 'Both' ? 'All Shifts & Events' : `${escapeHtml(state.filterPerson)}'s Shifts`}</span></div>
          <span class="person-lock ${myName === 'Sandhya' ? 'person-lock-sandhya' : 'person-lock-sachet'}">Adding as: ${escapeHtml(myName)}</span>
        </div>

        ${renderSelectedDayWeather(state.selectedDate)}
        ${dayBannerHtml}
        ${selectedHoliday ? `<div class="holiday-banner">Australian Public Holiday: ${escapeHtml(selectedHoliday)}</div>` : ''}
        ${Object.keys(state.legacyMarks).length ? `<div class="legacy-marks-note"><div><strong>${Object.keys(state.legacyMarks).length} date mark${Object.keys(state.legacyMarks).length===1?'':'s'} saved on this device only</strong><span>Move ${Object.keys(state.legacyMarks).length===1?'it':'them'} to your shared calendar so both devices can see ${Object.keys(state.legacyMarks).length===1?'it':'them'}.</span></div><button type="button" id="legacy-marks-import" class="btn-ghost">Move to shared</button></div>` : ''}
        <form id="shift-form" class="shift-form-grid">
          <div class="field full">
            <label for="shift-type">Type</label>
            <select id="shift-type">
              ${ENTRY_TYPES.map(t => `<option value="${t.value}">${t.icon} ${t.value}</option>`).join('')}
            </select>
          </div>
          <div class="field full company-field">
            <label for="shift-company" id="shift-company-label">Company / Label</label>
            ${companyChipsHtml}
            <input id="shift-company" list="company-suggestions" type="text" placeholder="e.g. Rose Lodge, Opal" required />
            <datalist id="company-suggestions">${datalistOptions}</datalist>
          </div>
          <label class="allday-toggle hidden" id="shift-allday-wrap"><input type="checkbox" id="shift-allday" /><span>All day <small>(no start / end time)</small></span></label>
          <div class="field time-field" data-time-field>
            <label>Start Time</label>
            ${renderTimeStepper('start', '7', '00', 'AM')}
          </div>
          <div class="field time-field" data-time-field>
            <label>End Time</label>
            ${renderTimeStepper('end', '3', '00', 'PM')}
          </div>
          <div class="field full">
            <label for="shift-label">Notes (optional)</label>
            <input id="shift-label" type="text" placeholder="e.g. Morning shift" />
          </div>
          <div class="field full" id="shift-color-field">
            <label>Colour <span class="edit-hint">(remembered for each company)</span></label>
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
            <button type="submit" class="btn-primary" id="shift-save-btn">Save to ${formatDateAU(state.selectedDate)}</button>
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
                            ${isWorkShift(s) ? '' : `<span class="type-chip">${escapeHtml(typeMeta(s.entry_type).icon)} ${escapeHtml(s.entry_type)}</span>`}
                            ${timeText ? `<span style="font-size:0.84rem;font-weight:700;color:#334155;">${escapeHtml(timeText)}</span>` : (isWorkShift(s) ? '' : '<span class="type-chip type-chip-muted">All day</span>')}
                          </div>
                          ${s.label ? `<span style="font-size:0.86rem;color:#475569;">${escapeHtml(s.label)}</span>` : ''}
                        </div>
                        ${
                          canDelete
                            ? `<div class="shift-actions">
                                 <button type="button" class="btn-ghost edit-shift" data-id="${escapeHtml(s.id)}" title="Edit name, type, date, time and notes">Edit</button>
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
                                <div class="field edit-type-field">
                                  <label>Type</label>
                                  <select class="edit-type">${ENTRY_TYPES.map(t => `<option value="${t.value}" ${t.value===(s.entry_type||'Shift')?'selected':''}>${t.icon} ${t.value}</option>`).join('')}${ENTRY_TYPES.some(t=>t.value===(s.entry_type||'Shift'))?'':`<option value="${escapeHtml(s.entry_type)}" selected>${escapeHtml(s.entry_type)}</option>`}</select>
                                </div>
                                <div class="field edit-company-field">
                                  <label>Company / Label <span class="edit-hint">Editable</span></label>
                                  <input class="edit-company" type="text" value="${escapeHtml(s.company || '')}" placeholder="Company or label" required />
                                </div>
                                <label class="allday-toggle ${isWorkShift(s)?'hidden':''}"><input type="checkbox" class="edit-allday" ${(!s.start_time && !s.end_time)?'checked':''} /><span>All day <small>(no start / end time)</small></span></label>
                                <div class="field time-field" data-time-field>${`<label>Start Time</label>`}${renderEditTime('edit-start', sParts)}</div>
                                <div class="field time-field" data-time-field><label>End Time</label>${renderEditTime('edit-end', eParts)}</div>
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
                                <button type="submit" class="btn-primary edit-save-btn" style="width:auto;">Save</button>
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
                  <strong>${escapeHtml(activeShift.person || 'Sachet')} · ${escapeHtml(typeMeta(activeShift.entry_type).icon)} ${escapeHtml(activeShift.entry_type || 'Shift')}</strong>
                  <button type="button" id="close-shift-detail" class="btn-ghost">Close</button>
                </div>
                <div style="margin-top:6px;font-size:0.9rem;display:flex;flex-direction:column;gap:3px;">
                  <div><strong>${isWorkShift(activeShift)?'Company / Label':'Title'}:</strong> ${escapeHtml(activeShift.company || activeShift.label || '—')}</div>
                  <div><strong>Date:</strong> ${escapeHtml(formatDateAU(activeShift.shift_date))}</div>
                  <div><strong>Time:</strong> ${escapeHtml(formatTimeRange(activeShift) || (isWorkShift(activeShift) ? 'Not set' : 'All day'))}</div>
                  ${activeShift.label ? `<div><strong>Notes:</strong> ${escapeHtml(activeShift.label)}</div>` : ''}
                </div>
              </div>
            `
            : ''
        }
      </div>
      </div>
    `;

    container.querySelector('#calendar-view-toggle')?.addEventListener('click', () => { state.calendarView = state.calendarView === 'month' ? 'agenda' : 'month'; render(); });
    const calendarSurface = container.querySelector('.roster-calendar-main');
    let swipeStartX = 0, swipeStartY = 0;
    calendarSurface?.addEventListener('touchstart', e => { const t=e.touches?.[0]; if(t){swipeStartX=t.clientX;swipeStartY=t.clientY;} }, {passive:true});
    calendarSurface?.addEventListener('touchend', e => { const t=e.changedTouches?.[0]; if(!t)return; const dx=t.clientX-swipeStartX,dy=t.clientY-swipeStartY; if(Math.abs(dx)>65 && Math.abs(dx)>Math.abs(dy)*1.25){ const next=new Date(state.year,state.month+(dx<0?1:-1),1);state.year=next.getFullYear();state.month=next.getMonth();state.selectedShiftId=null;state.editingShiftId=null;render(); } }, {passive:true});
    container.querySelector('#cal-today')?.addEventListener('click', () => {
      const n = new Date();
      state.year = n.getFullYear();
      state.month = n.getMonth();
      state.selectedDate = fmtDate(n.getFullYear(), n.getMonth(), n.getDate());
      state.selectedShiftId = null;
      state.editingShiftId = null;
      render();
    });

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
      btn.addEventListener('click', event => {
        const dateStr = btn.dataset.date;
        if (event.detail === 0) { clearTimeout(dateTapTimer); lastDateTap = null; openDatePopover(btn, dateStr); return; }
        const now = Date.now();
        if (lastDateTap?.date === dateStr && now - lastDateTap.time <= 360) {
          clearTimeout(dateTapTimer); dateTapTimer = null; lastDateTap = null;
          state.selectedDate = dateStr; state.selectedShiftId = null; state.editingShiftId = null;
          openDatePopover(btn, dateStr);
          return;
        }
        clearTimeout(dateTapTimer);
        lastDateTap = { date:dateStr, time:now };
        dateTapTimer = setTimeout(() => {
          state.selectedDate = dateStr; state.selectedShiftId = null; state.editingShiftId = null;
          lastDateTap = null; dateTapTimer = null; render();
        }, 360);
      });
      btn.addEventListener('dblclick', event => { event.preventDefault(); clearTimeout(dateTapTimer); dateTapTimer = null; lastDateTap = null; state.selectedDate = btn.dataset.date; openDatePopover(btn, btn.dataset.date); });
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
    container.querySelector('#weather-toggle')?.addEventListener('click', async () => {
      state.weatherEnabled = !state.weatherEnabled;
      if (state.weatherEnabled && state.weatherStatus === 'error') state.weatherStatus = 'off';
      if ((state.weatherEnabled || state.nextWeatherEnabled) && !Object.keys(state.weather).length) { state.weatherStatus = 'loading'; render(); await loadWeather(); }
      await render();
    });
    container.querySelector('#next-weather-toggle')?.addEventListener('click', async () => {
      state.nextWeatherEnabled = !state.nextWeatherEnabled;
      try { localStorage.setItem('roster_next_weather', state.nextWeatherEnabled ? '1' : '0'); } catch (_) {}
      if (state.nextWeatherEnabled && state.weatherStatus === 'error') state.weatherStatus = 'off';
      if ((state.weatherEnabled || state.nextWeatherEnabled) && !Object.keys(state.weather).length) { state.weatherStatus = 'loading'; render(); await loadWeather(); }
      await render();
    });
    container.querySelector('#legacy-marks-import')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Moving…';
      const entries = Object.entries(state.legacyMarks);
      const failed = {};
      for (const [date, mark] of entries) {
        try {
          const type = LEGACY_MARK_TYPES[mark?.icon] || 'Plan';
          await window.DB.addShift({ shift_date: date, entry_type: type, company: String(mark?.label || '').trim() || type, start_time: '', end_time: '', label: '', color: state.selectedColor });
        } catch (err) { console.error('Could not move date mark:', err); failed[date] = mark; }
      }
      state.legacyMarks = failed;
      try { if (Object.keys(failed).length) localStorage.setItem('roster_calendar_marks', JSON.stringify(failed)); else localStorage.removeItem('roster_calendar_marks'); } catch (_) {}
      if (Object.keys(failed).length) showRosterError(new Error(`${Object.keys(failed).length} mark(s) could not be moved. They are still saved on this device.`));
      await render();
    });

    // Type picker: adapts the label text, all-day default, company chips and colour field.
    const typeSelect = container.querySelector('#shift-type');
    const allDayBox = container.querySelector('#shift-allday');
    const applyAddFormType = (resetAllDay) => {
      const meta = typeMeta(typeSelect?.value);
      const isShift = meta.value === 'Shift';
      const lbl = container.querySelector('#shift-company-label'); if (lbl) lbl.textContent = meta.title;
      const input = container.querySelector('#shift-company'); if (input) input.placeholder = meta.placeholder;
      container.querySelector('.company-chips')?.classList.toggle('hidden', !isShift);
      container.querySelector('#shift-allday-wrap')?.classList.toggle('hidden', isShift);
      if (resetAllDay && allDayBox) allDayBox.checked = meta.allDay;
      if (isShift && allDayBox) allDayBox.checked = false;
      const hideTimes = !isShift && Boolean(allDayBox?.checked);
      container.querySelectorAll('#shift-form [data-time-field]').forEach(el => el.classList.toggle('hidden', hideTimes));
    };
    typeSelect?.addEventListener('change', () => applyAddFormType(true));
    allDayBox?.addEventListener('change', () => applyAddFormType(false));
    applyAddFormType(false);

    // Edit-form equivalents (all-day toggle + type)
    container.querySelectorAll('.edit-shift-form').forEach((form) => {
      const sync = () => {
        const isShift = form.querySelector('.edit-type')?.value === 'Shift';
        const box = form.querySelector('.edit-allday');
        form.querySelector('.allday-toggle')?.classList.toggle('hidden', isShift);
        if (isShift && box) box.checked = false;
        form.querySelectorAll('[data-time-field]').forEach(el => el.classList.toggle('hidden', !isShift && Boolean(box?.checked)));
      };
      form.querySelector('.edit-type')?.addEventListener('change', (ev) => { const meta = typeMeta(ev.target.value); const box = form.querySelector('.edit-allday'); if (box && meta.value !== 'Shift') box.checked = meta.allDay; sync(); });
      form.querySelector('.edit-allday')?.addEventListener('change', sync);
      sync();
    });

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
      if (state.saving) return;
      const entry_type = container.querySelector('#shift-type').value;
      const company = container.querySelector('#shift-company').value.trim();
      const allDay = entry_type !== 'Shift' && Boolean(container.querySelector('#shift-allday')?.checked);
      const start_time = allDay ? '' : readTime12('start', container);
      const end_time = allDay ? '' : readTime12('end', container);
      const label = container.querySelector('#shift-label').value.trim();
      if (!company) return;
      if (entry_type === 'Shift') {
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(state.selectedDate) || parseToMinutes(start_time) >= 1440 || parseToMinutes(end_time) >= 1440 || parseToMinutes(start_time) === parseToMinutes(end_time)) { showRosterError(new Error('Enter a valid shift date and different start/end times.')); return; }
        const conflict = findShiftConflict(state.selectedDate, start_time, end_time, window.DB.currentPersonName);
        if (conflict) {
          showRosterError(new Error(`Shift conflict: this time overlaps your existing ${conflict.company || 'work'} shift on ${formatDateAU(conflict.shift_date)} (${formatTimeRange(conflict)}).`));
          return;
        }
      }
      state.saving = true;
      const saveBtn = container.querySelector('#shift-save-btn'); if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }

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
        state.saving = false;
        await render();
        if (window.HistoryView) window.HistoryView.render();
      } catch (error) {
        state.saving = false;
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = `Save to ${formatDateAU(state.selectedDate)}`; }
        console.error('Could not add shift:', error);
        showRosterError(error);
      }
    });

    container.querySelector('#shift-list')?.addEventListener('click', async (e) => {
      const delBtn = e.target.closest('.del-shift');
      if (delBtn) {
        const target = state.shifts.find((s) => s.id === delBtn.dataset.id);
        if (!target) return;
        if (!window.confirm(`Delete “${target.company || target.label || target.entry_type}” on ${formatDateAU(target.shift_date)}?`)) return;
        delBtn.disabled = true;
        try {
          await window.DB.deleteShift(target);
          if (state.selectedShiftId === target.id) state.selectedShiftId = null;
          if (state.editingShiftId === target.id) state.editingShiftId = null;
          await render();
          if (window.HistoryView) window.HistoryView.render();
        } catch (error) {
          delBtn.disabled = false;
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
        const entry_type = form.querySelector('.edit-type')?.value || 'Shift';
        const allDay = entry_type !== 'Shift' && Boolean(form.querySelector('.edit-allday')?.checked);
        const start_time = allDay ? '' : `${form.querySelector('.edit-start-hr')?.value}:${form.querySelector('.edit-start-min')?.value} ${form.querySelector('.edit-start-ap')?.value}`;
        const end_time = allDay ? '' : `${form.querySelector('.edit-end-hr')?.value}:${form.querySelector('.edit-end-min')?.value} ${form.querySelector('.edit-end-ap')?.value}`;
        const label = form.querySelector('.edit-label')?.value.trim() || '';
        const color = form.querySelector('.edit-color')?.value || '#2563eb';
        if (entry_type === 'Shift') {
          if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(shift_date) || parseToMinutes(start_time) >= 1440 || parseToMinutes(end_time) >= 1440 || parseToMinutes(start_time) === parseToMinutes(end_time)) { showRosterError(new Error('Enter a valid shift date and different start/end times.')); return; }
          const conflict = findShiftConflict(shift_date, start_time, end_time, window.DB.currentPersonName, id);
          if (conflict) {
            showRosterError(new Error(`Shift conflict: this time overlaps your existing ${conflict.company || 'work'} shift on ${formatDateAU(conflict.shift_date)} (${formatTimeRange(conflict)}).`));
            return;
          }
        }
        const saveBtn = form.querySelector('.edit-save-btn'); if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }

        try {
          if (typeof window.DB.updateShift === 'function') {
            clearRosterError();
            await window.DB.updateShift(id, { shift_date, company, start_time, end_time, label, color, entry_type });
          }
          state.editingShiftId = null;
          await render();
          if (window.HistoryView) window.HistoryView.render();
        } catch (error) {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; }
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

  // ---------- Edit labels: rename a company / event title across all of the signed-in person's own entries ----------
  async function openLabelEditor() {
    document.querySelector('#label-editor-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'label-editor-overlay';
    overlay.className = 'time-modal-backdrop';
    overlay.innerHTML = '<section class="time-modal time-sheet label-sheet" role="dialog" aria-modal="true" aria-label="Edit labels"><span class="time-sheet-grabber" aria-hidden="true"></span><div class="time-modal-head"><div><span class="eyebrow">EDIT LABELS</span><h3>Rename shifts &amp; events</h3></div><button type="button" class="time-modal-close" aria-label="Close">×</button></div><div class="label-sheet-body"><p class="label-hint">Loading…</p></div></section>';
    document.body.appendChild(overlay);
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('.time-modal-close')) close(); });
    const body = overlay.querySelector('.label-sheet-body');

    let shifts;
    try { shifts = await window.DB.listShifts(); }
    catch (err) { body.innerHTML = `<p class="label-hint label-error">${escapeHtml(err?.message || 'Could not load your entries.')}</p>`; return; }

    const myId = window.DB.currentUser?.id;
    const groups = new Map();
    for (const s of shifts) {
      const name = String(s.company || '').trim();
      if (!name || s.owner_id !== myId) continue;
      const type = s.entry_type || 'Shift';
      const key = `${type}|${name.toLowerCase()}`;
      const g = groups.get(key) || { type, name, count: 0 };
      g.count += 1;
      groups.set(key, g);
    }
    const typeOrder = [...ENTRY_TYPES.map(t => t.value), ...new Set([...groups.values()].map(g => g.type).filter(t => !ENTRY_TYPES.some(x => x.value === t)))];
    const sections = typeOrder.map(type => {
      const rows = [...groups.values()].filter(g => g.type === type).sort((a, b) => a.name.localeCompare(b.name));
      if (!rows.length) return '';
      return `<div class="label-group"><div class="time-modal-label">${escapeHtml(typeMeta(type).icon)} ${escapeHtml(type)}</div>${rows.map(g => `<div class="label-row" data-type="${escapeHtml(g.type)}" data-name="${escapeHtml(g.name)}"><div class="label-row-edit"><input type="text" maxlength="80" value="${escapeHtml(g.name)}" aria-label="Rename ${escapeHtml(g.name)}" /><button type="button" class="btn-primary label-save" disabled>Save</button></div><p class="label-msg"><span class="label-count">${g.count} ${g.count === 1 ? 'entry' : 'entries'}</span></p></div>`).join('')}</div>`;
    }).join('');
    body.innerHTML = sections
      ? `<p class="label-hint">Change a name once and every one of your entries using it is updated and synced to all devices. Pay rates and pay cycles move with a renamed company. Entries that belong to someone else are not changed.</p>${sections}`
      : '<p class="label-hint">You have no shifts or events to rename yet.</p>';

    body.querySelectorAll('.label-row').forEach((row) => {
      const input = row.querySelector('input'), btn = row.querySelector('.label-save'), msg = row.querySelector('.label-msg');
      input.addEventListener('input', () => { btn.disabled = !input.value.trim() || input.value.trim() === row.dataset.name; });
      btn.addEventListener('click', async () => {
        const oldName = row.dataset.name, newName = input.value.trim();
        btn.disabled = true; input.disabled = true; btn.textContent = 'Saving…';
        try {
          const result = await window.DB.renameLabel(row.dataset.type, oldName, newName);
          row.dataset.name = newName;
          msg.innerHTML = `<span class="label-ok">Renamed · ${result.updated} ${result.updated === 1 ? 'entry' : 'entries'} updated</span>`;
          btn.textContent = 'Save';
          await render();
          window.PayView?.render?.();
          window.HistoryView?.render?.();
        } catch (err) {
          msg.innerHTML = `<span class="label-error">${escapeHtml(err?.message || 'Could not rename.')}</span>`;
          btn.textContent = 'Save'; btn.disabled = false;
        } finally { input.disabled = false; }
      });
    });
  }

  // Refresh: reload shifts from Supabase and the forecast (if enabled), then redraw.
  async function refresh() {
    if (state.weatherEnabled || state.nextWeatherEnabled) { state.weather = {}; state.weatherStatus = 'off'; }
    await render();
  }

  window.RosterView = { render, refresh, openLabelEditor, resetToToday: () => { const n=new Date(); state.selectedDate=fmtDate(n.getFullYear(),n.getMonth(),n.getDate()); state.year=n.getFullYear(); state.month=n.getMonth(); state.selectedShiftId=null; state.editingShiftId=null; } };
})();
