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
    selectedDate: new Date().toISOString().slice(0, 10),
    selectedShiftId: null,
    editingShiftId: null,
    selectedColor: '#2563eb',
    filterPerson: 'Both', // 'Both' | 'Sachet' | 'Sandhya'
    shifts: [],
    colorInitialized: false
  };

  function fmtDate(y, m, d) {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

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
      ? 'This entry overlaps with another of your own shifts or events. Please change the date or time. You can still overlap with the other household member.'
      : message;

    const form = document.querySelector('#shift-form');
    const host = form?.parentElement || document.querySelector('#shift-list')?.parentElement || document.body;
    let notice = document.querySelector('#roster-save-error');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'roster-save-error';
      notice.setAttribute('role', 'alert');
      notice.setAttribute('aria-live', 'assertive');
      notice.style.cssText = 'margin:10px 0;padding:12px 14px;border:1px solid #dc2626;border-radius:10px;background:#fef2f2;color:#991b1b;font-size:14px;line-height:1.45;';
      host.insertBefore(notice, host.firstChild);
    }
    notice.textContent = friendlyMessage;
    notice.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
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
    const closestMin = MINUTE_STEPS.includes(rawMin) ? rawMin : '00';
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
    return Array.from({ length: 12 }, (_, i) => {
      const h = i + 1;
      return `<option value="${h}" ${String(selected) === String(h) ? 'selected' : ''}>${h}</option>`;
    }).join('');
  }

  function buildMinOptions(selected) {
    return MINUTE_STEPS.map(
      (m) => `<option value="${m}" ${selected === m ? 'selected' : ''}>${m}</option>`
    ).join('');
  }

  function renderTimeStepper(prefix, hr, min, ap) {
    return `
      <div class="time-stepper-row" data-time-prefix="${prefix}">
        <div class="time-stepper" data-part="hr">
          <button type="button" class="step-btn" data-dir="1" aria-label="Increase hour">&#9650;</button>
          <span class="step-value" id="${prefix}-hr">${hr}</span>
          <button type="button" class="step-btn" data-dir="-1" aria-label="Decrease hour">&#9660;</button>
        </div>
        <span class="time-colon">:</span>
        <div class="time-stepper" data-part="min">
          <button type="button" class="step-btn" data-dir="1" aria-label="Increase minutes">&#9650;</button>
          <span class="step-value" id="${prefix}-min">${min}</span>
          <button type="button" class="step-btn" data-dir="-1" aria-label="Decrease minutes">&#9660;</button>
        </div>
        <div class="ampm-toggle" data-prefix="${prefix}">
          <button type="button" class="ampm-btn ${ap === 'AM' ? 'is-active' : ''}" data-ap="AM">AM</button>
          <button type="button" class="ampm-btn ${ap === 'PM' ? 'is-active' : ''}" data-ap="PM">PM</button>
        </div>
      </div>
    `;
  }

  function readTime12(prefix, root) {
    const h = root.querySelector(`#${prefix}-hr`)?.textContent?.trim();
    const m = root.querySelector(`#${prefix}-min`)?.textContent?.trim();
    const ap = root.querySelector(`.ampm-toggle[data-prefix="${prefix}"] .ampm-btn.is-active`)?.dataset.ap;
    if (!h || !m || !ap) return '';
    return `${h}:${m} ${ap}`;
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
    const first = new Date(state.year, state.month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const monthLabel = first.toLocaleString('en-AU', { month: 'long', year: 'numeric' });
    const todayStr = new Date().toISOString().slice(0, 10);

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

    let sachetDays = 0;
    let sandhyaDays = 0;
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
      const sachetWorks = allDayEntries.some((s) => s.person === 'Sachet' && isWorkShift(s));
      const sandhyaWorks = allDayEntries.some((s) => s.person === 'Sandhya' && isWorkShift(s));
      const bothOff = !sachetWorks && !sandhyaWorks;

      if (sachetWorks) sachetDays++;
      if (sandhyaWorks) sandhyaDays++;
      if (bothOff) bothOffDays++;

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

      const showSachet = state.filterPerson === 'Both' || state.filterPerson === 'Sachet';
      const showSandhya = state.filterPerson === 'Both' || state.filterPerson === 'Sandhya';
      const visibleSachet = showSachet && sachetWorks;
      const visibleSandhya = showSandhya && sandhyaWorks;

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
          <span class="day-top"><span>${d}</span></span>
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
        <button type="button" class="stat-card ${state.filterPerson === 'Sachet' ? 'is-active' : ''}" data-stat-filter="Sachet">
          <div class="stat-label">Sachet Shifts</div>
          <div class="stat-value">${sachetDays}</div>
        </button>
        <button type="button" class="stat-card ${state.filterPerson === 'Sandhya' ? 'is-active' : ''}" data-stat-filter="Sandhya">
          <div class="stat-label">Sandhya Shifts</div>
          <div class="stat-value">${sandhyaDays}</div>
        </button>
        <button type="button" class="stat-card highlight ${state.filterPerson === 'Both' ? 'is-active' : ''}" data-stat-filter="Both">
          <div class="stat-label">Both Off</div>
          <div class="stat-value">${bothOffDays}</div>
        </button>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="cal-month-title">${monthLabel}</div>
          <div class="segmented" role="tablist" aria-label="Filter calendar">
            ${['Both', 'Sachet', 'Sandhya']
              .map(
                (p) =>
                  `<button type="button" class="seg-btn ${state.filterPerson === p ? 'active' : ''}" data-filter="${p}">${p}</button>`
              )
              .join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="cal-prev" class="btn-ghost">Prev</button>
            <button type="button" id="cal-next" class="btn-ghost">Next</button>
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
          <h3 style="margin:0;font-size:1rem;">${state.selectedDate} · ${state.filterPerson === 'Both' ? 'All Shifts & Events' : `${state.filterPerson}'s Shifts`}</h3>
          <span class="person-lock">Adding as: ${escapeHtml(myName)}</span>
        </div>

        ${dayBannerHtml}
        ${selectedHoliday ? `<div class="holiday-banner">Australian Public Holiday: ${escapeHtml(selectedHoliday)}</div>` : ''}

        <form id="shift-form" class="shift-form-grid">
          <div class="field">
            <label for="shift-type">Type</label>
            <select id="shift-type">
              <option value="Shift">Shift</option>
              <option value="Event">Event</option>
              <option value="Appointment">Appointment</option>
            </select>
          </div>
          <div class="field">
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
                                 <button type="button" class="btn-ghost edit-shift" data-id="${escapeHtml(s.id)}">Edit</button>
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
                                <div class="field">
                                  <label>Date</label>
                                  <input class="edit-date" type="date" value="${escapeHtml(s.shift_date || '')}" required />
                                </div>
                                <div class="field">
                                  <label>Company / Label</label>
                                  <input class="edit-company" type="text" value="${escapeHtml(s.company || '')}" required />
                                </div>
                                <div class="field">
                                  <label>Start Time (12 hr)</label>
                                  <div class="time-12-group">
                                    <select class="edit-start-hr">${buildHourOptions(sParts.hr)}</select>
                                    <select class="edit-start-min">${buildMinOptions(sParts.min)}</select>
                                    <select class="edit-start-ap">
                                      <option value="AM" ${sParts.ap === 'AM' ? 'selected' : ''}>AM</option>
                                      <option value="PM" ${sParts.ap === 'PM' ? 'selected' : ''}>PM</option>
                                    </select>
                                  </div>
                                </div>
                                <div class="field">
                                  <label>End Time (12 hr)</label>
                                  <div class="time-12-group">
                                    <select class="edit-end-hr">${buildHourOptions(eParts.hr)}</select>
                                    <select class="edit-end-min">${buildMinOptions(eParts.min)}</select>
                                    <select class="edit-end-ap">
                                      <option value="AM" ${eParts.ap === 'AM' ? 'selected' : ''}>AM</option>
                                      <option value="PM" ${eParts.ap === 'PM' ? 'selected' : ''}>PM</option>
                                    </select>
                                  </div>
                                </div>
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
                  <div><strong>Date:</strong> ${escapeHtml(activeShift.shift_date)}</div>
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

    // Up/Down stepper buttons for hours (1-12) and minutes (00, 15, 30, 45)
    container.querySelectorAll('.time-stepper .step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stepper = btn.closest('.time-stepper');
        const part = stepper?.dataset.part;
        const dir = parseInt(btn.dataset.dir, 10);
        const valEl = stepper?.querySelector('.step-value');
        if (!valEl) return;

        if (part === 'hr') {
          let h = parseInt(valEl.textContent, 10) || 12;
          h = ((h - 1 + dir + 12) % 12) + 1;
          valEl.textContent = String(h);
        } else if (part === 'min') {
          const idx = Math.max(0, MINUTE_STEPS.indexOf(valEl.textContent.trim()));
          const nextIdx = (idx + dir + MINUTE_STEPS.length) % MINUTE_STEPS.length;
          valEl.textContent = MINUTE_STEPS[nextIdx];
        }
      });
    });

    // One-tap AM/PM toggle
    container.querySelectorAll('.ampm-toggle .ampm-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.closest('.ampm-toggle');
        group?.querySelectorAll('.ampm-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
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

  window.RosterView = { render };
})();
