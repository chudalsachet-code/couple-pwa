(() => {
  const PRESET_COLORS = [
    { name: 'Blue', hex: '#2563eb' },
    { name: 'Pink', hex: '#db2777' },
    { name: 'Green', hex: '#16a34a' },
    { name: 'Purple', hex: '#7c3aed' },
    { name: 'Orange', hex: '#ea580c' },
    { name: 'Teal', hex: '#0d9488' },
    { name: 'Amber', hex: '#d97706' },
    { name: 'Red', hex: '#dc2626' },
    { name: 'Brown', hex: '#92400e' }
  ];

  const MINUTE_STEPS = ['00', '15', '30', '45'];

  const LONG_PRESS_MS = 500;
  let activeDatePopover = null;
  let addSheet = null;
  let lastCalendarTap = { date: '', at: 0 };

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedDate: (() => { const n=new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; })(),
    selectedShiftId: null,
    editingShiftId: null,
    selectedColor: '#2563eb',
    filterPerson: 'All', // 'All' or a member name
    view: 'month', // 'month' | 'year'
    calMode: (() => { try { return localStorage.getItem('roster_cal_mode') === 'ad' ? 'ad' : 'bs'; } catch (_) { return 'bs'; } })(),
    bsYear: 2083, bsMonth: 8,
    shifts: [],
    colorInitialized: false,
    weather: {},
    weatherStatus: 'off',
    weatherEnabled: (() => { try { return localStorage.getItem('roster_calendar_weather') !== '0'; } catch (_) { return true; } })(),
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

  // Whole calendar days between two YYYY-MM-DD dates via UTC components: DST-proof.
  function dayDiff(fromStr, toStr) {
    const parse = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
    return Math.round((parse(toStr) - parse(fromStr)) / 86400000);
  }
  function relativeDayLabel(dateStr, todayStr) {
    const n = dayDiff(todayStr, dateStr);
    if (!Number.isFinite(n)) return '';
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    return n < 0 ? `${-n} days ago` : `Coming up in ${n} days`;
  }
  const todayLocalStr = () => { const n = new Date(); return fmtDate(n.getFullYear(), n.getMonth(), n.getDate()); };

  // ---------- Bikram Sambat (BS) conversion ----------
  // Month lengths BS 2000-2099, compact: each digit = days-29 for Baisakh..Chaitra.
  // Anchor: BS 2000-01-01 = AD 1943-04-14. Verified anchors:
  // 2083-09-11=2026-12-26, 2083-08-08=2026-11-24, 2083-10-28=2027-02-11, 2073-01-11=2016-04-23.
  const BS_MONTHS = ['Baisakh','Jestha','Asar','Shrawan','Bhadra','Asoj','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
  const BS_TABLE = ('132321110102 223222101011 223321101011 232321110012 132321110102 223222101011 223321101011 232321110012 222322011002 223222101011 '
    + '223321101011 232321110012 222322011011 223222101011 223321101011 232321110012 222322011011 223222101011 232321101011 232321110102 '
    + '222322101011 223222101011 232321110011 232321110102 222322101011 223222101011 232321110012 132321110102 223222101011 223231101011 '
    + '232321110012 132321110102 223222101011 223321101011 232321110012 132322011002 223222101011 223321101011 232321110012 222322011011 '
    + '223222101011 223321101011 232321110012 222322011011 223222101011 232321101011 232321110012 222322101011 223222101011 232321110011 '
    + '232321110102 222322101011 223222101011 232321110011 232321110102 223222101011 223231101011 232321110012 132321110102 223222101011 '
    + '223321101011 232321110012 132322010102 223222101011 223321101011 232321110012 222322011002 223222101011 223321101011 232321110012 '
    + '222322011011 223222101011 232321101011 232321110012 222322101011 223222101011 232321110011 232321110102 222322101011 223222101011 '
    + '232321110011 232321110102 223222101011 223222101011 223221110111 232312110111 132321110111 223222110111 123312110111 132321110111 '
    + '132321110111 223222110111 123321110111 223221110111 223221110111 223222101111 123321101011 232321110111 223222010102 223222100111 ').split(' ').filter(Boolean).map(r => [...r].map(c => 29 + Number(c)));
  const BS_EPOCH = Date.UTC(1943, 3, 14);
  const bsDaysInMonth = (y, m) => (BS_TABLE[y - 2000] || [])[m] || 30; // m 0-based
  function bsToAdStr(y, m, d) { // m 0-based
    let days = 0;
    for (let yy = 2000; yy < y; yy++) days += BS_TABLE[yy - 2000].reduce((a, b) => a + b, 0);
    for (let mm = 0; mm < m; mm++) days += bsDaysInMonth(y, mm);
    const t = new Date(BS_EPOCH + (days + d - 1) * 86400000);
    return fmtDate(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  }
  function adToBs(dateStr) {
    const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    let days = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - BS_EPOCH) / 86400000);
    if (days < 0) return null;
    let y = 2000;
    while (y <= 2099) {
      const yearDays = BS_TABLE[y - 2000].reduce((a, b) => a + b, 0);
      if (days < yearDays) break;
      days -= yearDays; y++;
    }
    if (y > 2099) return null;
    let mo = 0;
    while (days >= bsDaysInMonth(y, mo)) { days -= bsDaysInMonth(y, mo); mo++; }
    return { year: y, month: mo, day: days + 1 };
  }
  const bsLabel = dateStr => { const b = adToBs(dateStr); return b ? `${BS_MONTHS[b.month]} ${b.day}` : ''; };
  function relativeShort(dateStr, todayStr) {
    const n = dayDiff(todayStr, dateStr);
    if (!Number.isFinite(n)) return '';
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    return n < 0 ? `${-n} days ago` : `In ${n} days`;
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
      ? 'This shift overlaps with another of your own shifts. Choose a different time. Overlaps with other household members are still allowed.'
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

  function compactUsualTime(value) {
    return String(value || '').replace(/:00(?=\s*(?:AM|PM)$)/i, '').replace(/\b(AM|PM)\b/i, (_, period) => period.toUpperCase());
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

  // Use the shared pure interval helper so UI and database preflight checks agree.
  function findShiftConflict(shiftDate, startTime, endTime, person, excludeId = null) {
    const candidate = {
      entry_type: 'Shift',
      shift_date: shiftDate,
      start_time: startTime,
      end_time: endTime,
      person
    };
    const conflicts = window.PayUtils.findOverlaps([
      candidate,
      ...state.shifts.filter(existing => String(existing.id) !== String(excludeId || ''))
    ]);
    return conflicts.find(item => item.first === candidate)?.second || null;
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
    overlay.addEventListener('click',e=>{if(e.target===overlay){overlay.remove();return;} const b=e.target.closest('button'); if(!b)return; if(b.dataset.hour){h=b.dataset.hour;update();} else if(b.dataset.minute){m=b.dataset.minute;update();} else if(b.dataset.period){ap=b.dataset.period;update();} else if(b.classList.contains('time-modal-close')||b===overlay){overlay.remove();} else if(b.classList.contains('time-modal-apply')){root.querySelector(`#${prefix}-hr`).value=h;root.querySelector(`#${prefix}-min`).value=m;root.querySelector(`#${prefix}-ap`).value=ap; const v=root.querySelector(`[data-time-open="${prefix}"] .time-open-value`) || root.querySelector(`[data-time-open-edit="${prefix}"] .time-open-value`); if(v)v.textContent=`${h}:${m} ${ap}`; overlay.remove(); state.afterTime?.();}});
  }

  function openTimePickerForEdit(prefix, form) {
    const hr=form.querySelector(`.${prefix}-hr`), min=form.querySelector(`.${prefix}-min`), ap=form.querySelector(`.${prefix}-ap`);
    const fake={querySelector:(sel)=>{ if(sel===`#${prefix}-hr`)return hr;if(sel===`#${prefix}-min`)return min;if(sel===`#${prefix}-ap`)return ap;if(sel===`[data-time-open=\"${prefix}\"] .time-open-value`)return form.querySelector(`[data-time-open-edit=\"${prefix}\"] .time-open-value`);if(sel===`[data-time-open-edit=\"${prefix}\"] .time-open-value`)return form.querySelector(`[data-time-open-edit=\"${prefix}\"] .time-open-value`);return null; }};
    openTimePicker(prefix,fake);
    const overlay=document.querySelector('#time-picker-overlay');
  }

  function renderEditTime(prefix, parts) { return `<div class="time-picker" data-time-prefix="${prefix}"><input type="hidden" class="${prefix}-hr" value="${parts.hr}"><input type="hidden" class="${prefix}-min" value="${parts.min}"><input type="hidden" class="${prefix}-ap" value="${parts.ap}"><button type="button" class="time-open-button" data-time-open-edit="${prefix}"><span class="time-open-value">${parts.hr}:${parts.min} ${parts.ap}</span><span class="time-open-hint">Tap to choose</span><span class="time-open-chevron">⌄</span></button></div>`; }

  async function loadWeather({ manual = false } = {}) {
    state.weatherStatus = 'loading';
    try {
      const { days, at } = await window.Weather.load({ manual });
      state.weather = days; state.weatherAt = at; state.weatherStatus = 'ready';
    } catch (error) {
      state.weather = {}; state.weatherStatus = error?.denied ? 'denied' : 'error';
      if (manual) window.UI.notify(error?.message || 'Could not load weather forecast.');
    }
  }

  // One weather card above the calendar: the selected day in detail plus the days ahead.
  function renderWeatherCard(dateStr, todayStr) {
    if (!state.weatherEnabled) return '';
    const days = Object.keys(state.weather).filter(d => d >= todayStr).sort();
    if (state.weatherStatus !== 'ready' || !days.length) {
      const loading = state.weatherStatus === 'loading';
      return `<section class="wx wx-empty"><span>${loading ? '◌' : '🌤️'}</span><div><strong>${loading ? 'Getting your local forecast…' : state.weatherStatus === 'denied' ? 'Location is blocked' : 'Weather is not available'}</strong><small>${loading ? 'One moment' : 'Allow location access to see it.'}</small></div>${loading ? '' : '<button type="button" data-wx-retry>Try again</button>'}</section>`;
    }
    const shown = state.weather[dateStr] ? dateStr : days[0];
    const wx = state.weather[shown];
    const n = (v, suffix = '') => Number.isFinite(Number(v)) && v !== null ? Math.round(Number(v)) + suffix : '—';
    const clock = v => v ? new Date(v).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '—';
    const at = d => new Date(d + 'T12:00:00');
    const label = shown === todayStr ? 'Today' : at(shown).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' });
    return `<section class="wx wx-${wx.kind}" aria-label="Local weather">
      <div class="wx-now"><div><small>${escapeHtml(label)}</small><strong>${n(wx.temp, '°')}</strong><span>${escapeHtml(wx.description)} · low ${n(wx.min, '°')} · feels ${n(wx.feels, '°')}</span></div><i>${wx.icon}</i></div>
      ${shown !== dateStr ? '<p class="wx-note">No forecast for the selected date yet, so this shows today.</p>' : ''}
      <dl><div><dt>Rain</dt><dd>${n(wx.rain, '%')}</dd></div><div><dt>Wind</dt><dd>${n(wx.wind, ' km/h')}</dd></div><div><dt>UV</dt><dd>${n(wx.uv)}</dd></div><div><dt>Sunset</dt><dd>${clock(wx.sunset)}</dd></div></dl>
      <div class="wx-days">${days.map(d => { const w = state.weather[d]; return `<button type="button" data-wx-date="${d}" class="${d === shown ? 'is-on' : ''}"><small>${d === todayStr ? 'Now' : at(d).toLocaleDateString('en-AU', { weekday: 'short' })}</small><i>${w.icon}</i><b>${n(w.temp, '°')}</b><em>${n(w.min, '°')}</em></button>`; }).join('')}</div>
    </section>`;
  }

  function closeDatePopover() {
    if (!activeDatePopover) return;
    activeDatePopover.scrim.remove();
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
        const color = window.DB.entryColor(item);
        const title = item.company || item.label || item.entry_type || 'Calendar entry';
        const meta = (item.entry_type || 'Shift') + ' · ' + (item.person || 'Household') + ' · ' + (formatTimeRange(item) || 'All day');
        const canManage = item.person === window.DB.currentPersonName || (item.owner_id && item.owner_id === window.DB.currentUser?.id);
        return '<article class="roster-date-popover-item"><i style="--entry-color:' + escapeHtml(color) + '"></i><span>' + escapeHtml(typeMeta(item.entry_type).icon) + '</span><div class="roster-date-popover-copy"><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(meta) + '</small>' + (item.label && work ? '<p>' + escapeHtml(item.label) + '</p>' : '') + '</div>' +
          (canManage ? '<div class="roster-date-popover-actions"><button type="button" data-popover-edit="' + escapeHtml(item.id) + '">Edit</button><button type="button" data-popover-delete="' + escapeHtml(item.id) + '">Delete</button></div>' : '<small class="roster-date-view-only">View only</small>') + '</article>';
      }).join('') + '</div>' : '<div class="roster-date-popover-empty">Nothing scheduled for this date.</div>') +
      '<div class="roster-date-popover-foot"><button type="button" class="roster-date-popover-add">+ Add shift or event</button><button type="button" class="roster-date-popover-open">Open day in calendar</button></div>';
    const scrim = document.createElement('div');
    scrim.className = 'sheet-scrim roster-date-scrim';
    document.body.append(scrim, popover);
    const rect = anchor.getBoundingClientRect();
    const bounds = popover.getBoundingClientRect();
    const margin = 10;
    const left = Math.max(margin, Math.min(window.innerWidth - bounds.width - margin, rect.left + rect.width / 2 - bounds.width / 2));
    const top = Math.max(margin, Math.min(window.innerHeight - bounds.height - margin, rect.top - bounds.height - 9));
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
    const dismiss = () => { closeDatePopover(); paint(); };
    // Only a tap that starts on the backdrop closes it, so lifting the finger after a hold does not.
    let armed = false;
    scrim.addEventListener('pointerdown', () => { armed = true; });
    scrim.addEventListener('click', () => { if (armed) dismiss(); });
    const escape = event => { if (event.key === 'Escape') dismiss(); };
    activeDatePopover = { element:popover, scrim, escape };
    document.addEventListener('keydown', escape, true);
    popover.querySelector('.roster-date-popover-close')?.addEventListener('click', dismiss);
    popover.querySelector('.roster-date-popover-open')?.addEventListener('click', () => {
      state.selectedDate = dateStr; state.selectedShiftId = null; state.editingShiftId = null;
      closeDatePopover(); paint();
    });
    popover.querySelector('.roster-date-popover-add')?.addEventListener('click', async () => {
      closeDatePopover(); window.RosterView.openAdd(dateStr); await render();
    });
    popover.querySelectorAll('[data-popover-edit]').forEach(button => button.addEventListener('click', async () => {
      const id = button.dataset.popoverEdit;
      state.selectedDate = dateStr; state.selectedShiftId = id; state.editingShiftId = id;
      closeDatePopover(); await render();
      containerScrollToShiftEditor();
    }));
    popover.querySelectorAll('[data-popover-delete]').forEach(button => button.addEventListener('click', async () => {
      const target = state.shifts.find(item => String(item.id) === String(button.dataset.popoverDelete));
      if (!target) return;
      if (!await window.UI.confirm('Delete “' + (target.company || target.label || target.entry_type || 'entry') + '” on ' + formatDateAU(target.shift_date) + '?')) return;
      button.disabled = true;
      try {
        await window.DB.deleteShift(target);
        state.shifts = state.shifts.filter(item => String(item.id) !== String(target.id));
        if (state.selectedShiftId === target.id) state.selectedShiftId = null;
        if (state.editingShiftId === target.id) state.editingShiftId = null;
        closeDatePopover(); await render();
        window.HistoryView?.render?.();
      } catch (error) {
        button.disabled = false;
        window.UI.notify(error?.message || 'Could not delete this entry.');
      }
    }));
  }

  function containerScrollToShiftEditor() {
    document.querySelector('#view-roster .edit-shift-form')?.scrollIntoView({ block:'nearest', behavior:'smooth' });
  }

  function ensureBs() {
    const b = adToBs(state.selectedDate);
    if (b && !state.__bsInit) { state.bsYear = b.year; state.bsMonth = b.month; state.__bsInit = true; }
  }
  function renderCalendarMonth(cells, legendItems) {
    if (state.calMode === 'bs') {
      return '<div class="cal-weekdays patro-wd"><span class="wknd">Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span class="wknd">Sa</span></div><div class="cal-grid">' + cells.join("") + '</div><div class="legend-row">' + legendItems + '</div>';
    }
    return '<div class="cal-weekdays"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span class="wknd">Sat</span><span class="wknd">Sun</span></div><div class="cal-grid">' + cells.join("") + '</div><div class="legend-row">' + legendItems + '</div>';
  }

  // ---------- Rendering ----------
  // The roster keeps one fixed shell. Each part below rewrites only its own slot, and only when its
  // markup actually changed, so taps keep focus, scroll position and anything typed into a form.

  function setSlot(slot, html) {
    if (!slot || slot.__html === html) return false;
    const focused = slot.contains(document.activeElement) ? document.activeElement : null;
    const key = focused && ['id', 'data-date', 'data-stat-filter', 'data-wx-date'].find(name => focused.hasAttribute(name));
    const selector = key && `[${key}="${CSS.escape(focused.getAttribute(key))}"]`;
    const strip = () => slot.querySelector('.wx-days') || slot;
    const scroll = strip().scrollLeft;
    slot.innerHTML = html;
    slot.__html = html;
    strip().scrollLeft = scroll;
    if (selector) slot.querySelector(selector)?.focus({ preventScroll: true });
    return true;
  }

  const slotOf = (container, name) => container.querySelector(`[data-slot="${name}"]`);

  function ensureShell(container) {
    if (slotOf(container, 'calendar')) return;
    container.innerHTML = `
      <p class="offline-banner" data-offline role="status" hidden>You are offline. The roster can be read, but changes need a connection.</p>
      <div class="summary-strip" data-slot="summary"></div>
      <div class="r-slot" data-slot="weather"></div>
      <div class="roster-calendar-layout">
      <div class="card roster-calendar-main">
        <div class="cal-view-bar">
          <div class="cal-segmented bsad-toggle" role="tablist" aria-label="Calendar system">
            <button type="button" role="tab" data-cal-mode="bs">BS</button>
            <button type="button" role="tab" data-cal-mode="ad">AD</button>
          </div>
          <div class="cal-segmented" role="tablist" aria-label="Calendar view">
            <button type="button" role="tab" data-cal-view="month">Monthly</button>
            <button type="button" role="tab" data-cal-view="year">Yearly</button>
          </div>
          <label class="cal-jump"><span class="sr-only">Jump to date</span><input type="date" id="cal-jump-date" aria-label="Jump to date"></label>
        </div>
        <div class="filter-bar">
          <button type="button" class="cal-month-title" data-open-date-picker aria-haspopup="dialog" aria-label="Choose date"><span></span><small></small><span class="cal-title-chev" aria-hidden="true">⌄</span></button>
          <div class="calendar-filter-tools">
            <button type="button" id="cal-prev" class="btn-ghost cal-nav-btn" aria-label="Previous month">‹</button>
            <button type="button" id="cal-next" class="btn-ghost cal-nav-btn" aria-label="Next month">›</button><button type="button" id="cal-today" class="cal-today-btn">Today</button>
<button type="button" id="weather-toggle" class="weather-enable weather-icon-toggle"></button>
            <details class="cal-menu"><summary class="btn-ghost cal-nav-btn" aria-label="Calendar file options">⋯</summary>
              <div class="cal-menu-list">
                <button type="button" data-ics-export>Export calendar (.ics)</button>
                <button type="button" data-ics-import>Import calendar (.ics)</button>
                <input type="file" data-ics-file accept=".ics,text/calendar" hidden>
              </div>
            </details>
          </div>
        </div>
        <div class="r-slot" data-slot="calendar"></div>
      </div>
      <div class="card roster-day-panel">
        <div class="r-slot" data-slot="day"></div>
        <div class="r-slot" data-slot="add"></div>
      </div>
      </div>
      <div class="r-slot" data-slot="insights"></div>`;
  }

  // Load the shared data. Painting afterwards never needs the network.
  async function hydrateState() {
    state.shifts = await window.DB.listShifts();
    if (state.weatherStatus === 'ready' && Date.now() - state.weatherAt >= window.Weather.TTL) state.weatherStatus = 'off';
    if (state.weatherEnabled && state.weatherStatus === 'off') await loadWeather();
  }

  // Everything the parts need, worked out once per paint from the loaded data.
  function buildModel() {
    const myName = window.DB.currentPersonName;
    const personNames = [...new Set([myName, ...window.DB.members.map(m => String(m.display_name || '').trim()).filter(Boolean), ...state.shifts.map(x => String(x.person || '').trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
    if (state.filterPerson !== 'All' && !personNames.includes(state.filterPerson)) state.filterPerson = 'All';
    const personDayCounts = Object.fromEntries(personNames.map(name => [name, 0]));
    ensureBs();
    const bsMode = state.calMode === 'bs';
    const first = bsMode ? new Date(bsToAdStr(state.bsYear, state.bsMonth, 1) + 'T12:00:00') : new Date(state.year, state.month, 1);
    const startOffset = bsMode ? first.getDay() : (first.getDay() + 6) % 7; // BS: Sunday-first like reference
    const daysInMonth = bsMode ? bsDaysInMonth(state.bsYear, state.bsMonth) : new Date(state.year, state.month + 1, 0).getDate();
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
        companyLegend.set(key, window.DB.entryColor(s));
      }
    }
      if (window.PayUtils.matchesPerson(s, state.filterPerson)) {
        if (!filteredByDate[s.shift_date]) filteredByDate[s.shift_date] = [];
        filteredByDate[s.shift_date].push(s);
      }
    }

    let bothOffDays = 0;

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      if (bsMode) {
        const prev = new Date(first); prev.setDate(prev.getDate() - (startOffset - i));
        const ds = fmtDate(prev.getFullYear(), prev.getMonth(), prev.getDate());
        const b = adToBs(ds);
        cells.push(`<button type="button" class="cal-day is-other" data-date="${ds}"><span class="day-top"><span class="bs-day">${b ? b.day : ''}</span><span class="ad-day">${prev.getDate()}</span></span></button>`);
      } else cells.push('<div class="cal-empty"></div>');
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = bsMode ? bsToAdStr(state.bsYear, state.bsMonth, d) : fmtDate(state.year, state.month, d);
      const colIndex = (startOffset + d - 1) % 7;
      const isWeekend = bsMode ? (colIndex === 0 || colIndex === 6) : (colIndex === 5 || colIndex === 6);
      const holidayName = window.Region.holidayName(dateStr);

      const allDayEntries = allByDate[dateStr] || [];
      const workingPeople = personNames.filter(person => allDayEntries.some(s => s.person === person && isWorkShift(s)));
      if (workingPeople.length) workingPeople.forEach(person => { personDayCounts[person] = (personDayCounts[person] || 0) + 1; });
      else bothOffDays++;

      const visibleEntries = (filteredByDate[dateStr] || []).sort(bySortTime);
      const specialEntry = visibleEntries.find(e => !isWorkShift(e));

      const earlyBucket = [];
      const dayBucket = [];
      const lateBucket = [];

      for (const s of visibleEntries) {
        const mins = parseToMinutes(s.start_time);
        const c = window.DB.entryColor(s);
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

      const shown = workingPeople.filter(person => state.filterPerson === 'All' || state.filterPerson === person);
      // Tint the day with one band per person working.
      const stops = shown.map((person, i) => `color-mix(in srgb, ${window.DB.memberColor(person)} 20%, var(--surface)) ${(i / shown.length * 100).toFixed(1)}% ${((i + 1) / shown.length * 100).toFixed(1)}%`);

      const cls = [
        'cal-day',
        isWeekend ? 'is-weekend' : '',
        holidayName ? 'is-holiday' : '',
        shown.length ? 'has-people' : '',
        dateStr === todayStr ? 'is-today' : ''
      ].filter(Boolean).join(' ');

      cells.push(`
        <button type="button" class="${cls}" data-date="${dateStr}"${stops.length ? ` style="--day-tint:linear-gradient(145deg, ${stops.join(', ')})"` : ''}>
          <span class="day-top">${bsMode ? `<span class="bs-day">${d}</span><span class="ad-day">${Number(dateStr.slice(8, 10))}</span>` : `<span>${d}</span>`}${allDayEntries.some((entry) => String(entry.label || entry.notes || '').trim()) ? '<span class="note-indicator" title="Has shift notes" aria-label="Has shift notes">♧</span>' : ''}${specialEntry ? `<span class="calendar-mark" title="${escapeHtml(typeMeta(specialEntry.entry_type).value)}: ${escapeHtml(specialEntry.company || '')}">${escapeHtml(typeMeta(specialEntry.entry_type).icon)}</span>` : ''}</span>
          <span class="cal-dots-lanes">
            <span class="dot-lane start">${earlyDots}</span>
            <span class="dot-lane mid">${dayDots}</span>
            <span class="dot-lane end">${lateDots}</span>
          </span>
        </button>
      `);
    }

    if (bsMode) {
      const total = Math.ceil((startOffset + daysInMonth) / 7) * 7;
      for (let i = startOffset + daysInMonth; i < total; i++) {
        const next = new Date(first); next.setDate(next.getDate() + i);
        const ds = fmtDate(next.getFullYear(), next.getMonth(), next.getDate());
        const b = adToBs(ds);
        cells.push(`<button type="button" class="cal-day is-other" data-date="${ds}"><span class="day-top"><span class="bs-day">${b ? b.day : ''}</span><span class="ad-day">${next.getDate()}</span></span></button>`);
      }
    }
    return { myName, personNames, personDayCounts, filteredByDate, companyLegend, bothOffDays, cells, first, todayStr };
  }

  // Company names known from shifts and saved colours, de-duplicated case-insensitively.
  function companyList(companyLegend) {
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

    return uniqueCompanies;
  }

  function myWorkShifts(myName) {
    return state.shifts.filter(x => isWorkShift(x) && x.person === myName && x.start_time && x.end_time);
  }

  function renderSummary(container, model) {
    const { personNames, personDayCounts, bothOffDays } = model;
    setSlot(slotOf(container, 'summary'), `
        ${personNames.map(person=>`<button type="button" class="stat-card ${state.filterPerson===person?'is-active':''}" data-stat-filter="${escapeHtml(person)}" data-member="${escapeHtml(person)}" style="--member:${window.DB.memberColor(person)}"><div class="stat-label">${escapeHtml(person)} Shifts</div><div class="stat-value">${personDayCounts[person]||0}</div></button>`).join('')}
        <button type="button" class="stat-card highlight ${state.filterPerson === 'All' ? 'is-active' : ''}" data-stat-filter="All"><div class="stat-label">${personNames.length > 1 ? 'Everyone Off' : 'Days Off'}</div><div class="stat-value">${bothOffDays}</div></button>`);
  }

  function renderWeather(container, model) {
    setSlot(slotOf(container, 'weather'), renderWeatherCard(state.selectedDate, model.todayStr));
  }

  function renderYearGrid(model) {
    if (state.calMode === 'bs') {
      ensureBs();
      const months = BS_MONTHS.map((name, m) => {
        const firstAd = bsToAdStr(state.bsYear, m, 1);
        const offset = new Date(firstAd + 'T12:00:00').getDay();
        const days = bsDaysInMonth(state.bsYear, m);
        let cells = '<span class="yr-empty"></span>'.repeat(offset);
        for (let d = 1; d <= days; d++) {
          const ds = bsToAdStr(state.bsYear, m, d);
          const count = (model.filteredByDate[ds] || []).length;
          const cls = ['yr-day', count ? 'has-entries' : '', count > 1 ? 'is-dense' : '', ds === model.todayStr ? 'is-today' : '', ds === state.selectedDate ? 'is-selected' : ''].filter(Boolean).join(' ');
          cells += `<button type="button" class="${cls}" data-year-date="${ds}" aria-label="${name} ${d}, ${state.bsYear}">${d}</button>`;
        }
        return `<section class="yr-month"><button type="button" class="yr-month-name" data-year-month="${m}">${name}</button><div class="yr-weekdays"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div><div class="yr-grid">${cells}</div></section>`;
      }).join('');
      return `<div class="yr-year">${months}</div>`;
    }
    const months = Array.from({ length: 12 }, (_, m) => {
      const first = new Date(state.year, m, 1);
      const offset = (first.getDay() + 6) % 7;
      const days = new Date(state.year, m + 1, 0).getDate();
      let cells = '<span class="yr-empty"></span>'.repeat(offset);
      for (let d = 1; d <= days; d++) {
        const ds = fmtDate(state.year, m, d);
        const count = (model.filteredByDate[ds] || []).length;
        const cls = ['yr-day', count ? 'has-entries' : '', count > 1 ? 'is-dense' : '', ds === model.todayStr ? 'is-today' : '', ds === state.selectedDate ? 'is-selected' : ''].filter(Boolean).join(' ');
        cells += `<button type="button" class="${cls}" data-year-date="${ds}" aria-label="${ds}${count ? `, ${count} ${count === 1 ? 'entry' : 'entries'}` : ''}">${d}</button>`;
      }
      return `<section class="yr-month"><button type="button" class="yr-month-name" data-year-month="${m}">${first.toLocaleString('en-AU', { month: 'long' })}</button><div class="yr-weekdays"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div><div class="yr-grid">${cells}</div></section>`;
    }).join('');
    return `<div class="yr-year">${months}</div>`;
  }

  function renderCalendar(container, model) {
    const title = container.querySelector('.cal-month-title');
    const yearly = state.view === 'year';
    ensureBs();
    if (state.calMode === 'bs') {
      const startAd = new Date(bsToAdStr(state.bsYear, state.bsMonth, 1) + 'T12:00:00');
      const endAd = new Date(bsToAdStr(state.bsYear, state.bsMonth, bsDaysInMonth(state.bsYear, state.bsMonth)) + 'T12:00:00');
      const mon = d => d.toLocaleString('en-AU', { month: 'short' });
      const span = mon(startAd) === mon(endAd) ? `${mon(startAd)}, ${startAd.getFullYear()}`
        : startAd.getFullYear() === endAd.getFullYear() ? `${mon(startAd)}/${mon(endAd)}, ${startAd.getFullYear()}`
        : `${mon(startAd)}/${mon(endAd)}, ${startAd.getFullYear()}/${String(endAd.getFullYear()).slice(2)}`;
      title.querySelector('span').textContent = yearly ? String(state.bsYear) : `${BS_MONTHS[state.bsMonth]} ${state.bsYear}`;
      title.querySelector('small').textContent = yearly ? 'BS Year' : span;
    } else {
      title.querySelector('span').textContent = yearly ? String(state.year) : model.first.toLocaleString('en-AU', { month: 'long' });
      title.querySelector('small').textContent = yearly ? 'Year' : state.year;
    }
    container.querySelectorAll('[data-cal-mode]').forEach(b => {
      const on = b.dataset.calMode === state.calMode;
      b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
    });
    container.querySelectorAll('[data-cal-view]').forEach(b => {
      const on = b.dataset.calView === state.view;
      b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
    });
    const jump = container.querySelector('#cal-jump-date');
    if (jump && document.activeElement !== jump) jump.value = state.selectedDate;
    container.querySelector('#cal-prev')?.setAttribute('aria-label', yearly ? 'Previous year' : 'Previous month');
    container.querySelector('#cal-next')?.setAttribute('aria-label', yearly ? 'Next year' : 'Next month');

    const toggle = container.querySelector('#weather-toggle');
    toggle.classList.toggle('is-on', state.weatherEnabled);
    toggle.setAttribute('aria-pressed', String(state.weatherEnabled));
    toggle.setAttribute('aria-label', state.weatherEnabled ? 'Calendar weather on. Tap to turn off' : 'Calendar weather off. Tap to turn on');
    toggle.title = state.weatherEnabled ? 'Calendar weather on' : 'Calendar weather off';
    toggle.textContent = state.weatherStatus === 'loading' && state.weatherEnabled ? '◌' : state.weatherEnabled ? '☀️' : '🌙';

    const legendItems = companyList(model.companyLegend).slice(0, 8)
      .map(item => `<span class="legend-item"><span class="dot" style="background:${escapeHtml(item.hex)}"></span>${escapeHtml(item.name)}</span>`)
      .join('');
    const slot = slotOf(container, 'calendar');
    setSlot(slot, yearly ? renderYearGrid(model) : renderCalendarMonth(model.cells, legendItems));
    slot.querySelectorAll('.cal-day').forEach(day => day.classList.toggle('is-selected', day.dataset.date === state.selectedDate));
  }

  function renderDayPanel(container, model) {
    const { myName, filteredByDate } = model;
    const selectedHoliday = window.Region.holidayName(state.selectedDate);

    const selectedShifts = (filteredByDate[state.selectedDate] || []).sort(bySortTime);

    const activeShift = selectedShifts.find((s) => s.id === state.selectedShiftId) || null;

    const changed = setSlot(slotOf(container, 'day'), `
        <div class="day-head patro-day-head">
          <div>${state.calMode === 'bs' && adToBs(state.selectedDate) ? `<small class="patro-rel">${escapeHtml(relativeShort(state.selectedDate, model.todayStr))}</small><h3 class="patro-bs-date">${escapeHtml(bsLabel(state.selectedDate))}</h3><p class="patro-ad-sub">${escapeHtml(new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long' }))}, ${adToBs(state.selectedDate).year} · ${escapeHtml(new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { month: 'short', day: 'numeric', year: 'numeric' }))}</p>` : `<h3>${escapeHtml(new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }))} <span class="rel-day-pill">${escapeHtml(relativeDayLabel(state.selectedDate, model.todayStr))}</span></h3>`}
            <p>${state.filterPerson === 'All' ? 'All Shifts &amp; Events' : `${escapeHtml(state.filterPerson)}'s Shifts`}</p></div>
          <button type="button" id="selected-day-today" class="today-jump">Today</button>
        </div>
        ${selectedHoliday ? `<div class="holiday-banner">Public holiday: ${escapeHtml(selectedHoliday)}</div>` : ''}
        ${Object.keys(state.legacyMarks).length ? `<div class="legacy-marks-note"><div><strong>${Object.keys(state.legacyMarks).length} date mark${Object.keys(state.legacyMarks).length===1?'':'s'} saved on this device only</strong><span>Move ${Object.keys(state.legacyMarks).length===1?'it':'them'} to your shared calendar so every device can see ${Object.keys(state.legacyMarks).length===1?'it':'them'}.</span></div><button type="button" id="legacy-marks-import" class="btn-ghost">Move to shared</button></div>` : ''}

        <div id="shift-list" style="display:flex;flex-direction:column;gap:8px;">
          ${
            selectedShifts.length
              ? selectedShifts
                  .map((s) => {
                    const color = window.DB.entryColor(s);
                    const timeText = formatTimeRange(s);
                    const canDelete =
                      s.person === myName || (s.owner_id && s.owner_id === window.DB.currentUser?.id);
                    const isSelected = activeShift?.id === s.id;
                    const isEditing = state.editingShiftId === s.id;
                    const sParts = parseTime12Parts(s.start_time, '7', '00', 'AM');
                    const eParts = parseTime12Parts(s.end_time, '3', '00', 'PM');

                    return `
                      <div class="shift-row is-clickable ${isSelected ? 'is-selected' : ''}" data-id="${escapeHtml(s.id)}" data-member="${escapeHtml(s.person || '')}" style="--member:${window.DB.memberColor(s.person)};border-left:4px solid ${color};">
                        <div class="shift-meta">
                          <div class="shift-title-line">
                            <strong>${escapeHtml(s.person || 'Household member')}</strong>
                            <span class="tag-pill" style="background:${color};">${escapeHtml(s.company || s.entry_type || 'Shift')}</span>
                            ${isWorkShift(s) ? '' : `<span class="type-chip">${escapeHtml(typeMeta(s.entry_type).icon)} ${escapeHtml(s.entry_type)}</span>`}
                            ${timeText ? `<span style="font-size:0.84rem;font-weight:700;color:var(--text);">${escapeHtml(timeText)}</span>` : (isWorkShift(s) ? '' : '<span class="type-chip type-chip-muted">All day</span>')}
                          </div>
                          ${s.label ? `<span style="font-size:0.86rem;color:var(--text-2);">${escapeHtml(s.label)}</span>` : ''}
                        </div>
                        ${
                          canDelete
                            ? `<div class="shift-actions">
                                 <button type="button" class="btn-ghost edit-shift" data-id="${escapeHtml(s.id)}" title="Edit name, type, date, time and notes">Edit</button>
                                 <button type="button" class="btn-ghost del-shift" data-id="${escapeHtml(s.id)}">Delete</button>
                               </div>`
                            : '<span style="font-size:0.75rem;color:var(--text-2);">View only</span>'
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
              : ''
          }
        </div>

        ${
          activeShift
            ? `
              <div class="shift-detail-box" style="border-left:4px solid ${window.DB.entryColor(activeShift)};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong>${escapeHtml(activeShift.person || 'Household member')} · ${escapeHtml(typeMeta(activeShift.entry_type).icon)} ${escapeHtml(activeShift.entry_type || 'Shift')}</strong>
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
        }`);
    if (changed) container.querySelectorAll('.edit-shift-form').forEach(syncEditForm);
  }

  // The add form is built once and then only patched, so picking a time never clears other fields.
  function buildAddSheet(slot) {
    slot.innerHTML = `
        <div id="add-sheet"><span class="person-lock"></span>
        <form id="shift-form" class="shift-form-grid">
          <div class="field full type-field">
            <div class="type-chips" role="radiogroup" aria-label="Type">${ENTRY_TYPES.map((t, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-type-chip="${t.value}"><i>${t.icon}</i>${t.value}</button>`).join('')}</div>
            <select id="shift-type" hidden>${ENTRY_TYPES.map(t => `<option value="${t.value}">${t.value}</option>`).join('')}</select>
          </div>
          <div class="field full company-field">
            <label for="shift-company" id="shift-company-label">Company / Label</label>
            <div class="r-slot" data-add="chips"></div>
            <input id="shift-company" list="company-suggestions" type="text" placeholder="e.g. Rose Lodge, Opal" required />
            <datalist id="company-suggestions"></datalist>
          </div>
          <label class="allday-toggle hidden" id="shift-allday-wrap"><input type="checkbox" id="shift-allday" /><span>All day <small>(no start / end time)</small></span></label>
          <div class="r-slot" data-add="usual"></div>
          <div class="field time-field" data-time-field>
            <label>Start</label>
            ${renderTimeStepper('start', '7', '00', 'AM')}
          </div>
          <div class="field time-field" data-time-field>
            <label>End</label>
            ${renderTimeStepper('end', '3', '00', 'PM')}
          </div>
          <p class="full duration-line" data-time-field id="shift-duration" aria-live="polite"></p>
          <details class="full more-options">
            <summary>Notes, colour and repeat</summary>
            <div class="field">
              <label for="shift-label">Notes (optional)</label>
              <input id="shift-label" type="text" placeholder="e.g. Morning shift" />
            </div>
            <div class="field">
              <label for="shift-repeat">Repeat</label>
              <select id="shift-repeat"><option value="1">Does not repeat</option><option value="2">Weekly for 2 weeks</option><option value="4">Weekly for 4 weeks</option><option value="8">Weekly for 8 weeks</option></select>
            </div>
            <div class="field" id="shift-color-field">
              <label>Colour <span class="edit-hint">(remembered for each company)</span></label>
              <div class="color-picker-row">
                ${PRESET_COLORS.map(c => `<button type="button" class="color-swatch ${state.selectedColor === c.hex ? 'active' : ''}" data-color="${c.hex}" style="background:${c.hex}"></button>`).join('')}
                <input id="shift-color-custom" type="color" value="${state.selectedColor}" style="width:42px;height:30px;padding:2px;border-radius:8px;" title="Custom color" />
              </div>
              <div id="company-color-note" class="company-auto-note">Type a company name to automatically reuse its saved color.</div>
            </div>
          </details>
          <div class="full">
            <button type="submit" class="btn-primary" id="shift-save-btn">Save</button>
          </div>
        </form></div>`;
    addSheet = window.UI.sheet(slot.querySelector('#add-sheet'), { id: 'shift', button: '+ Add shift or event', title: 'Add', onClose: resetAddForm });
    const bar = slot.querySelector('.sheet-bar');
    bar.insertBefore(slot.querySelector('.person-lock'), bar.querySelector('.sheet-close'));
    updateDuration();
  }

  // Forget what was typed. The next paint builds a clean form.
  function resetAddForm() {
    const slot = document.querySelector('#view-roster [data-slot="add"]');
    if (!slot) return;
    slot.__owner = null;
    renderAddSheet(document.getElementById('view-roster'), buildModel());
  }

  function renderAddSheet(container, model) {
    const { myName, companyLegend } = model;
    const slot = slotOf(container, 'add');
    if (slot.__owner !== myName) {
      slot.__owner = myName;
      for (const child of slot.children) child.__html = undefined;
      buildAddSheet(slot);
    }
    const card = slot.querySelector('#add-sheet');
    if (window.UI.isOpen('shift') !== card.classList.contains('is-open')) addSheet?.open();

    const badge = card.querySelector('.person-lock');
    badge.style.setProperty('--member', window.DB.memberColor(myName));
    badge.textContent = `as ${myName}`;
    card.querySelector('.sheet-bar strong').textContent = 'Add · ' + new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
    const save = card.querySelector('#shift-save-btn');
    if (!state.saving) { save.disabled = false; save.textContent = `Save to ${formatDateAU(state.selectedDate)}`; }

    const uniqueCompanies = companyList(companyLegend);
    const chips = setSlot(card.querySelector('[data-add="chips"]'), uniqueCompanies.length
      ? `<div class="company-chips">${uniqueCompanies.map(item => `<button type="button" class="company-chip" data-company="${escapeHtml(item.name)}" data-color="${escapeHtml(item.hex)}"><span class="dot" style="background:${escapeHtml(item.hex)}"></span>${escapeHtml(item.name)}</button>`).join('')}</div>`
      : '');
    setSlot(card.querySelector('#company-suggestions'), uniqueCompanies.map(item => `<option value="${escapeHtml(item.name)}"></option>`).join(''));

    // Quick picks built from your own earlier shifts, most used first.
    const myShifts = myWorkShifts(myName);
    const timeCounts = new Map();
    for (const x of myShifts) {
      const t = { start: to12Hour(x.start_time), end: to12Hour(x.end_time) };
      const key = t.start + t.end;
      timeCounts.set(key, { ...t, count: (timeCounts.get(key)?.count || 0) + 1 });
    }
    const usualTimes = [...timeCounts.values()].sort((a, b) => b.count - a.count).slice(0, 3);

    const usual = setSlot(card.querySelector('[data-add="usual"]'), usualTimes.length ? `<div class="field full" data-time-field><label>Your usual times</label><div class="usual-times">${usualTimes.map(t => `<button type="button" data-usual="${escapeHtml(t.start + '|' + t.end)}">${escapeHtml(compactUsualTime(t.start))} – ${escapeHtml(compactUsualTime(t.end))}</button>`).join('')}</div></div>` : '');

    card.querySelectorAll('.color-swatch').forEach(swatch => {
      const color = PRESET_COLORS.find(c => c.hex === swatch.dataset.color);
      const owner = window.DB.colorOwner(color.hex, myName);
      const label = owner ? `${color.name}: reserved for ${owner}` : color.name;
      swatch.disabled = Boolean(owner);
      swatch.title = label;
      swatch.setAttribute('aria-label', label);
    });
    if (chips || usual) applyAddFormType(false);
  }

  function renderInsights(container, model) {
    const { myName, personNames } = model;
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
                        return `<div class="roster-insights-person" data-member="${escapeHtml(person)}" style="--member:${window.DB.memberColor(person)}"><div class="roster-insights-person-top"><strong>${escapeHtml(person)}</strong><span>${hours.toFixed(1)}h <small>· ${shifts} shifts</small></span></div><div class="roster-insights-track"><span style="width:${width.toFixed(1)}%"></span></div></div>`;
          }).join('')}
        </div>
        <p class="roster-insights-note">Based on scheduled start and finish times. Unpaid breaks are not deducted.</p>
      </section>`;
    setSlot(slotOf(container, 'insights'), monthlyHoursHtml);
  }

  // Redraw from already-loaded data.
  function paint() {
    const container = document.getElementById('view-roster');
    if (!container) return;
    closeDatePopover();
    const myName = window.DB.currentPersonName;
    if (!myName) { container.innerHTML = '<p class="label-hint">Loading your roster…</p>'; return; }
    bindEvents(container);
    ensureShell(container);
    if (!state.colorInitialized) {
      state.selectedColor = window.DB.memberColor(myName);
      state.colorInitialized = true;
    }
    showConnection();
    const model = buildModel();
    renderSummary(container, model);
    renderWeather(container, model);
    renderCalendar(container, model);
    renderDayPanel(container, model);
    renderAddSheet(container, model);
    renderInsights(container, model);
    window.UI.syncLock();
  }

  async function render() {
    if (!document.getElementById('view-roster')) return;
    closeDatePopover();
    if (window.DB.currentPersonName) await hydrateState();
    paint();
  }

  // ---------- Form helpers ----------
  const rootEl = () => document.getElementById('view-roster');

  function updateDuration() {
    const container = rootEl();
    const line = container.querySelector('#shift-duration'); if (!line) return;
    let mins = parseToMinutes(readTime12('end', container)) - parseToMinutes(readTime12('start', container));
    const overnight = mins < 0;
    if (mins < 0) mins += 1440;
    line.textContent = mins ? `${Math.floor(mins / 60)}h${mins % 60 ? ' ' + (mins % 60) + 'm' : ''}${overnight ? ' · ends next day' : ''}` : 'Start and end are the same';
  }

  function setTimes(start, end) {
    const container = rootEl();
    for (const [prefix, value] of [['start', start], ['end', end]]) {
      const p = parseTime12Parts(value, '7', '00', 'AM');
      const set = (part, v) => { const el = container.querySelector(`#${prefix}-${part}`); if (el) el.value = v; };
      set('hr', p.hr); set('min', p.min); set('ap', p.ap);
      const text = container.querySelector(`[data-time-open="${prefix}"] .time-open-value`); if (text) text.textContent = `${p.hr}:${p.min} ${p.ap}`;
    }
    updateDuration();
  }
  state.afterTime = updateDuration;

  // Type picker: adapts the label text, all-day default, company chips and colour field.
  function applyAddFormType(resetAllDay) {
      const container = rootEl();
      const typeSelect = container.querySelector('#shift-type');
      const allDayBox = container.querySelector('#shift-allday');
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
  }

  // Edit-form equivalents (all-day toggle + type)
  function syncEditForm(form) {
    const isShift = form.querySelector('.edit-type')?.value === 'Shift';
    const box = form.querySelector('.edit-allday');
    form.querySelector('.allday-toggle')?.classList.toggle('hidden', isShift);
    if (isShift && box) box.checked = false;
    form.querySelectorAll('[data-time-field]').forEach(el => el.classList.toggle('hidden', !isShift && Boolean(box?.checked)));
  }

  function markSwatch(color) {
    rootEl().querySelectorAll('.color-swatch').forEach(b => b.classList.toggle('active', b.dataset.color.toLowerCase() === String(color || '').toLowerCase()));
  }

  function showMonth(date) {
    state.year = date.getFullYear();
    state.month = date.getMonth();
    state.selectedShiftId = null;
    state.editingShiftId = null;
    paint();
  }

  function syncFromSelected() {
    state.year = Number(state.selectedDate.slice(0, 4)); state.month = Number(state.selectedDate.slice(5, 7)) - 1;
    const b = adToBs(state.selectedDate);
    if (b) { state.bsYear = b.year; state.bsMonth = b.month; state.__bsInit = true; }
  }
  function stepView(dir) {
    state.selectedShiftId = null; state.editingShiftId = null;
    if (state.view === 'year') {
      if (state.calMode === 'bs') state.bsYear += dir; else state.year += dir;
    } else if (state.calMode === 'bs') {
      state.bsMonth += dir;
      if (state.bsMonth < 0) { state.bsMonth = 11; state.bsYear--; }
      if (state.bsMonth > 11) { state.bsMonth = 0; state.bsYear++; }
    } else {
      const d = new Date(state.year, state.month + dir, 1);
      state.year = d.getFullYear(); state.month = d.getMonth();
    }
    paint();
  }
  function selectToday() {
    const n = new Date();
    state.selectedDate = fmtDate(n.getFullYear(), n.getMonth(), n.getDate());
    state.view = 'month';
    syncFromSelected();
    paint();
  }

  function tapDay(button, event) {
    const date = button.dataset.date, now = Date.now();
    const isDoubleTap = lastCalendarTap.date === date && now - lastCalendarTap.at < 400;
    state.selectedDate = date; state.selectedShiftId = null; state.editingShiftId = null;
    if (isDoubleTap || event.detail === 0) {
      lastCalendarTap = { date: '', at: 0 };
      openDatePopover(button, date); return;
    }
    lastCalendarTap = { date, at: now };
    paint();
  }

  function pickCompany(chip) {
    const container = rootEl();
    const input = container.querySelector('#shift-company');
    const name = chip.dataset.company || '';
    const color = chip.dataset.color || '#2563eb';
    if (input) {
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    state.selectedColor = color;
    container.querySelectorAll('.company-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    markSwatch(color);
    const custom = container.querySelector('#shift-color-custom');
    if (custom) custom.value = color;
    // Fill in the times last used with this company.
    const last = [...myWorkShifts(window.DB.currentPersonName)].reverse().find(x => String(x.company || '').trim().toLowerCase() === name.trim().toLowerCase());
    if (last) setTimes(last.start_time, last.end_time);
  }

  function companyTyped(companyInput) {
    const container = rootEl();
    const colorNote = container.querySelector('#company-color-note');
    const saved =
      typeof window.DB.getSavedColorForCompany === 'function'
        ? window.DB.getSavedColorForCompany(companyInput.value, state.shifts)
        : null;
    if (saved) {
      state.selectedColor = saved;
      markSwatch(saved);
      const custom = container.querySelector('#shift-color-custom');
      if (custom) custom.value = saved;
      if (colorNote) colorNote.textContent = `Using saved color for "${companyInput.value.trim()}".`;
    } else if (colorNote) {
      colorNote.textContent = 'Pick a color once—it will be saved for this company.';
    }
  }

  async function importLegacyMarks(btn) {
    btn.disabled = true; btn.textContent = 'Moving…';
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
  }

  async function submitNewShift(e) {
    const container = rootEl();
    e.preventDefault();
    if (state.saving) return;
    const entry_type = container.querySelector('#shift-type').value;
    const company = container.querySelector('#shift-company').value.trim();
    const allDay = entry_type !== 'Shift' && Boolean(container.querySelector('#shift-allday')?.checked);
    const start_time = allDay ? '' : readTime12('start', container);
    const end_time = allDay ? '' : readTime12('end', container);
    const label = container.querySelector('#shift-label').value.trim();
    if (!company) return;
    const weeks = Number(container.querySelector('#shift-repeat')?.value) || 1;
    const dates = Array.from({ length: weeks }, (_, i) => { const d = new Date(state.selectedDate + 'T12:00:00'); d.setDate(d.getDate() + i * 7); return fmtDate(d.getFullYear(), d.getMonth(), d.getDate()); });
    if (entry_type === 'Shift') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(state.selectedDate) || parseToMinutes(start_time) >= 1440 || parseToMinutes(end_time) >= 1440 || parseToMinutes(start_time) === parseToMinutes(end_time)) { showRosterError(new Error('Enter a valid shift date and different start/end times.')); return; }
      // Check every week before saving any of them.
      for (const date of dates) {
        const conflict = findShiftConflict(date, start_time, end_time, window.DB.currentPersonName);
        if (conflict) {
          showRosterError(new Error(`Shift conflict: this time overlaps your existing ${conflict.company || 'work'} shift on ${formatDateAU(conflict.shift_date)} (${formatTimeRange(conflict)}).`));
          return;
        }
      }
    }
    state.saving = true;
    const saveBtn = container.querySelector('#shift-save-btn'); if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }

    const colorToUse =
      (typeof window.DB.getSavedColorForCompany === 'function'
        ? window.DB.getSavedColorForCompany(company, state.shifts)
        : null) || state.selectedColor;
    let saved = 0;
    try {
      clearRosterError();
      for (const shift_date of dates) {
        await window.DB.addShift({ shift_date, entry_type, company, start_time, end_time, label, color: colorToUse });
        saved += 1;
      }
      state.saving = false;
      window.UI.setOpen('shift', false);
      rootEl().querySelector('[data-slot="add"]').__owner = null;
      await render();
      if (window.HistoryView) window.HistoryView.render();
    } catch (error) {
      state.saving = false;
      console.error('Could not add shift:', error);
      if (saved) { await render(); showRosterError(new Error(`Saved ${saved} of ${dates.length}. ${error?.message || 'The rest could not be saved.'}`)); return; }
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = `Save to ${formatDateAU(state.selectedDate)}`; }
      showRosterError(error);
    }
  }

  async function submitEdit(e, form) {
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
      if (!/^\d{4}-\d{2}-\d{2}$/.test(shift_date) || parseToMinutes(start_time) >= 1440 || parseToMinutes(end_time) >= 1440 || parseToMinutes(start_time) === parseToMinutes(end_time)) { showRosterError(new Error('Enter a valid shift date and different start/end times.')); return; }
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
  }

  async function shiftListClick(e) {
    const delBtn = e.target.closest('.del-shift');
    if (delBtn) {
      const target = state.shifts.find((s) => s.id === delBtn.dataset.id);
      if (!target) return;
      if (!await window.UI.confirm(`Delete “${target.company || target.label || target.entry_type}” on ${formatDateAU(target.shift_date)}?`)) return;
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
        window.UI.notify(error?.message || 'Could not delete this shift.');
      }
      return;
    }

    const editBtn = e.target.closest('.edit-shift');
    if (editBtn) {
      const id = editBtn.dataset.id;
      state.editingShiftId = state.editingShiftId === id ? null : id;
      paint();
      return;
    }

    if (e.target.closest('.cancel-edit-shift')) {
      state.editingShiftId = null;
      paint();
      return;
    }

    const row = e.target.closest('.shift-row');
    if (!row) return;
    state.selectedShiftId = state.selectedShiftId === row.dataset.id ? null : row.dataset.id;
    paint();
  }

  // ---------- Events: bound once on #view-roster, so redraws never re-attach them ----------
  function showConnection() {
    const banner = document.querySelector('#view-roster [data-offline]');
    if (banner) banner.hidden = navigator.onLine !== false;
  }

  // Exports every date for the people shown by the current filter.
  async function exportCalendar() {
    const rows = (await window.DB.listShifts()).filter(s => window.PayUtils.matchesPerson(s, state.filterPerson));
    if (!rows.length) return window.UI.notify('There are no entries to export.');
    window.PayUtils.exportICS(rows);
  }

  async function importCalendar(input) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('Choose a calendar file smaller than 1 MB.');
      const { entries, repeating } = window.ICS.parse(await file.text(), { timeZone: window.Region.timeZone() });
      if (!entries.length) throw new Error('No calendar entries were found in that file.');
      if (!await window.UI.confirm(`Add ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} to your own roster?`, 'Import')) return;
      const { added, duplicates, skipped } = await window.DB.importShifts(entries);
      const notes = [`${added} added.`];
      if (duplicates) notes.push(`${duplicates} already there.`);
      if (skipped.length) notes.push(`${skipped.length} not added, first: ${skipped[0].date} ${skipped[0].title} - ${skipped[0].reason}`);
      if (repeating) notes.push('Repeating events were added once only.');
      await render();
      window.UI.notify(notes.join(' '));
    } catch (error) { window.UI.notify(error?.message || 'Could not import that file.'); }
  }


  // Frosted wheel date-picker sheet (BS | AD, Year / Month / Day), like the reference.
  function openDatePickerSheet() {
    document.querySelector('.patro-picker-backdrop')?.remove();
    let mode = state.calMode;
    const selBs = adToBs(state.selectedDate) || { year: 2083, month: 8, day: 11 };
    let cur = mode === 'bs'
      ? { y: selBs.year, m: selBs.month, d: selBs.day }
      : { y: Number(state.selectedDate.slice(0, 4)), m: Number(state.selectedDate.slice(5, 7)) - 1, d: Number(state.selectedDate.slice(8, 10)) };
    const AD_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const years = () => mode === 'bs'
      ? Array.from({ length: 40 }, (_, i) => 2060 + i)
      : Array.from({ length: 36 }, (_, i) => 2010 + i);
    const monthNames = () => mode === 'bs' ? BS_MONTHS : AD_MONTHS;
    const daysIn = () => mode === 'bs' ? bsDaysInMonth(cur.y, cur.m) : new Date(cur.y, cur.m + 1, 0).getDate();
    const back = document.createElement('div');
    back.className = 'patro-picker-backdrop';
    back.innerHTML = `<div class="patro-picker" role="dialog" aria-modal="true" aria-label="Choose date">
      <div class="patro-picker-top">
        <div class="cal-segmented bsad-toggle" role="tablist" aria-label="Calendar system">
          <button type="button" role="tab" data-pick-mode="bs">BS</button>
          <button type="button" role="tab" data-pick-mode="ad">AD</button>
        </div>
        <button type="button" class="patro-picker-today">Today</button>
      </div>
      <div class="patro-wheels">
        <div class="patro-wheel-col"><span>Year</span><div class="patro-wheel" data-wheel="y" tabindex="0" aria-label="Year"></div></div>
        <div class="patro-wheel-col"><span>Month</span><div class="patro-wheel" data-wheel="m" tabindex="0" aria-label="Month"></div></div>
        <div class="patro-wheel-col"><span>Day</span><div class="patro-wheel" data-wheel="d" tabindex="0" aria-label="Day"></div></div>
      </div>
      <label class="patro-picker-native"><span>Or pick a date</span><input type="date" class="patro-native-date" value="${state.selectedDate}"></label>
      <div class="patro-picker-foot">
        <button type="button" class="patro-picker-cancel">Cancel</button>
        <button type="button" class="patro-picker-select">Select</button>
      </div></div>`;
    document.body.appendChild(back);
    const ITEM = 44;
    const wheelEl = k => back.querySelector(`[data-wheel="${k}"]`);
    function fill(k, items, selectedIdx) {
      const el = wheelEl(k);
      el.innerHTML = '<div class="patro-wheel-pad"></div>' +
        items.map((label, i) => `<button type="button" class="patro-wheel-item${i === selectedIdx ? ' is-sel' : ''}" data-idx="${i}">${escapeHtml(String(label))}</button>`).join('') +
        '<div class="patro-wheel-pad"></div>';
      el.scrollTop = selectedIdx * ITEM;
    }
    function fillAll() {
      cur.d = Math.min(cur.d, daysIn());
      back.querySelectorAll('[data-pick-mode]').forEach(b => {
        const on = b.dataset.pickMode === mode;
        b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
      });
      fill('y', years(), Math.max(0, years().indexOf(cur.y)));
      fill('m', monthNames(), cur.m);
      fill('d', Array.from({ length: daysIn() }, (_, i) => i + 1), cur.d - 1);
    }
    let scrollTimer = null;
    back.querySelectorAll('.patro-wheel').forEach(el => {
      el.addEventListener('scroll', () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          const idx = Math.max(0, Math.round(el.scrollTop / ITEM));
          const k = el.dataset.wheel;
          if (k === 'y') cur.y = years()[Math.min(idx, years().length - 1)];
          else if (k === 'm') cur.m = Math.min(idx, 11);
          else cur.d = Math.min(idx + 1, daysIn());
          fillAll();
        }, 90);
      }, { passive: true });
      el.addEventListener('click', e => {
        const item = e.target.closest('.patro-wheel-item');
        if (item) el.scrollTo({ top: Number(item.dataset.idx) * ITEM, behavior: 'smooth' });
      });
    });
    const close = () => { document.removeEventListener('keydown', key, true); back.remove(); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true);
    back.addEventListener('click', e => {
      const modeBtn = e.target.closest('[data-pick-mode]');
      if (modeBtn && modeBtn.dataset.pickMode !== mode) {
        // Convert current selection to the other system.
        const adStr = mode === 'bs' ? bsToAdStr(cur.y, cur.m, cur.d) : fmtDate(cur.y, cur.m, cur.d);
        mode = modeBtn.dataset.pickMode;
        if (mode === 'bs') { const b = adToBs(adStr); if (b) cur = { y: b.year, m: b.month, d: b.day }; }
        else cur = { y: Number(adStr.slice(0, 4)), m: Number(adStr.slice(5, 7)) - 1, d: Number(adStr.slice(8, 10)) };
        fillAll();
      } else if (e.target.closest('.patro-picker-today')) {
        const n = new Date();
        const adStr = fmtDate(n.getFullYear(), n.getMonth(), n.getDate());
        if (mode === 'bs') { const b = adToBs(adStr); if (b) cur = { y: b.year, m: b.month, d: b.day }; }
        else cur = { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
        fillAll();
      } else if (e.target.closest('.patro-picker-cancel') || e.target === back) close();
      else if (e.target.closest('.patro-picker-select')) {
        const native = back.querySelector('.patro-native-date');
        const adStr = mode === 'bs' ? bsToAdStr(cur.y, cur.m, cur.d) : fmtDate(cur.y, cur.m, cur.d);
        state.calMode = mode;
        try { localStorage.setItem('roster_cal_mode', mode); } catch (_) {}
        close();
        goTo(adStr); state.view = 'month'; paint();
        if (native) native.value = adStr;
      }
    });
    back.querySelector('.patro-native-date').addEventListener('change', e => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { close(); goTo(e.target.value); state.view = 'month'; paint(); }
    });
    fillAll();
  }

  function bindEvents(container) {
    if (container.__rosterBound) return;
    container.__rosterBound = true;
    const on = (type, handler, options) => container.addEventListener(type, handler, options);
    const hit = (e, selector) => e.target.closest?.(selector);

    on('click', e => {
      const button = hit(e, '[data-ics-export], [data-ics-import]');
      if (!button) return;
      button.closest('details').open = false;
      if (button.hasAttribute('data-ics-export')) exportCalendar().catch(error => window.UI.notify(error?.message || 'Could not export.'));
      else container.querySelector('[data-ics-file]').click();
    });
    on('change', e => {
      if (e.target.matches('[data-ics-file]')) importCalendar(e.target);
      else if (e.target.matches('#cal-jump-date') && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
        goTo(e.target.value); state.view = 'month'; paint();
      }
    });

    // Tap selects a date. Press and hold shows what is on it.
    let holdTimer = null, held = false, origin = null, pressed = null;
    const endHold = () => { clearTimeout(holdTimer); holdTimer = null; pressed?.classList.remove('is-pressing'); };
    on('pointerdown', e => {
      const day = hit(e, '.cal-day');
      if (!day || (e.pointerType === 'mouse' && e.button !== 0)) return;
      endHold(); held = false; pressed = day; origin = { x: e.clientX, y: e.clientY };
      day.classList.add('is-pressing');
      holdTimer = setTimeout(() => {
        held = true; endHold();
        state.selectedDate = day.dataset.date; state.selectedShiftId = null; state.editingShiftId = null;
        openDatePopover(day, day.dataset.date);
      }, LONG_PRESS_MS);
    });
    on('pointermove', e => { if (holdTimer && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 10) endHold(); });
    on('pointerup', endHold);
    on('pointercancel', () => { endHold(); held = false; });
    on('pointerout', e => { if (holdTimer && pressed && !pressed.contains(e.relatedTarget)) { endHold(); held = false; } });
    on('contextmenu', e => { if (hit(e, '.cal-day')) e.preventDefault(); });
    on('selectstart', e => { if (e.target.parentElement?.closest('.cal-day') || hit(e, '.cal-day')) e.preventDefault(); });

    // Swipe left or right on the calendar to change month.
    let swipe = null;
    on('touchstart', e => { const t = e.touches?.[0]; swipe = t && hit(e, '.roster-calendar-main') ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
    on('touchend', e => {
      const t = e.changedTouches?.[0]; if (!t || !swipe) return;
      const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y; swipe = null;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.25) stepView(dx < 0 ? 1 : -1);
    }, { passive: true });

    on('click', async e => {
      let el;
      if ((el = hit(e, '.cal-day'))) {
        if (held) { e.preventDefault(); held = false; return; }
        tapDay(el, e);
      } else if ((el = hit(e, '[data-stat-filter]'))) {
        const picked = el.dataset.statFilter;
        state.filterPerson = state.filterPerson === picked && picked !== 'All' ? 'All' : picked;
        state.selectedShiftId = null; state.editingShiftId = null;
        paint();
      } else if ((el = hit(e, '[data-cal-mode]'))) {
        state.calMode = el.dataset.calMode;
        try { localStorage.setItem('roster_cal_mode', state.calMode); } catch (_) {}
        syncFromSelected(); paint();
      } else if (hit(e, '[data-open-date-picker]')) openDatePickerSheet();
      else if ((el = hit(e, '[data-cal-view]'))) { state.view = el.dataset.calView; paint(); }
      else if ((el = hit(e, '[data-year-month]'))) {
        if (state.calMode === 'bs') state.bsMonth = Number(el.dataset.yearMonth); else state.month = Number(el.dataset.yearMonth);
        state.view = 'month'; state.selectedShiftId = null; state.editingShiftId = null; paint();
      }
      else if ((el = hit(e, '[data-year-date]'))) { goTo(el.dataset.yearDate); state.view = 'month'; paint(); }
      else if (hit(e, '#cal-prev')) stepView(-1);
      else if (hit(e, '#cal-next')) stepView(1);
      else if (hit(e, '#cal-today, #selected-day-today')) selectToday();
      else if (hit(e, '#weather-toggle')) {
        state.weatherEnabled = !state.weatherEnabled;
        if (state.weatherEnabled && state.weatherStatus !== 'ready') { state.weatherStatus = 'loading'; paint(); await loadWeather({ manual: true }); }
        paint();
      } else if ((el = hit(e, '[data-wx-date]'))) {
        const d = el.dataset.wxDate;
        state.selectedDate = d;
        showMonth(new Date(d + 'T12:00:00'));
      } else if (hit(e, '[data-wx-retry]')) { await loadWeather({ manual: true }); paint(); }
      else if ((el = hit(e, '#legacy-marks-import'))) importLegacyMarks(el);
      else if ((el = hit(e, '[data-time-open]'))) openTimePicker(el.dataset.timeOpen, container);
      else if ((el = hit(e, '[data-time-open-edit]'))) openTimePickerForEdit(el.dataset.timeOpenEdit, el.closest('.edit-shift-form'));
      else if ((el = hit(e, '[data-usual]'))) setTimes(...el.dataset.usual.split('|'));
      else if ((el = hit(e, '[data-type-chip]'))) {
        const select = container.querySelector('#shift-type');
        select.value = el.dataset.typeChip;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        container.querySelectorAll('[data-type-chip]').forEach(x => x.setAttribute('aria-checked', String(x === el)));
      } else if ((el = hit(e, '.company-chip'))) pickCompany(el);
      else if ((el = hit(e, '.color-swatch'))) {
        state.selectedColor = el.dataset.color;
        markSwatch(state.selectedColor);
        const custom = container.querySelector('#shift-color-custom');
        if (custom) custom.value = state.selectedColor;
      } else if (hit(e, '#close-shift-detail')) { state.selectedShiftId = null; paint(); }
      else if (hit(e, '#shift-list')) await shiftListClick(e);
    });

    on('change', e => {
      if (e.target.matches('#shift-type')) applyAddFormType(true);
      else if (e.target.matches('#shift-allday')) applyAddFormType(false);
      else if (e.target.matches('.edit-type, .edit-allday')) {
        const form = e.target.closest('.edit-shift-form');
        const box = form.querySelector('.edit-allday');
        if (e.target.matches('.edit-type') && box && e.target.value !== 'Shift') box.checked = typeMeta(e.target.value).allDay;
        syncEditForm(form);
      }
    });

    on('input', e => {
      if (e.target.matches('#shift-company')) companyTyped(e.target);
      else if (e.target.matches('#shift-color-custom')) {
        state.selectedColor = e.target.value;
        container.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
      }
    });

    on('submit', e => {
      if (e.target.matches('#shift-form')) submitNewShift(e);
      else if (e.target.matches('.edit-shift-form')) submitEdit(e, e.target);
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
    if (state.weatherEnabled && state.weatherStatus !== 'denied') state.weatherStatus = 'off';
    await render();
  }

  function goTo(date) {
    state.selectedDate = date;
    state.selectedShiftId = null; state.editingShiftId = null;
    syncFromSelected();
  }

  const openAdd = date => { const n = new Date(); goTo(date || fmtDate(n.getFullYear(), n.getMonth(), n.getDate())); window.UI.setOpen('shift'); };

  window.RosterView = { render, refresh, showConnection, openLabelEditor, goTo, openAdd, relativeDayLabel, relativeShort, dayDiff, bsToAdStr, adToBs, bsDaysInMonth, BS_MONTHS, resetToToday: () => { const n=new Date(); state.selectedDate=fmtDate(n.getFullYear(),n.getMonth(),n.getDate()); state.year=n.getFullYear(); state.month=n.getMonth(); state.selectedShiftId=null; state.editingShiftId=null; } };
})();
