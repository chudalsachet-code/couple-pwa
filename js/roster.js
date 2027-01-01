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

  // AD is the calendar. BS dates are an optional muted shadow, toggled only from the
  // header More menu ("Show BS dates", default off, persisted per device).
  // One-time migration: a legacy roster_cal_mode of BS (any case) turns the toggle on;
  // the new key is written and the legacy key removed so it can never re-migrate.
  function resolveShowBs(stored, legacyMode) {
    if (stored === '1') return true;
    if (stored === '0') return false;
    return String(legacyMode || '').toLowerCase() === 'bs';
  }
  function initialShowBs() {
    try {
      const stored = localStorage.getItem('roster_show_bs');
      const legacy = localStorage.getItem('roster_cal_mode');
      const on = resolveShowBs(stored, legacy);
      if (stored !== '1' && stored !== '0' && legacy !== null) {
        localStorage.setItem('roster_show_bs', on ? '1' : '0');
        localStorage.removeItem('roster_cal_mode');
      }
      return on;
    } catch (_) { return false; }
  }

  // Phase 2 calendar layers (persisted per device). BS reuses the existing
  // roster_show_bs key so the Roster layer and the More-menu toggle stay in
  // sync; company colours and holidays default on.
  function initialLayer(key) {
    try { return localStorage.getItem(key) !== '0'; } catch (_) { return true; }
  }

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedDate: (() => { const n=new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; })(),
    selectedShiftId: null,
    editingShiftId: null,
    editingTravelId: null,
    selectedColor: '#2563eb',
    filterPerson: 'All', // 'All' or a member name
    view: 'month', // 'month' | 'week' | 'year'
    showBs: initialShowBs(),
    showCompany: initialLayer('roster_layer_company'),
    showHolidays: true, // v257: holidays always show, no toggle
    payOpen: false,
    shifts: [],
    colorInitialized: false,
    weather: {},
    weatherPlace: null,
    weatherStatus: 'off',
    weatherEnabled: (() => { try { return localStorage.getItem('roster_calendar_weather') !== '0'; } catch (_) { return true; } })(),
    legacyMarks: (() => { try { return JSON.parse(localStorage.getItem('roster_calendar_marks') || '{}') || {}; } catch (_) { return {}; } })(),
    saving: false
  };

  // Every entry type is stored in the shared `shifts` table (entry_type column), so all of them sync between devices.
  const ENTRY_TYPES = [
    { value: 'Shift', icon: '💼', allDay: false, title: 'Company / Label', placeholder: 'e.g. Rose Lodge' },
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
  // Date-range shifts: same shift every day from From to To inclusive, capped.
  const MAX_SHIFT_RANGE_DAYS = 62;
  function validDateStr(v) {
    const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3];
  }
  function addDaysStr(dateStr, n) {
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    return fmtDate(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  }
  function shiftRangeDates(fromStr, toStr) {
    if (!validDateStr(fromStr)) return { dates: [], error: 'Choose a valid From date.' };
    if (!validDateStr(toStr)) return { dates: [], error: 'Choose a valid To date.' };
    const span = dayDiff(fromStr, toStr);
    if (span < 0) return { dates: [], error: 'To date must be on or after the From date.' };
    if (span + 1 > MAX_SHIFT_RANGE_DAYS) return { dates: [], error: `That is ${span + 1} days. Choose up to ${MAX_SHIFT_RANGE_DAYS} days at a time.` };
    return { dates: Array.from({ length: span + 1 }, (_, i) => addDaysStr(fromStr, i)), error: '' };
  }
  function rangeDateLabel(fromStr, toStr) {
    const f = new Date(fromStr + 'T12:00:00'), t = new Date(toStr + 'T12:00:00');
    const wd = d => d.toLocaleDateString('en-AU', { weekday: 'short' });
    const mo = d => d.toLocaleDateString('en-AU', { month: 'short' });
    if (fromStr === toStr) return `${wd(f)} ${f.getDate()} ${mo(f)}`;
    if (f.getFullYear() !== t.getFullYear()) return `${wd(f)} ${f.getDate()} ${mo(f)} ${f.getFullYear()} – ${wd(t)} ${t.getDate()} ${mo(t)} ${t.getFullYear()}`;
    if (f.getMonth() !== t.getMonth()) return `${wd(f)} ${f.getDate()} ${mo(f)} – ${wd(t)} ${t.getDate()} ${mo(t)}`;
    return `${wd(f)} ${f.getDate()} – ${wd(t)} ${t.getDate()} ${mo(t)}`;
  }
  // v254 travel ranges: household-shared, stored in the life blob
  // (travels) so they sync via life_state with no migration.
  function travelSegment(travel, dateStr) {
    if (!travel || dateStr < travel.start || dateStr > travel.end) return '';
    if (travel.start === travel.end) return 'single';
    if (dateStr === travel.start) return 'start';
    if (dateStr === travel.end) return 'end';
    return 'mid';
  }
  function travelLanes(travels) {
    const lanes = [];
    return [...(travels || [])].sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : String(a.id).localeCompare(String(b.id)))
      .map(t => { let lane = lanes.findIndex(end => end < t.start);
        if (lane < 0) { lane = lanes.length; lanes.push(t.end); } else lanes[lane] = t.end;
        return { ...t, lane: Math.min(lane, 2) }; });
  }
  const allTravels = () => { try { return (window.LifeView?.load?.().travels || []).filter(t => t && validDateStr(t.start) && validDateStr(t.end) && t.end >= t.start); } catch (_) { return []; } };
  const travelCanEdit = (t, myName) => Boolean(t && myName && (t.createdBy === myName || t.person === myName));
  // Exact duplicate: same person, company, date and start/end times.
  function isExactShiftDuplicate(existing, candidate) {
    return (existing.entry_type || 'Shift') === 'Shift'
      && String(existing.person || '') === String(candidate.person || '')
      && String(existing.shift_date) === String(candidate.shift_date)
      && String(existing.company || '').trim().toLowerCase() === String(candidate.company || '').trim().toLowerCase()
      && parseToMinutes(to12Hour(existing.start_time)) === parseToMinutes(to12Hour(candidate.start_time))
      && parseToMinutes(to12Hour(existing.end_time)) === parseToMinutes(to12Hour(candidate.end_time));
  }
  const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null;
  function relativeDayLabel(dateStr, todayStr) {
    const n = dayDiff(todayStr, dateStr);
    if (!Number.isFinite(n)) return '';
    if (rtf) { const t = rtf.format(n, 'day'); return n > 1 ? `Coming up ${t}` : t[0].toUpperCase() + t.slice(1); }
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    return n < 0 ? `${-n} days ago` : `Coming up in ${n} days`;
  }

  // Calendar dots follow the Company colours layer: on = one dot per
  // company/entry in its exact colour; off = one dot per person in their
  // member colour (and no company legend). The 4-arg form keeps the old
  // everyone=member / filtered=company behaviour for existing callers.
  function dotColorsFor(entries, filterPerson, memberColorFn, entryColorFn, showCompany) {
    const byCompany = showCompany === undefined ? filterPerson !== 'All' : Boolean(showCompany);
    const seen = new Set(); const colors = [];
    for (const e of entries || []) {
      const key = byCompany ? String(e.company || e.id || '').trim().toLowerCase() : String(e.person || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      colors.push(byCompany ? entryColorFn(e) : memberColorFn(e.person));
    }
    return colors;
  }
  const dotColors = entries => dotColorsFor(entries, state.filterPerson, n => window.DB.memberColor(n), e => window.DB.entryColor(e), state.showCompany);
  // Event/birthday symbols for a date; birthdays recur every year (month/day).
  let birthdayCache = { shifts: null, filter: null, set: new Set() };
  function symbolsFor(dateStr, entries) {
    const types = new Set((entries || []).filter(e => !isWorkShift(e)).map(e => e.entry_type || 'Event'));
    const md = String(dateStr).slice(5);
    // v228: was a full shifts scan per calendar cell (42 x N per paint)
    if (birthdayCache.shifts !== state.shifts || birthdayCache.filter !== state.filterPerson) {
      birthdayCache = { shifts: state.shifts, filter: state.filterPerson,
        set: new Set(state.shifts.filter(e => e.entry_type === 'Birthday' && window.PayUtils.matchesPerson(e, state.filterPerson))
          .map(e => String(e.shift_date).slice(5))) };
    }
    if (birthdayCache.set.has(md)) types.add('Birthday');
    return [...types].slice(0, 2).map(t => typeMeta(t).icon);
  }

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
  const bsFullLabel = dateStr => { const b = adToBs(dateStr); return b ? `${BS_MONTHS[b.month]} ${b.day}, ${b.year}` : ''; };
  function relativeShort(dateStr, todayStr) {
    const n = dayDiff(todayStr, dateStr);
    if (!Number.isFinite(n)) return '';
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (rtf) { const t = rtf.format(n, 'day'); return t[0].toUpperCase() + t.slice(1); }
    if (n === -1) return 'Yesterday';
    return n < 0 ? `${-n} days ago` : `In ${n} days`;
  }


  // Monday of the week containing a YYYY-MM-DD date.
  function weekStartFor(dateStr) {
    const d = new Date(String(dateStr) + 'T12:00:00');
    if (Number.isNaN(d.getTime())) return dateStr;
    return addDaysStr(dateStr, -((d.getDay() + 6) % 7));
  }
  // Upcoming days with no work shift for anyone named (free together).
  function freeTogetherDays(shifts, names, fromStr, count = 6, horizon = 60) {
    const wanted = (names || []).map(n => String(n || '').trim()).filter(Boolean);
    const busy = new Set((shifts || [])
      .filter(x => isWorkShift(x) && (!wanted.length || wanted.includes(String(x.person || '').trim())))
      .map(x => String(x.shift_date)));
    const out = [];
    for (let i = 0; i < horizon && out.length < count; i++) {
      const d = addDaysStr(fromStr, i);
      if (!busy.has(d)) out.push(d);
    }
    return out;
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
    overlay.addEventListener('click',e=>{if(e.target===overlay){window.UI?.spatialClose?window.UI.spatialClose(overlay,()=>overlay.remove()):overlay.remove();return;} const b=e.target.closest('button'); if(!b)return; if(b.dataset.hour){h=b.dataset.hour;update();} else if(b.dataset.minute){m=b.dataset.minute;update();} else if(b.dataset.period){ap=b.dataset.period;update();} else if(b.classList.contains('time-modal-close')||b===overlay){window.UI?.spatialClose?window.UI.spatialClose(overlay,()=>overlay.remove()):overlay.remove();} else if(b.classList.contains('time-modal-apply')){root.querySelector(`#${prefix}-hr`).value=h;root.querySelector(`#${prefix}-min`).value=m;root.querySelector(`#${prefix}-ap`).value=ap; const v=root.querySelector(`[data-time-open="${prefix}"] .time-open-value`) || root.querySelector(`[data-time-open-edit="${prefix}"] .time-open-value`); if(v)v.textContent=`${h}:${m} ${ap}`; window.UI?.spatialClose?window.UI.spatialClose(overlay,()=>overlay.remove()):overlay.remove(); state.afterTime?.();}});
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
      const { days, at, place } = await window.Weather.load({ manual });
      state.weather = days; state.weatherAt = at; state.weatherPlace = place || null; state.weatherStatus = 'ready';
    } catch (error) {
      state.weather = {}; state.weatherPlace = null; state.weatherStatus = error?.denied ? 'denied' : 'error';
      if (manual) window.UI.notify(error?.message || 'Could not load weather forecast.');
    }
  }

  // One weather card above the calendar: the selected day in detail plus the days ahead.
  function renderWeatherCard(dateStr, todayStr) {
    if (!state.weatherEnabled) return '';
    const days = Object.keys(state.weather).filter(d => d >= todayStr).sort();
    if (state.weatherStatus !== 'ready' || !days.length) {
      const loading = state.weatherStatus === 'loading';
      return `<section class="wx wx-empty"><div class="wx-empty-main"><span>${loading ? '◌' : '🌤️'}</span><div><strong>${loading ? 'Getting your local forecast…' : state.weatherStatus === 'denied' ? 'Location is blocked' : 'Weather is not available'}</strong><small>${loading ? 'One moment' : 'Allow location access to see it.'}</small></div>${loading ? '' : '<button type="button" data-wx-retry>Try again</button>'}</div></section>`;
    }
    const shown = state.weather[dateStr] ? dateStr : days[0];
    const wx = state.weather[shown];
    const n = (v, suffix = '') => Number.isFinite(Number(v)) && v !== null ? Math.round(Number(v)) + suffix : '—';
    const clock = v => v ? new Date(v).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '—';
    const at = d => new Date(d + 'T12:00:00');
    const label = shown === todayStr ? 'Today' : at(shown).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' });
    const place = state.weatherPlace;
    const placeHtml = place?.line1 ? `<div class="wx-place"><strong>${escapeHtml(place.line1)}</strong><span>${escapeHtml(place.line2 || '')}</span></div>` : '';
    const nowMs = Date.now();
    const isDay = shown !== todayStr || !(wx.sunrise && wx.sunset) ||
      (nowMs >= new Date(wx.sunrise).getTime() && nowMs <= new Date(wx.sunset).getTime());
    const mood = window.Weather.condition ? window.Weather.condition(wx.code, wx.temp, isDay) : wx.kind;
    return `<section class="wx wx-${wx.kind}" data-weather="${mood}" aria-label="Local weather">
      <div class="wx-now"><div class="wx-now-main"><small>${escapeHtml(label)}</small><div class="wx-temp-row"><strong class="wx-temp">${n(wx.temp, '°')}</strong>${placeHtml}</div><span>${escapeHtml(wx.description)} · low ${n(wx.min, '°')} · feels ${n(wx.feels, '°')}</span></div><i>${wx.icon}</i></div>
      ${shown !== dateStr ? '<p class="wx-note">No forecast for the selected date yet, so this shows today.</p>' : ''}
      <dl><div><dt>Rain</dt><dd>${n(wx.rain, '%')}</dd></div><div><dt>Wind</dt><dd>${n(wx.wind, ' km/h')}</dd></div><div><dt>UV</dt><dd>${n(wx.uv)}</dd></div><div><dt>Sunset</dt><dd>${clock(wx.sunset)}</dd></div></dl>
      <div class="wx-days">${days.map(d => { const w = state.weather[d]; return `<button type="button" data-wx-date="${d}" class="${d === shown ? 'is-on' : ''}"><small>${d === todayStr ? 'Now' : at(d).toLocaleDateString('en-AU', { weekday: 'short' })}</small><i>${w.icon}</i><b>${n(w.temp, '°')}</b><em>${n(w.min, '°')}</em></button>`; }).join('')}</div>
    </section>`;
  }

  function closeDatePopover() {
    if (!activeDatePopover) return;
    const { scrim, element, escape } = activeDatePopover;
    document.removeEventListener('keydown', escape, true);
    activeDatePopover = null;
    if (window.UI?.spatialClose) window.UI.spatialClose(element, () => { scrim.remove(); element.remove(); });
    else { scrim.remove(); element.remove(); }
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
    const margin = 10;
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    popover.style.maxHeight = Math.min(vh * 0.72, vh - margin * 2) + 'px';
    const bounds = popover.getBoundingClientRect();
    const left = Math.max(margin, Math.min(vw - bounds.width - margin, rect.left + rect.width / 2 - bounds.width / 2));
    const below = rect.bottom + 9;
    const top = rect.top - bounds.height - 9 >= margin ? rect.top - bounds.height - 9
      : Math.max(margin, Math.min(vh - bounds.height - margin, below));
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
    document.querySelector('#view-roster .edit-shift-form')?.scrollIntoView({ block:'nearest', behavior:'auto' });
  }

  function renderCalendarMonth(cells, legendItems) {
    return '<div class="cal-weekdays" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span class="wknd wknd-sat">Sat</span><span class="wknd wknd-sun">Sun</span></div><div class="cal-grid" data-p2="month-grid">' + cells.join("") + '</div>' + (legendItems ? '<div class="legend-row" data-p2="legend">' + legendItems + '</div>' : '');
  }

  // ---------- Rendering ----------
  // The roster keeps one fixed shell. Each part below rewrites only its own slot, and only when its
  // markup actually changed, so taps keep focus, scroll position and anything typed into a form.

  function setSlot(slot, html) {
    if (!slot || slot.__html === html) return false;
    const focused = slot.contains(document.activeElement) ? document.activeElement : null;
    const key = focused && ['id', 'data-date', 'data-stat-filter', 'data-wx-date', 'data-p2-layer'].find(name => focused.hasAttribute(name));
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

  // Calendar layer toggles live inside the calendar ⋯ menu (v263),
  // alongside the Weather toggle and Export/Import — not in the weather
  // card. Checked state renders from state; renderCalendar re-syncs it,
  // and the change handler persists via the existing localStorage keys.
  function layersHtml() {
    return `
                <div class="p2-layers cal-menu-layers" data-p2="layers" role="group" aria-label="Calendar layers">
                  <label class="p2-layer" data-p2="layer-company"><span>Company colours</span><input type="checkbox" role="switch" data-p2-layer="company" aria-label="Company colours"${state.showCompany ? ' checked' : ''}></label>
                  <label class="p2-layer" data-p2="layer-bs"><span>BS dates</span><input type="checkbox" role="switch" data-p2-layer="bs" aria-label="BS dates"${state.showBs ? ' checked' : ''}></label>
                </div>`;
  }

  function ensureShell(container) {
    if (slotOf(container, 'calendar')) {
      // Upgrade a pre-Phase-2 shell in place (no duplication): week tab,
      // layer toggles and the Phase 2 / life slots are added only if absent.
      const seg = container.querySelector('.cal-segmented');
      if (seg && !seg.querySelector('[data-cal-view="week"]')) {
        seg.querySelector('[data-cal-view="month"]')?.insertAdjacentHTML('afterend', '<button type="button" role="tab" data-cal-view="week">Week</button>');
        seg.dataset.p2 = 'view-toggle';
      }
      container.querySelector('[data-p2="layer-holidays"]')?.remove();
      // v263 migration: layer toggles belong in the calendar ⋯ menu.
      // Drop any row left in the weather card / calendar card by an older
      // shell, then add the menu row once if it is absent.
      container.querySelectorAll('[data-p2="layers"]').forEach(el => {
        if (!el.closest('.cal-menu-list')) el.remove();
      });
      const menuList = container.querySelector('.cal-menu-list');
      if (menuList && !menuList.querySelector('[data-p2="layers"]')) {
        const weatherBtn = menuList.querySelector('#weather-toggle');
        if (weatherBtn) weatherBtn.insertAdjacentHTML('afterend', layersHtml());
        else menuList.insertAdjacentHTML('afterbegin', layersHtml());
      }
      if (!slotOf(container, 'p2')) {
        slotOf(container, 'insights')?.insertAdjacentHTML('beforebegin', '<div class="r-slot" data-slot="p2"></div>');
      }
      if (!slotOf(container, 'life')) {
        container.querySelector('[data-life-roster]')?.remove(); // pre-slot append, replaced below
        slotOf(container, 'insights')?.insertAdjacentHTML('afterend', '<div class="r-slot" data-slot="life"></div>');
      }
      return;
    }
    container.innerHTML = `
      <p class="offline-banner" data-offline role="status" hidden>You are offline. The roster can be read, but changes need a connection.</p>
      <div class="summary-strip" data-slot="summary"></div>
      <div class="r-slot" data-slot="weather"></div>
      <div class="roster-calendar-layout">
      <div class="card roster-calendar-main">
        <div class="filter-bar cal-topbar">
          <button type="button" class="cal-month-title" data-open-date-picker aria-haspopup="dialog" aria-label="Choose date"><span class="cal-title-main"></span><span class="cal-title-tag"></span></button>
          <div class="calendar-filter-tools">
            <button type="button" id="cal-today" class="cal-today-btn">Today</button>
            <details class="cal-menu"><summary class="cal-nav-btn cal-menu-btn" aria-label="Calendar options">⋯</summary>
              <div class="cal-menu-list">
                <button type="button" id="weather-toggle" class="weather-enable" aria-pressed="false" aria-label="Calendar weather"></button>${layersHtml()}
                <button type="button" data-ics-export>Export calendar (.ics)</button>
                <button type="button" data-ics-import>Import calendar (.ics)</button>
                <input type="file" data-ics-file accept=".ics,text/calendar" hidden>
              </div>
            </details>
          </div>
        </div>
        <div class="cal-view-bar">
          <div class="cal-segmented" data-p2="view-toggle" role="tablist" aria-label="Calendar view">
            <button type="button" role="tab" data-cal-view="month">Month</button>
            <button type="button" role="tab" data-cal-view="week">Week</button>
            <button type="button" role="tab" data-cal-view="year">Year</button>
          </div>
          <label class="cal-jump"><span class="sr-only">Jump to date</span><input type="date" id="cal-jump-date" aria-label="Jump to date"></label>
        </div>
        <div class="r-slot" data-slot="calendar"></div>
      </div>
      <div class="card roster-day-panel">
        <div class="r-slot" data-slot="day"></div>
        <div class="r-slot" data-slot="add"></div>
      </div>
      </div>
      <div class="r-slot" data-slot="p2"></div>
      <div class="r-slot" data-slot="insights"></div>
      <div class="r-slot" data-slot="life"></div>`;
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
    const first = new Date(state.year, state.month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const nowLocal = new Date();
    const todayStr = fmtDate(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate());

    const allByDate = {};
    const filteredByDate = {};
    const companyLegend = new Map();
    const monthLegend = new Map();
    const monthKey = fmtDate(state.year, state.month, 1).slice(0, 7);

    for (const s of state.shifts) {
      if (!allByDate[s.shift_date]) allByDate[s.shift_date] = [];
      allByDate[s.shift_date].push(s);
      if (isWorkShift(s)) {
        const key = (s.company || '').trim();
        if (key && !companyLegend.has(key)) companyLegend.set(key, window.DB.entryColor(s));
        if (key && String(s.shift_date).startsWith(monthKey) && !monthLegend.has(key)) monthLegend.set(key, window.DB.entryColor(s));
      }
      if (window.PayUtils.matchesPerson(s, state.filterPerson)) {
        if (!filteredByDate[s.shift_date]) filteredByDate[s.shift_date] = [];
        filteredByDate[s.shift_date].push(s);
      }
    }

    const travels = travelLanes(allTravels().filter(t => window.PayUtils.matchesPerson(t, state.filterPerson)));
    let bothOffDays = 0;

    // One AD day cell. The BS day is only a small muted shadow under the AD number,
    // and only when "Show BS dates" is on; otherwise no BS appears anywhere here.
    const cellHtml = (dateStr, other, week = false) => {
      const date = new Date(dateStr + 'T12:00:00');
      const dow = date.getDay();
      const holidayName = window.Region.holidayName(dateStr);
      const allDayEntries = allByDate[dateStr] || [];
      const visibleEntries = [...(filteredByDate[dateStr] || [])].sort(bySortTime);
      const symbols = symbolsFor(dateStr, visibleEntries);
      const dayTravels = travels.filter(t => travelSegment(t, dateStr));
      // Thin dotted line overlay inside the existing cell (no height
      // change): plane at start/end, line runs centre->edge, full width
      // mid-range, edge->centre at return; wraps row to row.
      const travelLines = dayTravels.map(t => { const seg = travelSegment(t, dateStr);
        return `<span class="travel-line is-${seg}" data-travel-id="${escapeHtml(t.id)}" style="--travel-color:${escapeHtml(window.DB.memberColor(t.person))};--travel-lane:${t.lane}" aria-hidden="true">${seg === 'start' || seg === 'single' ? '<i class="travel-plane is-start">✈</i>' : ''}${seg === 'end' || seg === 'single' ? '<i class="travel-plane is-end">✈</i>' : ''}</span>`; }).join('');
      const dots = dotColors(visibleEntries).slice(0, 3)
        .map(c => `<span class="dot" style="background:${escapeHtml(c)}"></span>`).join('');
      const bs = state.showBs ? adToBs(dateStr) : null;
      const cls = [
        'cal-day',
        dayTravels.length ? 'has-travel' : '',
        week ? 'p2-week-day' : '',
        other ? 'is-other' : '',
        dow === 6 ? 'is-sat is-weekend' : dow === 0 ? 'is-sun is-weekend' : '',
        holidayName ? 'is-holiday' : '',
        dateStr === todayStr ? 'is-today' : '',
        dateStr === state.selectedDate ? 'is-selected' : ''
      ].filter(Boolean).join(' ');
      const aria = date.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        + (holidayName ? `, public holiday ${holidayName}` : '')
        + (bs ? `, BS ${BS_MONTHS[bs.month]} ${bs.day}, ${bs.year}` : '')
        + dayTravels.map(t => `, ${t.person || 'Household'} travelling ${rangeDateLabel(t.start, t.end)}${t.destination ? ' to ' + t.destination : ''}`).join('')
        + (visibleEntries.length ? `, ${visibleEntries.length} ${visibleEntries.length === 1 ? 'entry' : 'entries'}` : '');
      // Clean iOS cell: number, optional BS shadow, exact-colour dots only.
      // No boxes, tints, diagonals or company text in the cell. The week
      // cell adds the weekday and that day's entries (all of them up to a
      // "+n more" line, so nothing is clipped away).
      const weekEntries = week ? visibleEntries.slice(0, 4).map(e => {
        const colour = state.showCompany ? window.DB.entryColor(e) : window.DB.memberColor(e.person);
        const meta = [formatTimeRange(e) || 'All day', state.filterPerson === 'All' ? (e.person || '') : ''].filter(Boolean).join(' · ');
        return `<span class="p2-week-entry" data-p2="week-entry" style="--entry-color:${escapeHtml(colour)}"><i aria-hidden="true"></i><span class="p2-week-entry-main"><strong>${escapeHtml(e.company || e.entry_type || 'Entry')}</strong><small>${escapeHtml(meta)}</small></span></span>`;
      }).join('') + (visibleEntries.length > 4 ? `<span class="p2-week-more" data-p2="week-more">+${visibleEntries.length - 4} more</span>` : '') : '';
      return `<button type="button" class="${cls}" ${week ? 'data-p2="week-day" ' : ''}data-date="${dateStr}" aria-label="${escapeHtml(aria)}">
          ${travelLines}
          ${week ? `<span class="p2-week-dow" aria-hidden="true">${date.toLocaleDateString('en-AU', { weekday: 'short' })}</span>` : ''}
          <span class="ad-num">${date.getDate()}${holidayName ? '<span class="hol-dot" aria-hidden="true"></span>' : ''}</span>
          ${bs ? `<span class="bs-shadow" aria-hidden="true">${bs.day}</span>` : ''}
          ${symbols.length ? `<span class="cal-symbols" aria-hidden="true">${symbols.join('')}</span>` : ''}
          <span class="cal-dots" aria-hidden="true">${dots}</span>
          ${week ? `<span class="p2-week-entries">${weekEntries || '<span class="p2-week-free">Free</span>'}</span>` : ''}
        </button>`;
    };

    const cells = [];
    for (let i = startOffset; i > 0; i--) {
      const prev = new Date(state.year, state.month, 1 - i);
      cells.push(cellHtml(fmtDate(prev.getFullYear(), prev.getMonth(), prev.getDate()), true));
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = fmtDate(state.year, state.month, d);
      const workingPeople = personNames.filter(person => (allByDate[dateStr] || []).some(s => s.person === person && isWorkShift(s)));
      if (workingPeople.length) workingPeople.forEach(person => { personDayCounts[person] = (personDayCounts[person] || 0) + 1; });
      else bothOffDays++;
      cells.push(cellHtml(dateStr, false));
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      const next = new Date(state.year, state.month + 1, d);
      cells.push(cellHtml(fmtDate(next.getFullYear(), next.getMonth(), next.getDate()), true));
    }
    return { myName, personNames, personDayCounts, filteredByDate, travels, companyLegend, monthLegend, bothOffDays, cells, cellHtml, first, todayStr };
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
    const months = Array.from({ length: 12 }, (_, m) => {
      const first = new Date(state.year, m, 1);
      const offset = (first.getDay() + 6) % 7;
      const days = new Date(state.year, m + 1, 0).getDate();
      let cells = '<span class="yr-empty"></span>'.repeat(offset);
      for (let d = 1; d <= days; d++) {
        const ds = fmtDate(state.year, m, d);
        const dayEntries = model.filteredByDate[ds] || [];
        const count = dayEntries.length;
        const yrDots = dotColors(dayEntries).slice(0, 3).map(c => `<i style="background:${escapeHtml(c)}"></i>`).join('');
        const yrSymbols = symbolsFor(ds, dayEntries);
        const dow = new Date(state.year, m, d).getDay();
        const bs = state.showBs ? adToBs(ds) : null;
        const holidayName = window.Region.holidayName(ds);
        const cls = ['yr-day', bs ? 'has-bs' : '', dow === 0 ? 'is-sun is-weekend' : dow === 6 ? 'is-sat is-weekend' : '', holidayName ? 'is-holiday' : '', count ? 'has-entries' : '', ds === model.todayStr ? 'is-today' : '', ds === state.selectedDate ? 'is-selected' : ''].filter(Boolean).join(' ');
        cells += `<button type="button" class="${cls}" data-year-date="${ds}" aria-label="${ds}${holidayName ? `, public holiday ${escapeHtml(holidayName)}` : ''}${bs ? `, BS ${BS_MONTHS[bs.month]} ${bs.day}` : ''}${count ? `, ${count} ${count === 1 ? 'entry' : 'entries'}` : ''}"><span class="yr-num">${d}</span>${bs ? `<span class="yr-bs" aria-hidden="true">${bs.day}</span>` : ''}${yrSymbols.length ? `<span class="yr-symbols" aria-hidden="true">${yrSymbols[0]}</span>` : ''}${yrDots ? `<span class="yr-dots" aria-hidden="true">${yrDots}</span>` : ''}</button>`;
      }
      return `<section class="yr-month"><button type="button" class="yr-month-name" data-year-month="${m}">${first.toLocaleString('en-AU', { month: 'long' })}</button><div class="yr-weekdays" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span class="wknd-sat">S</span><span class="wknd-sun">S</span></div><div class="yr-grid">${cells}</div></section>`;
    }).join('');
    return `<div class="yr-year">${months}</div>`;
  }

  function renderWeekGrid(model) {
    const start = weekStartFor(state.selectedDate);
    const days = Array.from({ length: 7 }, (_, i) => addDaysStr(start, i));
    return '<div class="cal-weekdays p2-weekdays" data-p2="weekdays" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span class="wknd wknd-sat">Sat</span><span class="wknd wknd-sun">Sun</span></div>'
      + '<div class="cal-grid p2-week-grid" data-p2="week-grid">' + days.map(d => model.cellHtml(d, false, true)).join('') + '</div>';
  }

  function renderCalendar(container, model) {
    const title = container.querySelector('.cal-month-title');
    const yearly = state.view === 'year';
    const weekly = state.view === 'week';
    const weekStart = weekStartFor(state.selectedDate);
    title.querySelector('.cal-title-main').textContent = yearly ? String(state.year)
      : weekly ? rangeDateLabel(weekStart, addDaysStr(weekStart, 6)) + (weekStart.slice(0, 4) === addDaysStr(weekStart, 6).slice(0, 4) ? ' ' + weekStart.slice(0, 4) : '')
      : model.first.toLocaleString('en-AU', { month: 'long' }) + ' ' + state.year;
    const card = container.querySelector('.roster-calendar-main');
    if (card) {
      card.dataset.p2View = state.view;
      card.dataset.p2Company = state.showCompany ? 'on' : 'off';
      card.dataset.p2Bs = state.showBs ? 'on' : 'off';
      card.dataset.p2Holidays = 'on';
    }
    container.querySelectorAll('[data-p2-layer]').forEach(input => {
      input.checked = input.dataset.p2Layer === 'company' ? state.showCompany : state.showBs;
    });
    const tag = title.querySelector('.cal-title-tag');
    if (tag) { tag.textContent = relativeDayLabel(state.selectedDate, model.todayStr); tag.className = 'cal-title-tag ' + (state.selectedDate === model.todayStr ? 'is-today' : state.selectedDate < model.todayStr ? 'is-past' : 'is-future'); }
    container.querySelectorAll('[data-cal-view]').forEach(b => {
      const on = b.dataset.calView === state.view;
      b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
    });
    const jump = container.querySelector('#cal-jump-date');
    if (jump && document.activeElement !== jump) jump.value = state.selectedDate;

    const toggle = container.querySelector('#weather-toggle');
    toggle.classList.toggle('is-on', state.weatherEnabled);
    toggle.setAttribute('aria-pressed', String(state.weatherEnabled));
    toggle.setAttribute('aria-label', state.weatherEnabled ? 'Calendar weather on. Tap to turn off' : 'Calendar weather off. Tap to turn on');
    toggle.title = state.weatherEnabled ? 'Calendar weather on' : 'Calendar weather off';
    toggle.textContent = state.weatherStatus === 'loading' && state.weatherEnabled ? 'Weather…' : state.weatherEnabled ? 'Weather on' : 'Weather off';

    // Company layer on: company legend (for the people shown). Off: member
    // legend only, matching the member dots. Holiday legend follows its layer.
    const legendEntries = state.showCompany
      ? companyList(new Map(state.shifts.filter(x => isWorkShift(x) && window.PayUtils.matchesPerson(x, state.filterPerson) && x.company).map(x => [x.company.trim(), window.DB.entryColor(x)])))
      : model.personNames.map(name => ({ name, hex: window.DB.memberColor(name) }));
    const legendItems = '<span class="legend-item"><i class="legend-swatch legend-weekend" aria-hidden="true"></i>Weekend</span>'
      + '<span class="legend-item" data-p2="legend-holiday"><i class="legend-swatch legend-holiday" aria-hidden="true"></i>Public holiday</span>'
      + '<span class="legend-item">🎂 Birthday</span><span class="legend-item">🎉 Event</span><span class="legend-item">✈ Travel</span>' + legendEntries.slice(0, 8)
      .map(item => `<span class="legend-item"><i class="legend-dot" style="background:${escapeHtml(item.hex)}" aria-hidden="true"></i>${escapeHtml(item.name.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim())}</span>`)
      .join('') + (legendEntries.length > 8 ? `<span class="legend-item legend-more">+${legendEntries.length - 8} more</span>` : '');
    const slot = slotOf(container, 'calendar');
    setSlot(slot, yearly ? renderYearGrid(model) + '<div class="legend-row" data-p2="legend">' + legendItems + '</div>'
      : weekly ? renderWeekGrid(model) + '<div class="legend-row" data-p2="legend">' + legendItems + '</div>'
      : renderCalendarMonth(model.cells, legendItems));
    slot.querySelectorAll('.cal-day').forEach(day => day.classList.toggle('is-selected', day.dataset.date === state.selectedDate));
    if (calSlideDir) {
      const grid = slot.querySelector('.cal-grid, .yr-year');
      if (grid) { grid.classList.remove('cal-slide-next', 'cal-slide-prev'); void grid.offsetWidth; grid.classList.add(calSlideDir > 0 ? 'cal-slide-next' : 'cal-slide-prev'); }
      calSlideDir = 0;
    }
  }

  function renderDayPanel(container, model) {
    const { myName, filteredByDate } = model;
    const selectedHoliday = window.Region.holidayName(state.selectedDate);

    const selectedShifts = (filteredByDate[state.selectedDate] || []).sort(bySortTime);
    const selectedTravels = (model.travels || []).filter(t => travelSegment(t, state.selectedDate));
    const travelCards = selectedTravels.map(t => { const canEdit = travelCanEdit(t, myName);
      const days = dayDiff(t.start, t.end) + 1;
      return `<div class="shift-row travel-row" data-travel-row="${escapeHtml(t.id)}" style="--member:${window.DB.memberColor(t.person)};border-left:4px solid ${window.DB.memberColor(t.person)};">
        <div class="shift-meta"><div class="shift-title-line"><strong>✈ ${escapeHtml(t.person || 'Household')}</strong>
        <span class="tag-pill company-pill">${escapeHtml(t.title || 'Travel')}</span></div>
        <span class="shift-label">${escapeHtml(rangeDateLabel(t.start, t.end))} · ${days} day${days === 1 ? '' : 's'}${t.destination ? ' · ' + escapeHtml(t.destination) : ''}${state.selectedDate === t.start ? ' · departs' : state.selectedDate === t.end && t.end !== t.start ? ' · returns' : ''}</span></div>
        ${canEdit ? `<div class="shift-actions"><button type="button" class="btn-ghost" data-travel-edit="${escapeHtml(t.id)}">Edit</button><button type="button" class="btn-ghost" data-travel-del="${escapeHtml(t.id)}">Delete</button></div>` : '<span class="shift-viewonly">View only</span>'}
      </div>`; }).join('');

    const activeShift = selectedShifts.find((s) => s.id === state.selectedShiftId) || null;

    const changed = setSlot(slotOf(container, 'day'), `
        <div class="day-head cal-day-head">
          <div class="cal-day-head-main">
            <h3><span class="cal-day-title">${escapeHtml(new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="rel-day-pill ${state.selectedDate === model.todayStr ? 'is-today' : state.selectedDate < model.todayStr ? 'is-past' : 'is-future'}">${escapeHtml(relativeDayLabel(state.selectedDate, model.todayStr))}</span></h3>
            <p class="cal-day-sub">${state.filterPerson === 'All' ? 'All shifts &amp; events' : `${escapeHtml(state.filterPerson)}'s shifts`}${state.showBs && bsFullLabel(state.selectedDate) ? ` · BS ${escapeHtml(bsFullLabel(state.selectedDate))}` : ''}</p>
          </div>
          ${state.selectedDate===model.todayStr?'':'<button type="button" id="selected-day-today" class="today-jump">Today</button>'}
        </div>
        ${selectedHoliday ? `<div class="holiday-banner" data-p2="holiday-banner"><span class="hol-dot" aria-hidden="true"></span>Public holiday · ${escapeHtml(selectedHoliday)}</div>` : ''}
        ${Object.keys(state.legacyMarks).length ? `<div class="legacy-marks-note"><div><strong>${Object.keys(state.legacyMarks).length} date mark${Object.keys(state.legacyMarks).length===1?'':'s'} saved on this device only</strong><span>Move ${Object.keys(state.legacyMarks).length===1?'it':'them'} to your shared calendar so every device can see ${Object.keys(state.legacyMarks).length===1?'it':'them'}.</span></div><button type="button" id="legacy-marks-import" class="btn-ghost">Move to shared</button></div>` : ''}

        ${travelCards ? `<div class="travel-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px;">${travelCards}</div>` : ''}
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
                            <span class="tag-pill company-pill" style="${window.UI.companyVars(color)}">${escapeHtml(s.company || s.entry_type || 'Shift')}</span>
                            ${isWorkShift(s) ? '' : `<span class="type-chip">${escapeHtml(typeMeta(s.entry_type).icon)} ${escapeHtml(s.entry_type)}</span>`}
                            ${timeText ? `<span class="shift-time">${escapeHtml(timeText)}</span>` : (isWorkShift(s) ? '' : '<span class="type-chip type-chip-muted">All day</span>')}
                          </div>
                          ${s.label ? `<span class="shift-label">${escapeHtml(s.label)}</span>` : ''}
                        </div>
                        ${
                          canDelete
                            ? `<div class="shift-actions">
                                 <button type="button" class="btn-ghost edit-shift" data-id="${escapeHtml(s.id)}" title="Edit name, type, date, time and notes">Edit</button>
                                 <button type="button" class="btn-ghost del-shift" data-id="${escapeHtml(s.id)}">Delete</button>
                               </div>`
                            : '<span class="shift-viewonly">View only</span>'
                        }
                      </div>
                      ${
                        isEditing
                          ? `
                            <form class="shift-detail-box edit-shift-form" data-id="${escapeHtml(s.id)}" style="border-left:4px solid ${color};">
                              <div class="shift-form-grid" style="margin-bottom:8px;">
                                <div class="field edit-date-field">
                                  <label>Date</label>
                                  <input class="edit-date" type="date" aria-label="Date" value="${escapeHtml(s.shift_date || '')}" required />
                                </div>
                                <div class="field edit-type-field">
                                  <label>Type</label>
                                  <select class="edit-type" aria-label="Type">${ENTRY_TYPES.map(t => `<option value="${t.value}" ${t.value===(s.entry_type||'Shift')?'selected':''}>${t.icon} ${t.value}</option>`).join('')}${ENTRY_TYPES.some(t=>t.value===(s.entry_type||'Shift'))?'':`<option value="${escapeHtml(s.entry_type)}" selected>${escapeHtml(s.entry_type)}</option>`}</select>
                                </div>
                                <div class="field edit-company-field">
                                  <label>Company / Label <span class="edit-hint">Editable</span></label>
                                  <input class="edit-company" type="text" autocomplete="off" autocapitalize="words" enterkeyhint="next" aria-label="Company or label" value="${escapeHtml(s.company || '')}" placeholder="Company or label" required />
                                </div>
                                <label class="allday-toggle ${isWorkShift(s)?'hidden':''}"><input type="checkbox" role="switch" aria-label="All day" class="edit-allday" ${(!s.start_time && !s.end_time)?'checked':''} /><span>All day <small>(no start / end time)</small></span></label>
                                <div class="field time-field" data-time-field>${`<label>Start Time</label>`}${renderEditTime('edit-start', sParts)}</div>
                                <div class="field time-field" data-time-field><label>End Time</label>${renderEditTime('edit-end', eParts)}</div>
                                <div class="field">
                                  <label>Notes</label>
                                  <input class="edit-label" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Notes" value="${escapeHtml(s.label || '')}" />
                                </div>
                                <div class="field">
                                  <label>Color</label>
                                  <input class="edit-color" type="color" aria-label="Colour" value="${escapeHtml(color)}" style="width:100%;height:44px;padding:2px;border-radius:8px;" />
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
            <div class="type-chips" role="radiogroup" aria-label="Type">${ENTRY_TYPES.map((t, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-type-chip="${t.value}" aria-label="${t.value}"><i aria-hidden="true">${t.icon}</i><span>${t.value}</span></button>`).join('')}</div>
            <select id="shift-type" hidden>${ENTRY_TYPES.map(t => `<option value="${t.value}">${t.value}</option>`).join('')}</select>
          </div>
          <div class="field full company-field">
            <label for="shift-company" id="shift-company-label">Company / Label</label>
            <div class="r-slot" data-add="chips"></div>
            <input id="shift-company" list="company-suggestions" type="text" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="e.g. Rose Lodge" required />
            <datalist id="company-suggestions"></datalist>
          </div>
          <div class="field full travel-field hidden" id="travel-person-field">
            <label for="travel-person">Who is travelling?</label>
            <select id="travel-person"></select>
          </div>
          <div class="field full travel-field hidden" id="travel-destination-field">
            <label for="travel-destination">Destination (optional)</label>
            <input id="travel-destination" type="text" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="e.g. Nepal" />
          </div>
          <label class="allday-toggle hidden" id="shift-allday-wrap"><input type="checkbox" role="switch" aria-label="All day" id="shift-allday" /><span>All day <small>(no start / end time)</small></span></label>
          <div class="field full shift-range-field" id="shift-range-field">
            <div class="shift-range-head">
              <span class="shift-range-title">Dates</span>
              <label class="shift-range-toggle"><input type="checkbox" role="switch" aria-label="Several days" id="shift-range-toggle" /><span>Several days</span></label>
            </div>
            <div class="shift-range-inputs">
              <div class="shift-range-date"><label for="shift-date-from">From</label><input type="date" id="shift-date-from" /></div>
              <div class="shift-range-date" id="shift-date-to-wrap" hidden><label for="shift-date-to">To</label><input type="date" id="shift-date-to" /></div>
            </div>
            <p class="shift-range-preview" id="shift-range-preview" aria-live="polite"></p>
          </div>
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
              <input id="shift-label" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="e.g. Morning shift" />
            </div>
            <div class="field">
              <label for="shift-repeat">Repeat</label>
              <select id="shift-repeat"><option value="1">Does not repeat</option><option value="2">Weekly for 2 weeks</option><option value="4">Weekly for 4 weeks</option><option value="8">Weekly for 8 weeks</option></select>
            </div>
            <div class="field" id="shift-color-field">
              <label>Colour <span class="edit-hint">(remembered for each company)</span></label>
              <div class="color-picker-row">
                ${PRESET_COLORS.map(c => `<button type="button" class="color-swatch ${state.selectedColor === c.hex ? 'active' : ''}" data-color="${c.hex}" aria-label="${c.name}" style="background:${c.hex}"></button>`).join('')}
                <input id="shift-color-custom" type="color" value="${state.selectedColor}" style="width:44px;height:44px;padding:2px;border-radius:8px;" title="Custom colour" aria-label="Custom colour" />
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
  function resetAddForm() { state.editingTravelId = null;
    const slot = document.querySelector('#view-roster [data-slot="add"]');
    if (!slot) return;
    slot.__owner = null;
    renderAddSheet(document.getElementById('view-roster'), buildModel());
  }

  const paintSwatchesRef = { current: null };
  function renderAddSheet(container, model) {
    const { myName, companyLegend } = model;
    const slot = slotOf(container, 'add');
    if (slot.__owner !== myName) {
      slot.__owner = myName;
      for (const child of slot.children) child.__html = undefined;
      buildAddSheet(slot);
    }
    const card = slot.querySelector('#add-sheet');
    if (!card.classList.contains('is-open')) {
      const fromEl = card.querySelector('#shift-date-from');
      const toEl = card.querySelector('#shift-date-to');
      const toggle = card.querySelector('#shift-range-toggle');
      if (fromEl) fromEl.value = state.selectedDate;
      if (toEl) toEl.value = state.selectedDate;
      if (toggle) toggle.checked = false;
      card.querySelector('#shift-date-to-wrap')?.setAttribute('hidden', '');
    }
    if (window.UI.isOpen('shift') !== card.classList.contains('is-open')) addSheet?.open();

    const personSel = card.querySelector('#travel-person');
    if (personSel) { const names = model.personNames?.length ? model.personNames : [myName];
      const html = names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
      if (personSel.innerHTML !== html) { const cur = personSel.value; personSel.innerHTML = html; personSel.value = names.includes(cur) ? cur : myName; } }
    const badge = card.querySelector('.person-lock');
    badge.style.setProperty('--member', window.DB.memberColor(myName));
    badge.textContent = `as ${myName}`;
    card.querySelector('.sheet-bar strong').textContent = 'Add · ' + new Date(state.selectedDate + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
    const save = card.querySelector('#shift-save-btn');
    if (!state.saving) { save.disabled = false; save.textContent = `Save to ${formatDateAU(state.selectedDate)}`; }
    updateRangePreview();

    const uniqueCompanies = companyList(companyLegend);
    // Opal is not a default suggestion (Sachet): no pill, no datalist entry.
    // Existing Opal shifts/data stay, and typing Opal by hand still works.
    const myCompanies = new Set(myWorkShifts(myName).map(x=>window.DB.normalizeCompanyName(x.company)));
    const pillCompanies = uniqueCompanies.filter(item => myCompanies.has(window.DB.normalizeCompanyName(item.name)));
    const chips = setSlot(card.querySelector('[data-add="chips"]'), pillCompanies.length
      ? `<div class="company-chips">${pillCompanies.map(item => `<button type="button" class="company-chip company-pill" data-company="${escapeHtml(item.name)}" data-color="${escapeHtml(item.hex)}" style="${window.UI.companyVars(item.hex)}">${escapeHtml(item.name)}</button>`).join('')}</div>`
      : '');
    setSlot(card.querySelector('#company-suggestions'), pillCompanies.map(item => `<option value="${escapeHtml(item.name)}"></option>`).join(''));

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

    const paintSwatches = () => {
      const currentCompany = card.querySelector('#shift-company')?.value || '';
      const existingCompany = window.DB.isExistingCompany?.(currentCompany, state.shifts);
      card.querySelectorAll('.color-swatch').forEach(swatch => {
        const color = PRESET_COLORS.find(c => c.hex === swatch.dataset.color);
        const owner = window.DB.colorOwner(color.hex, myName);
        const decision = window.DB.companyColorDecision?.(currentCompany, color.hex, state.shifts);
        const clash = decision?.clash || null;
        // Existing company pill/name: warn in the label, never disable.
        // Only a brand-new typed company is blocked from a taken colour.
        const blocked = Boolean(currentCompany.trim() && !existingCompany && (owner || decision?.block));
        const label = blocked && owner ? `${color.name}: reserved for ${owner}`
          : clash ? `${color.name}: ${clash.exact ? 'also used by' : 'too close to'} ${clash.name}${existingCompany ? ' — you can still save' : ''}` : color.name;
        swatch.disabled = blocked;
        swatch.classList.toggle('is-taken', blocked && Boolean(clash));
        swatch.title = label;
        swatch.setAttribute('aria-label', label);
      });
    };
    paintSwatches();
    const companyInput = card.querySelector('#shift-company');
    if (companyInput && !companyInput.__swatchBound) { companyInput.__swatchBound = true;
      companyInput.addEventListener('input', () => paintSwatchesRef.current?.()); }
    paintSwatchesRef.current = paintSwatches;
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

  const moneyLabel = n => window.Region?.money ? window.Region.money(n) : '$' + Number(n || 0).toFixed(2);
  const dayLabel = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

  function renderP2Panel(container, model) {
    const slot = slotOf(container, 'p2');
    if (!slot) return;
    const freeDays = freeTogetherDays(state.shifts, model.personNames, model.todayStr, 6, 60);
    const nextFree = freeDays[0] || '';
    const hasLife = Boolean(window.LifeView?.rosterHtml);
    // Actual first (ActualPay totals), estimate from the figure Pay last
    // calculated — the same sources the Pay page itself uses.
    let actual = 0;
    try {
      const pays = window.LifeView?.load?.().actualPay || [];
      actual = window.ActualPay?.totals ? Number(window.ActualPay.totals(pays).month) || 0
        : pays.filter(x => String(x.date || '').startsWith(model.todayStr.slice(0, 7))).reduce((a, x) => a + (Number(x.amount) || 0), 0);
    } catch (_) {}
    let estimate = 0;
    try { estimate = Number(localStorage.getItem('couple_pwa_est_pay_month')) || 0; } catch (_) {}
    const variance = actual > 0 && estimate > 0 ? Math.round((actual - estimate) * 100) / 100 : null;
    setSlot(slot, `
      <section class="card p2-panel" data-p2="panel" aria-label="Free days and pay">
        <div class="p2-free" data-p2="free-together">
          <div class="p2-head">
            <h3>Free together</h3>
            <span class="p2-next" data-p2="free-next">${nextFree ? `Next · ${escapeHtml(dayLabel(nextFree))} · ${escapeHtml(relativeShort(nextFree, model.todayStr))}` : 'No day together in the next 60 days'}</span>
          </div>
          ${freeDays.length ? `<div class="p2-free-list" data-p2="free-list">${freeDays.map((d, i) => `<button type="button" class="p2-free-date${i === 0 ? ' is-next' : ''}${d === state.selectedDate ? ' is-selected' : ''}" data-p2="free-date" data-p2-free-date="${d}" aria-label="Free together ${escapeHtml(dayLabel(d))}"><strong>${escapeHtml(dayLabel(d))}</strong><small>${escapeHtml(relativeShort(d, model.todayStr))}</small></button>`).join('')}</div>
          <p class="p2-note">No shifts rostered for anyone.</p>` : ''}
          ${hasLife ? `<div class="p2-entries" data-p2="entries">
            <button type="button" class="btn-ghost p2-entry" data-p2="free-entry" data-life-open="free">Mark free days</button>
            <button type="button" class="btn-ghost p2-entry" data-p2="photo-entry" data-life-open="rosterphoto">📷 Roster photo</button>
          </div>` : ''}
        </div>
        <details class="p2-pay" data-p2="pay" ${state.payOpen ? 'open' : ''}>
          <summary class="p2-pay-summary" data-p2="pay-summary"><span>Pay</span><span class="p2-pay-summary-amounts">Actual ${escapeHtml(moneyLabel(actual))}${estimate > 0 ? ` · Estimate ${escapeHtml(moneyLabel(estimate))}` : ''}</span></summary>
          <div class="p2-pay-body" data-p2="pay-body">
            <div class="p2-pay-box" data-p2="pay-actual"><span>Actual received · this month</span><strong>${escapeHtml(moneyLabel(actual))}</strong></div>
            <div class="p2-pay-box" data-p2="pay-estimate"><span>Estimated · this month</span><strong>${estimate > 0 ? escapeHtml(moneyLabel(estimate)) : 'Not calculated yet'}</strong></div>
            ${variance !== null ? `<p class="p2-note" data-p2="pay-variance">${variance >= 0 ? '+' : '−'}${escapeHtml(moneyLabel(Math.abs(variance)))} vs estimate</p>` : estimate > 0 ? '' : '<p class="p2-note">Open Pay once to calculate the estimate.</p>'}
            <button type="button" class="btn-ghost p2-entry" data-p2="go-pay" data-p2-go="pay">Open Pay ›</button>
          </div>
        </details>
      </section>`);
  }

  // Redraw from already-loaded data. v228: parts lets a date tap repaint
  // only calendar+day+add instead of summary/weather/insights/life too.
  function paint(parts) {
    const container = document.getElementById('view-roster');
    if (!container) return;
    closeDatePopover();
    const myName = window.DB.currentPersonName;
    if (!myName) { if (!container.querySelector('.roster-calendar-main')) container.innerHTML = '<p class="label-hint">Loading your roster…</p>'; return; } // keep last painted roster, no blank flash
    bindEvents(container);
    ensureShell(container);
    if (!state.colorInitialized) {
      state.selectedColor = window.DB.memberColor(myName);
      state.colorInitialized = true;
    }
    showConnection();
    const model = buildModel();
    const want = name => !parts || parts.includes(name);
    if (want('summary')) renderSummary(container, model);
    if (want('weather')) renderWeather(container, model);
    if (want('calendar')) renderCalendar(container, model);
    if (want('day')) renderDayPanel(container, model);
    if (want('add')) renderAddSheet(container, model);
    if (want('p2')) renderP2Panel(container, model);
    if (want('insights')) renderInsights(container, model);
    if (want('life')) { const html = window.LifeView?.rosterHtml?.(state.shifts || []) || '';
      const lifeSlot = slotOf(container, 'life');
      if (lifeSlot) { if (setSlot(lifeSlot, html)) window.LifeView?.bind?.(container); }
      else { let old = container.querySelector('[data-life-roster]');
        if (!old) { old = document.createElement('div'); old.dataset.lifeRoster = '1'; container.appendChild(old); }
        if (old.__html !== html) { old.innerHTML = html; old.__html = html; window.LifeView?.bind?.(container); } } }
    window.UI.syncLock();
  }

  let renderSeq=0;
  async function render() { const seq=++renderSeq;
    if (!document.getElementById('view-roster')) return;
    closeDatePopover();
    if (window.DB.currentPersonName) await hydrateState();
    if(seq!==renderSeq) return; paint();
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
    updateRangePreview();
  }

  // Live preview for the From/To date range (Shift type only; events stay single-day).
  function updateRangePreview() {
    const container = rootEl(); if (!container) return;
    const preview = container.querySelector('#shift-range-preview'); if (!preview) return;
    const typeVal = container.querySelector('#shift-type')?.value || 'Shift';
    const isShift = typeVal === 'Shift';
    if (typeVal === 'Travel') {
      const from = container.querySelector('#shift-date-from')?.value || state.selectedDate;
      const to = container.querySelector('#shift-date-to')?.value || from;
      const save = container.querySelector('#shift-save-btn');
      if (!validDateStr(from) || !validDateStr(to) || to < from) {
        preview.textContent = 'Return date must be on or after the depart date.';
        preview.classList.add('is-error');
        if (save && !state.saving) save.textContent = 'Save travel';
        return;
      }
      preview.classList.remove('is-error');
      const days = dayDiff(from, to) + 1;
      preview.textContent = `✈ ${rangeDateLabel(from, to)} · ${days} day${days === 1 ? '' : 's'}`;
      if (save && !state.saving) save.textContent = state.editingTravelId ? 'Save travel' : 'Add travel';
      return;
    }
    const fromEl = container.querySelector('#shift-date-from');
    const toEl = container.querySelector('#shift-date-to');
    const toggle = container.querySelector('#shift-range-toggle');
    const repeat = container.querySelector('#shift-repeat');
    if (repeat) repeat.disabled = Boolean(isShift && toggle?.checked);
    if (!isShift) { preview.textContent = ''; return; }
    const from = fromEl?.value || state.selectedDate;
    const to = toggle?.checked ? (toEl?.value || from) : from;
    if (toEl) toEl.min = from;
    const { dates, error } = shiftRangeDates(from, to);
    const save = container.querySelector('#shift-save-btn');
    if (error) {
      preview.textContent = error;
      preview.classList.add('is-error');
      if (save && !state.saving) save.textContent = 'Save';
      return;
    }
    preview.classList.remove('is-error');
    const start = readTime12('start', container), end = readTime12('end', container);
    const overnight = parseToMinutes(end) < parseToMinutes(start);
    preview.textContent = `${dates.length} shift${dates.length === 1 ? '' : 's'} · ${rangeDateLabel(from, to)} · ${start}–${end}${overnight ? ' (ends next day)' : ''}`;
    if (save && !state.saving) save.textContent = dates.length > 1 ? `Save ${dates.length} shifts` : `Save to ${formatDateAU(from)}`;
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
      const isTravel = meta.value === 'Travel';
      container.querySelectorAll('.travel-field').forEach(el => el.classList.toggle('hidden', !isTravel));
      if (input) input.required = !isTravel;
      if (lbl && isTravel) lbl.textContent = 'Trip title (optional)';
      const rangeField = container.querySelector('#shift-range-field');
      rangeField?.classList.toggle('hidden', !(isShift || isTravel));
      rangeField?.querySelector('.shift-range-toggle')?.classList.toggle('hidden', isTravel);
      if (isTravel) {
        const toggle = container.querySelector('#shift-range-toggle');
        if (toggle) toggle.checked = true;
        container.querySelector('#shift-date-to-wrap')?.removeAttribute('hidden');
        const fromL = container.querySelector('label[for="shift-date-from"]');
        const toL = container.querySelector('label[for="shift-date-to"]');
        if (fromL) fromL.textContent = 'Depart';
        if (toL) toL.textContent = 'Return';
        const toEl = container.querySelector('#shift-date-to');
        const fromEl = container.querySelector('#shift-date-from');
        if (toEl && fromEl && (!toEl.value || toEl.value < fromEl.value)) toEl.value = fromEl.value;
      } else {
        const fromL = container.querySelector('label[for="shift-date-from"]');
        const toL = container.querySelector('label[for="shift-date-to"]');
        if (fromL) fromL.textContent = 'From';
        if (toL) toL.textContent = 'To';
      }
      updateRangePreview();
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
  }
  let calSlideDir = 0;
  function stepView(dir) {
    calSlideDir = dir;
    state.selectedShiftId = null; state.editingShiftId = null;
    if (state.view === 'year') state.year += dir;
    else if (state.view === 'week') { state.selectedDate = addDaysStr(state.selectedDate, dir * 7); syncFromSelected(); }
    else {
      const d = new Date(state.year, state.month + dir, 1);
      state.year = d.getFullYear(); state.month = d.getMonth();
    }
    paint();
  }
  function selectToday() {
    const n = new Date();
    state.selectedDate = fmtDate(n.getFullYear(), n.getMonth(), n.getDate());
    if (state.view === 'year') state.view = 'month'; // week/month keep their view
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
    document.querySelectorAll('#view-roster [data-p2-free-date]')
      .forEach(el => el.classList.toggle('is-selected', el.dataset.p2FreeDate === date));
    const sameMonth = state.year === Number(date.slice(0, 4)) && state.month === Number(date.slice(5, 7)) - 1;
    syncFromSelected(); // tapping a faded other-month day moves to that month
    if (sameMonth) { // instant selection, then only the changed panels
      button.closest('.cal-grid')?.querySelectorAll('.cal-day.is-selected')
        .forEach(el => el.classList.remove('is-selected'));
      button.classList.add('is-selected');
      const tag = document.querySelector('#view-roster .cal-title-tag');
      if (tag) { const t = fmtDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
        tag.textContent = relativeDayLabel(date, t);
        tag.className = 'cal-title-tag ' + (date === t ? 'is-today' : date < t ? 'is-past' : 'is-future'); }
      paint(['day', 'add', 'weather']);
    } else paint(['summary', 'calendar', 'day', 'add', 'weather', 'insights']);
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
      const decision = window.DB.companyColorDecision?.(companyInput.value, saved, state.shifts);
      if (colorNote) colorNote.textContent = decision?.warn
        ? `Using saved color for "${companyInput.value.trim()}" (also used by ${decision.clash.name} — you can still save).`
        : `Using saved color for "${companyInput.value.trim()}".`;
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

  function submitTravel(container, title, label) {
    const person = container.querySelector('#travel-person')?.value || window.DB.currentPersonName;
    const destination = container.querySelector('#travel-destination')?.value.trim() || '';
    const start = container.querySelector('#shift-date-from')?.value || state.selectedDate;
    const end = container.querySelector('#shift-date-to')?.value || start;
    if (!validDateStr(start) || !validDateStr(end) || end < start) { showRosterError(new Error('Return date must be on or after the depart date.')); return; }
    if (dayDiff(start, end) > 366) { showRosterError(new Error('Travel range is too long (max 1 year).')); return; }
    const me = window.DB.currentPersonName;
    const editingId = state.editingTravelId;
    window.LifeView.mutate(d => {
      d.travels = d.travels || [];
      if (editingId) { const t = d.travels.find(x => x.id === editingId);
        if (t && travelCanEdit(t, me)) Object.assign(t, { person, title: title || 'Travel', destination, start, end, label, at: Date.now() }); }
      else d.travels.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        person, title: title || 'Travel', destination, start, end, label, createdBy: me, at: Date.now() });
    });
    state.editingTravelId = null;
    state.selectedDate = start; syncFromSelected();
    window.UI.setOpen('shift', false);
    rootEl().querySelector('[data-slot="add"]').__owner = null;
    paint();
    window.UI.notify(editingId ? 'Travel updated.' : `✈ ${person} travelling ${rangeDateLabel(start, end)}.`);
  }
  function openTravelForm(travel) {
    state.editingTravelId = travel?.id || null;
    if (travel) { state.selectedDate = travel.start; syncFromSelected(); }
    paint();
    const container = rootEl();
    const select = container.querySelector('#shift-type');
    if (select) { select.value = 'Travel';
      container.querySelectorAll('[data-type-chip]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.typeChip === 'Travel'))); }
    const set = (sel, v) => { const el = container.querySelector(sel); if (el) el.value = v; };
    set('#shift-company', travel?.title && travel.title !== 'Travel' ? travel.title : '');
    set('#travel-destination', travel?.destination || '');
    set('#travel-person', travel?.person || window.DB.currentPersonName);
    set('#shift-date-from', travel?.start || state.selectedDate);
    set('#shift-date-to', travel?.end || travel?.start || state.selectedDate);
    set('#shift-label', travel?.label || '');
    applyAddFormType(true);
    window.UI.setOpen('shift');
  }
  async function deleteTravel(id) {
    const t = allTravels().find(x => x.id === id);
    if (!t || !travelCanEdit(t, window.DB.currentPersonName)) return;
    if (!await window.UI.confirm(`Delete ${t.person}'s travel ${rangeDateLabel(t.start, t.end)}?`)) return;
    window.LifeView.mutate(d => { window.LifeView.markGone?.(d, 'travels', id, true);
      d.travels = (d.travels || []).filter(x => x.id !== id); });
    paint();
    window.UI.notify('Travel deleted.');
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
    if (entry_type === 'Travel') { submitTravel(container, company, label); return; }
    if (!company) return;
    // Shift: From date, plus every day to the To date when "Several days" is on
    // (weekly repeat applies only to a single-day shift). Events stay single-day.
    let dates = [state.selectedDate];
    if (entry_type === 'Shift') {
      const from = container.querySelector('#shift-date-from')?.value || state.selectedDate;
      const several = Boolean(container.querySelector('#shift-range-toggle')?.checked);
      const to = several ? (container.querySelector('#shift-date-to')?.value || from) : from;
      const range = shiftRangeDates(from, to);
      if (range.error) { showRosterError(new Error(range.error)); return; }
      dates = range.dates;
      if (!several) {
        const weeks = Number(container.querySelector('#shift-repeat')?.value) || 1;
        dates = Array.from({ length: weeks }, (_, i) => addDaysStr(from, i * 7));
      }
      if (parseToMinutes(start_time) >= 1440 || parseToMinutes(end_time) >= 1440 || parseToMinutes(start_time) === parseToMinutes(end_time)) { showRosterError(new Error('Enter different start and end times.')); return; }
    }
    // Skip exact duplicates; check conflicts for the rest before saving any.
    let skipped = 0;
    const toSave = [];
    for (const date of dates) {
      if (entry_type === 'Shift') {
        const candidate = { person: window.DB.currentPersonName, company, shift_date: date, start_time, end_time };
        if (state.shifts.some(existing => isExactShiftDuplicate(existing, candidate))) { skipped += 1; continue; }
        const conflict = findShiftConflict(date, start_time, end_time, window.DB.currentPersonName);
        if (conflict) {
          showRosterError(new Error(`Shift conflict: this time overlaps your existing ${conflict.company || 'work'} shift on ${formatDateAU(conflict.shift_date)} (${formatTimeRange(conflict)}). Nothing was saved.`));
          return;
        }
      }
      toSave.push(date);
    }
    if (!toSave.length) {
      window.UI.notify(`Already added — ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped.`);
      window.UI.setOpen('shift', false);
      rootEl().querySelector('[data-slot="add"]').__owner = null;
      await render();
      return;
    }
    const clashError = entry_type === 'Shift' ? colorClashError(company, (typeof window.DB.getSavedColorForCompany === 'function' ? window.DB.getSavedColorForCompany(company, state.shifts) : null) || state.selectedColor) : null;
    if (clashError) { showRosterError(clashError); return; }
    state.saving = true;
    const saveBtn = container.querySelector('#shift-save-btn'); if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }

    const colorToUse =
      (typeof window.DB.getSavedColorForCompany === 'function'
        ? window.DB.getSavedColorForCompany(company, state.shifts)
        : null) || state.selectedColor;
    const savedRecords = [];
    try {
      clearRosterError();
      // Sequential inserts (no batch API in the DB layer); duplicates already filtered.
      for (const shift_date of toSave) {
        savedRecords.push(await window.DB.addShift({ shift_date, entry_type, company, start_time, end_time, label, color: colorToUse }));
      }
      state.saving = false;
      window.UI.setOpen('shift', false);
      rootEl().querySelector('[data-slot="add"]').__owner = null;
      await render();
      if (window.HistoryView) window.HistoryView.render();
      if (savedRecords.length > 1 || skipped) {
        window.UI.notify(`Saved ${savedRecords.length} shift${savedRecords.length === 1 ? '' : 's'}.${skipped ? ` ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped.` : ''}`);
      }
    } catch (error) {
      state.saving = false;
      console.error('Could not add shift:', error);
      // Roll back the ones that did save so a range never lands half-added.
      let remaining = 0;
      for (const record of [...savedRecords].reverse()) {
        try { await window.DB.deleteShift(record); } catch (_) { remaining += 1; }
      }
      await render();
      if (remaining) { showRosterError(new Error(`Saved ${remaining} of ${toSave.length} before an error, and they could not be undone. ${error?.message || ''}`)); return; }
      if (saveBtn) { saveBtn.disabled = false; updateRangePreview(); }
      showRosterError(savedRecords.length
        ? new Error(`Could not save all ${toSave.length} shifts, so none were added. ${error?.message || 'Please try again.'}`)
        : error);
    }
  }

  function colorClashError(company, color, alsoExclude = '') {
    // Existing company (pill selected / known name): never hard-block,
    // even if another label like "Yo" shares the colour — warn inline
    // via the colour note/swatch labels instead. Only a brand-new
    // company choosing a taken colour is blocked.
    const decision = window.DB.companyColorDecision?.(company, color, state.shifts, alsoExclude);
    if (!decision?.block) return null;
    const clash = decision.clash;
    return new Error(`That colour is ${clash.exact ? 'already used by' : 'too close to'} ${clash.name}. Pick a different colour for ${company}.`);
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
    if (entry_type === 'Shift') { const clashError = colorClashError(company, color, state.shifts.find(x => String(x.id) === String(id))?.company || ''); if (clashError) { showRosterError(clashError); return; } }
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


  // Frosted wheel date-picker sheet: AD Year / Month / Day wheels. When "Show BS
  // dates" is on, the BS equivalent shows as one muted line under the wheels;
  // when off, the picker contains no BS at all.
  function openDatePickerSheet() {
    document.querySelector('.cal-picker-backdrop')?.remove();
    let cur = { y: Number(state.selectedDate.slice(0, 4)), m: Number(state.selectedDate.slice(5, 7)) - 1, d: Number(state.selectedDate.slice(8, 10)) };
    const AD_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const years = Array.from({ length: 66 }, (_, i) => 1995 + i);
    const daysIn = () => new Date(cur.y, cur.m + 1, 0).getDate();
    const back = document.createElement('div');
    back.className = 'cal-picker-backdrop patro-picker-backdrop'; // patro- kept for ui.js overlay detection
    back.innerHTML = `<div class="cal-picker patro-picker" role="dialog" aria-modal="true" aria-label="Choose date">
      <div class="cal-picker-top">
        <strong class="cal-picker-title">Choose date</strong>
        <button type="button" class="cal-picker-today">Today</button>
      </div>
      <div class="cal-wheels">
        <div class="cal-wheel-col"><span>Year</span><div class="cal-wheel" data-wheel="y" tabindex="0" aria-label="Year"></div></div>
        <div class="cal-wheel-col"><span>Month</span><div class="cal-wheel" data-wheel="m" tabindex="0" aria-label="Month"></div></div>
        <div class="cal-wheel-col"><span>Day</span><div class="cal-wheel" data-wheel="d" tabindex="0" aria-label="Day"></div></div>
      </div>
      ${state.showBs ? '<p class="cal-picker-bs" aria-live="polite"></p>' : ''}
      <label class="cal-picker-native"><span>Or pick a date</span><input type="date" class="cal-native-date" value="${state.selectedDate}"></label>
      <div class="cal-picker-foot">
        <button type="button" class="cal-picker-cancel">Cancel</button>
        <button type="button" class="cal-picker-select">Select</button>
      </div></div>`;
    document.body.appendChild(back);
    const ITEM = 44;
    const wheelEl = k => back.querySelector(`[data-wheel="${k}"]`);
    function fill(k, items, selectedIdx) {
      const el = wheelEl(k);
      el.innerHTML = '<div class="cal-wheel-pad"></div>' +
        items.map((label, i) => `<button type="button" class="cal-wheel-item${i === selectedIdx ? ' is-sel' : ''}" data-idx="${i}">${escapeHtml(String(label))}</button>`).join('') +
        '<div class="cal-wheel-pad"></div>';
      el.scrollTop = selectedIdx * ITEM;
    }
    function fillAll() {
      cur.d = Math.min(cur.d, daysIn());
      fill('y', years, Math.max(0, years.indexOf(cur.y)));
      fill('m', AD_MONTHS, cur.m);
      fill('d', Array.from({ length: daysIn() }, (_, i) => i + 1), cur.d - 1);
      const bsLine = back.querySelector('.cal-picker-bs');
      if (bsLine) bsLine.textContent = 'BS · ' + bsFullLabel(fmtDate(cur.y, cur.m, cur.d));
    }
    let scrollTimer = null;
    back.querySelectorAll('.cal-wheel').forEach(el => {
      el.addEventListener('scroll', () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          const idx = Math.max(0, Math.round(el.scrollTop / ITEM));
          const k = el.dataset.wheel;
          if (k === 'y') cur.y = years[Math.min(idx, years.length - 1)];
          else if (k === 'm') cur.m = Math.min(idx, 11);
          else cur.d = Math.min(idx + 1, daysIn());
          fillAll();
        }, 90);
      }, { passive: true });
      el.addEventListener('click', e => {
        const item = e.target.closest('.cal-wheel-item');
        if (item) el.scrollTo({ top: Number(item.dataset.idx) * ITEM, behavior: 'smooth' });
      });
    });
    const close = () => { document.removeEventListener('keydown', key, true); window.UI?.spatialClose ? window.UI.spatialClose(back, () => back.remove()) : back.remove(); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true);
    back.addEventListener('click', e => {
      if (e.target.closest('.cal-picker-today')) {
        const n = new Date();
        cur = { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
        fillAll();
      } else if (e.target.closest('.cal-picker-cancel') || e.target === back) close();
      else if (e.target.closest('.cal-picker-select')) {
        const adStr = fmtDate(cur.y, cur.m, cur.d);
        close();
        goTo(adStr); if (state.view === 'year') state.view = 'month'; paint();
      }
    });
    back.querySelector('.cal-native-date').addEventListener('change', e => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { close(); goTo(e.target.value); if (state.view === 'year') state.view = 'month'; paint(); }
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
        goTo(e.target.value); if (state.view === 'year') state.view = 'month'; paint();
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
    on('keydown', e => {
      if (!hit(e, '.roster-calendar-main') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        if (hit(e, '.cal-day')) {
          const d = new Date(state.selectedDate + 'T12:00:00'); d.setDate(d.getDate() + dir);
          state.selectedDate = fmtDate(d.getFullYear(), d.getMonth(), d.getDate());
          syncFromSelected(); paint();
          container.querySelector(`.cal-day[data-date="${state.selectedDate}"]`)?.focus({ preventScroll: true });
        } else stepView(dir);
      }
    });
    on('contextmenu', e => { if (hit(e, '.cal-day')) e.preventDefault(); });
    on('selectstart', e => { if (e.target.parentElement?.closest('.cal-day') || hit(e, '.cal-day')) e.preventDefault(); });

    // Swipe left or right on the calendar to change month. No arrow
    // buttons: touch swipe, desktop mouse drag, horizontal wheel and
    // keyboard arrows (above) all step the view.
    let swipe = null, dragSwiped = false;
    on('touchstart', e => { const t = e.touches?.[0]; swipe = t && hit(e, '.roster-calendar-main') ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
    on('touchend', e => {
      const t = e.changedTouches?.[0]; if (!t || !swipe) return;
      const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y; swipe = null;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.25) stepView(dx < 0 ? 1 : -1);
    }, { passive: true });
    let mouseDrag = null;
    on('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !hit(e, '.roster-calendar-main')) return;
      if (hit(e, 'input, select, textarea, .cal-menu-list')) return;
      mouseDrag = { x: e.clientX, y: e.clientY };
    });
    on('pointerup', e => {
      if (!mouseDrag || e.pointerType !== 'mouse') return;
      const dx = e.clientX - mouseDrag.x, dy = e.clientY - mouseDrag.y; mouseDrag = null;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        dragSwiped = true; // swallow the click that follows the drag
        stepView(dx < 0 ? 1 : -1);
      }
    });
    on('pointercancel', () => { mouseDrag = null; });
    let wheelAt = 0;
    on('wheel', e => {
      if (!hit(e, '.roster-calendar-main')) return;
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.deltaY) && !e.shiftKey) return;
      const now = Date.now(); if (now - wheelAt < 450) return;
      wheelAt = now; stepView(dx > 0 ? 1 : -1);
    }, { passive: true });

    on('click', async e => {
      if (dragSwiped) { dragSwiped = false; e.preventDefault(); return; }
      let el;
      if ((el = hit(e, '[data-travel-edit]'))) { const t = allTravels().find(x => x.id === el.dataset.travelEdit); if (t) openTravelForm(t); }
      else if ((el = hit(e, '[data-travel-del]'))) deleteTravel(el.dataset.travelDel);
      else if ((el = hit(e, '.cal-day'))) {
        if (held) { e.preventDefault(); held = false; return; }
        tapDay(el, e);
      } else if ((el = hit(e, '[data-stat-filter]'))) {
        const picked = el.dataset.statFilter;
        state.filterPerson = state.filterPerson === picked && picked !== 'All' ? 'All' : picked;
        state.selectedShiftId = null; state.editingShiftId = null;
        paint();
      } else if (hit(e, '[data-open-date-picker]')) openDatePickerSheet();
      else if ((el = hit(e, '[data-cal-view]'))) { state.view = el.dataset.calView; paint(); }
      else if ((el = hit(e, '[data-year-month]'))) {
        state.month = Number(el.dataset.yearMonth);
        state.view = 'month'; state.selectedShiftId = null; state.editingShiftId = null; paint();
      }
      else if ((el = hit(e, '[data-year-date]'))) { goTo(el.dataset.yearDate); state.view = 'month'; paint(); }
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
      } else if ((el = hit(e, '[data-p2-free-date]'))) {
        goTo(el.dataset.p2FreeDate);
        if (state.view === 'year') state.view = 'month';
        paint();
      }
      else if (hit(e, '[data-p2-go="pay"]')) {
        if (window.AppNav?.go) window.AppNav.go('pay');
        else document.querySelector('.nav-item[data-tab="pay"]')?.click();
      }
      else if ((el = hit(e, '[data-p2="pay-summary"]'))) {
        state.payOpen = !el.closest('[data-p2="pay"]')?.open;
      }
      else if (hit(e, '#close-shift-detail')) { state.selectedShiftId = null; paint(); }
      else if (hit(e, '#shift-list')) await shiftListClick(e);
    });

    on('change', e => {
      if (e.target.matches('[data-p2-layer]')) setLayer(e.target.dataset.p2Layer, e.target.checked);
    });

    on('change', e => {
      if (e.target.matches('#shift-type')) applyAddFormType(true);
      else if (e.target.matches('#shift-allday')) applyAddFormType(false);
      else if (e.target.matches('#shift-range-toggle')) {
        const toWrap = container.querySelector('#shift-date-to-wrap');
        const fromEl = container.querySelector('#shift-date-from');
        const toEl = container.querySelector('#shift-date-to');
        if (toWrap) toWrap.hidden = !e.target.checked;
        if (e.target.checked && toEl && fromEl && (!toEl.value || toEl.value < fromEl.value)) toEl.value = fromEl.value;
        updateRangePreview();
      }
      else if (e.target.matches('#shift-date-from, #shift-date-to')) updateRangePreview();
      else if (e.target.matches('.edit-type, .edit-allday')) {
        const form = e.target.closest('.edit-shift-form');
        const box = form.querySelector('.edit-allday');
        if (e.target.matches('.edit-type') && box && e.target.value !== 'Shift') box.checked = typeMeta(e.target.value).allDay;
        syncEditForm(form);
      }
    });

    on('input', e => {
      if (e.target.matches('#shift-company')) companyTyped(e.target);
      else if (e.target.matches('#shift-date-from, #shift-date-to')) updateRangePreview();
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
    const close = () => { document.removeEventListener('keydown', onKey); window.UI?.spatialClose ? window.UI.spatialClose(overlay, () => overlay.remove()) : overlay.remove(); };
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
      return `<div class="label-group"><div class="time-modal-label">${escapeHtml(typeMeta(type).icon)} ${escapeHtml(type)}</div>${rows.map(g => `<div class="label-row" data-type="${escapeHtml(g.type)}" data-name="${escapeHtml(g.name)}"><div class="label-row-edit"><input type="text" maxlength="80" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${escapeHtml(g.name)}" aria-label="Rename ${escapeHtml(g.name)}" /><button type="button" class="btn-primary label-save" disabled>Save</button></div><p class="label-msg"><span class="label-count">${g.count} ${g.count === 1 ? 'entry' : 'entries'}</span></p></div>`).join('')}</div>`;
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

  const openTravel = () => openTravelForm(null);
  const openAdd = date => { const n = new Date(); goTo(date || fmtDate(n.getFullYear(), n.getMonth(), n.getDate())); window.UI.setOpen('shift'); };
  const openEdit = (date, id) => { goTo(date); state.selectedShiftId = id; state.editingShiftId = id; if (document.querySelector('#view-roster [data-slot="calendar"]')) paint(); };

  // BS dates: the Roster layer toggle and the header More-menu toggle are
  // the same switch — either one updates the other and the shared key.
  function setShowBs(on) {
    state.showBs = Boolean(on);
    try { localStorage.setItem('roster_show_bs', state.showBs ? '1' : '0'); } catch (_) {}
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-bs-toggle], [data-p2-layer="bs"]').forEach(t => { t.checked = state.showBs; });
      if (document.querySelector('#view-roster [data-slot="calendar"]')) paint();
    }
  }
  function setLayer(name, on) {
    if (name === 'bs') { setShowBs(on); return; }
    if (name === 'holidays') { state.showHolidays = true; return; }
    if (name !== 'company') return;
    state.showCompany = Boolean(on);
    try { localStorage.setItem('roster_layer_company', on ? '1' : '0'); } catch (_) {}
    if (typeof document !== 'undefined' && document.querySelector('#view-roster [data-slot="calendar"]')) paint(['calendar', 'day']);
  }
  if (typeof document !== 'undefined') {
    const bsToggle = document.querySelector('[data-bs-toggle]');
    if (bsToggle) {
      bsToggle.checked = state.showBs;
      bsToggle.addEventListener('change', () => setShowBs(bsToggle.checked));
    }
  }

  window.RosterView = { render, refresh, importCalendar, showConnection, openLabelEditor, goTo, openAdd, openTravel, openEdit, travelSegment, travelLanes, travelCanEdit, relativeDayLabel, dotColorsFor, shiftRangeDates, rangeDateLabel, isExactShiftDuplicate, MAX_SHIFT_RANGE_DAYS, relativeShort, dayDiff, bsToAdStr, adToBs, bsDaysInMonth, BS_MONTHS, resolveShowBs, setShowBs, showBs: () => state.showBs, setLayer, layers: () => ({ company: state.showCompany, bs: state.showBs, holidays: true }), weekStartFor, freeTogetherDays, resetToToday: () => { const n=new Date(); state.selectedDate=fmtDate(n.getFullYear(),n.getMonth(),n.getDate()); state.year=n.getFullYear(); state.month=n.getMonth(); state.selectedShiftId=null; state.editingShiftId=null; } };
})();
