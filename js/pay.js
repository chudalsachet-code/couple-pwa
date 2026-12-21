(() => {
  const AU_PUBLIC_HOLIDAYS = new Set([
    '2026-01-01', '2026-01-26', '2026-03-09', '2026-04-03', '2026-04-04', '2026-04-05',
    '2026-04-06', '2026-04-25', '2026-06-08', '2026-09-25', '2026-11-03', '2026-12-25',
    '2026-12-26', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-08', '2027-03-26',
    '2027-03-27', '2027-03-28', '2027-03-29', '2027-04-25', '2027-04-26', '2027-06-14',
    '2027-11-02', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28'
  ]);

  const state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    filterPerson: 'Both', // 'Both' | 'Sachet' | 'Sandhya'
    taxMode: 'gross', // 'gross' | 'net'
    shifts: []
  };

  function getDayType(dateStr) {
    if (AU_PUBLIC_HOLIDAYS.has(dateStr)) return 'holiday';
    const d = new Date(`${dateStr}T00:00:00`);
    const day = d.getDay();
    return day === 0 || day === 6 ? 'weekend' : 'weekday';
  }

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

  function parseToMinutes(timeStr) {
    if (!timeStr) return null;
    const m12 = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10) % 12;
      if (m12[3].toUpperCase() === 'PM') h += 12;
      return h * 60 + parseInt(m12[2], 10);
    }
    const m24 = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})$/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    return null;
  }

  function calcDurationHours(startStr, endStr) {
    const start = parseToMinutes(startStr);
    const end = parseToMinutes(endStr);
    if (start === null || end === null) return 0;
    let diff = end - start;
    if (diff <= 0) diff += 24 * 60;
    return diff / 60;
  }

  function buildWeeklyBarChart(shifts) {
    const weeks = [
      { label: 'W1', full: 'Days 1–7', total: 0, sachet: 0, sandhya: 0 },
      { label: 'W2', full: 'Days 8–14', total: 0, sachet: 0, sandhya: 0 },
      { label: 'W3', full: 'Days 15–21', total: 0, sachet: 0, sandhya: 0 },
      { label: 'W4', full: 'Days 22–28', total: 0, sachet: 0, sandhya: 0 },
      { label: 'W5', full: 'Days 29–31', total: 0, sachet: 0, sandhya: 0 }
    ];

    for (const s of shifts) {
      const day = parseInt((s.shift_date || '').slice(8, 10), 10) || 1;
      const idx = Math.min(4, Math.floor((day - 1) / 7));
      weeks[idx].total += s._displayPay;
      if (s.person === 'Sandhya') weeks[idx].sandhya += s._displayPay;
      else weeks[idx].sachet += s._displayPay;
    }

    const maxVal = Math.max(...weeks.map((w) => w.total), 100);
    return `
      <div class="pay-chart-bars">
        ${weeks
        .map((w) => {
          const pct = Math.max(0, Math.round((w.total / maxVal) * 100));
          const sPct = w.total > 0 ? Math.round((w.sachet / w.total) * 100) : 0;
          const sdPct = w.total > 0 ? 100 - sPct : 0;
          return `
              <div class="pay-bar-col" title="${w.full}: ${fmtMoney(w.total)}">
                <span class="pay-bar-val">${w.total > 0 ? '$' + Math.round(w.total) : '$0'}</span>
                <div class="pay-bar-track">
                  <div class="pay-bar-fill" style="height:${pct}%;">
                    ${w.sandhya > 0 ? `<div class="pay-bar-seg sandhya" style="height:${sdPct}%"></div>` : ''}
                    ${w.sachet > 0 ? `<div class="pay-bar-seg sachet" style="height:${sPct}%"></div>` : ''}
                  </div>
                </div>
                <span class="pay-bar-label">${w.label}</span>
              </div>
            `;
        })
        .join('')}
      </div>
      <div class="pay-chart-legend">
        <span><i class="dot" style="background:#2563eb"></i>Sachet</span>
        <span><i class="dot" style="background:#db2777"></i>Sandhya</span>
      </div>
    `;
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

  async function render() {
    const container = document.getElementById('view-pay');
    if (!container) return;

    state.shifts = await window.DB.listShifts();
    const monthPrefix = `${state.year}-${String(state.month + 1).padStart(2, '0')}`;
    const monthLabel = new Date(state.year, state.month, 1).toLocaleString('en-AU', {
      month: 'long',
      year: 'numeric'
    });
    const taxPct = window.DB.getTaxPercent ? window.DB.getTaxPercent() : 0;
    const taxFactor = state.taxMode === 'net' ? (1 - taxPct / 100) : 1;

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

    const allCompanies = Array.from(companyMap.values()).sort((a, b) => a.name.localeCompare(b.name));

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
          _displayPay: gross * taxFactor
        };
      })
      .sort((a, b) => (b.shift_date || '').localeCompare(a.shift_date || ''));

    const monthShifts = monthShiftsAll.filter(
      (s) => state.filterPerson === 'Both' || s.person === state.filterPerson
    );

    const totalPay = monthShifts.reduce((sum, s) => sum + s._displayPay, 0);
    const totalHours = monthShifts.reduce((sum, s) => sum + s._hours, 0);
    const sachetPay = monthShiftsAll.filter((s) => s.person === 'Sachet').reduce((sum, s) => sum + s._displayPay, 0);
    const sandhyaPay = monthShiftsAll.filter((s) => s.person === 'Sandhya').reduce((sum, s) => sum + s._displayPay, 0);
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

    container.innerHTML = `
      <div class="pay-hero-card">
        <div class="pay-hero-top">
          <div>
            <div class="pay-hero-label">Estimated ${state.taxMode === 'net' ? 'After-Tax (Net)' : 'Before-Tax (Gross)'} Pay · ${escapeHtml(monthLabel)}</div>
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

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:8px;">
            <label for="pay-tax-input" style="font-size:0.85rem;font-weight:700;">Tax Deduction (%)</label>
            <input id="pay-tax-input" type="number" step="0.1" min="0" max="100" inputmode="decimal" value="${taxPct}" style="width:82px;min-height:36px;padding:6px 8px;" />
          </div>
          <div class="segmented" role="tablist" aria-label="Tax display mode">
            <button type="button" class="seg-btn ${state.taxMode === 'gross' ? 'active' : ''}" data-tax-mode="gross">Without Tax</button>
            <button type="button" class="seg-btn ${state.taxMode === 'net' ? 'active' : ''}" data-tax-mode="net">With Tax</button>
          </div>
        </div>
      </div>

      <div class="pay-person-strip">
        <button type="button" class="pay-person-card ${state.filterPerson === 'Sachet' ? 'is-active' : ''}" data-pay-filter="Sachet">
          <span class="dot" style="background:#2563eb"></span>
          <div>
            <div class="label">Sachet</div>
            <div class="val">${fmtMoney(sachetPay)}</div>
          </div>
        </button>
        <button type="button" class="pay-person-card ${state.filterPerson === 'Sandhya' ? 'is-active' : ''}" data-pay-filter="Sandhya">
          <span class="dot" style="background:#db2777"></span>
          <div>
            <div class="label">Sandhya</div>
            <div class="val">${fmtMoney(sandhyaPay)}</div>
          </div>
        </button>
        <button type="button" class="pay-person-card ${state.filterPerson === 'Both' ? 'is-active' : ''}" data-pay-filter="Both">
          <div>
            <div class="label">Combined</div>
            <div class="val">${fmtMoney(sachetPay + sandhyaPay)}</div>
          </div>
        </button>
      </div>

      <div class="card">
        <h3 class="pay-card-title">Weekly Earnings Breakdown</h3>
        ${buildWeeklyBarChart(monthShifts)}
      </div>

      <div class="card">
        <h3 class="pay-card-title">Earnings by Company</h3>
        ${buildCompanyBreakdown(companyStats, totalPay)}
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h3 class="pay-card-title" style="margin:0;">Company Hourly Rates</h3>
          <span class="pay-saved-badge">Saved Forever</span>
        </div>
        <p class="pay-card-sub">Set Weekday, Weekend, and Public Holiday rates per company — saved automatically on change.</p>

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
                      </div>
                    `;
          })
          .join('')
        : '<p class="pay-empty">Add a shift in Roster or add a company below to set its hourly rate.</p>'
      }
        </div>

             <form id="pay-add-company-form" class="pay-add-rate-form" novalidate>
        <input id="pay-new-company" type="text" placeholder="New company name (optional)" />
        <input id="pay-new-rate" type="number" step="0.01" min="0" inputmode="decimal" placeholder="$/hr" />
        <button type="submit" class="btn-primary">Save</button>
      </form>

      </div>

      <div class="card">
        <h3 class="pay-card-title">Shift Pay Details (${monthLabel})</h3>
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
                          <strong>${escapeHtml(s.shift_date)} · ${escapeHtml(s.person || 'Sachet')} · ${dayBadge}</strong>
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
      </div>
    `;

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

    container.querySelectorAll('[data-tax-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.taxMode = btn.dataset.taxMode;
        render();
      });
    });

    container.querySelector('#pay-tax-input')?.addEventListener('change', async (e) => {
      try { await window.DB.setTaxPercent(e.target.value); await render(); } catch (err) { alert(err.message || 'Could not sync tax setting.'); }
    });

    container.querySelectorAll('.pay-rate-input').forEach((input) => {
      input.addEventListener('change', async () => {
        const company = input.dataset.company || '';
        const dayType = input.dataset.daytype || 'weekday';
        try { await window.DB.setPayRate(company, { [dayType]: input.value }); await render(); } catch (err) { alert(err.message || 'Could not sync pay rate.'); }
      });
    });

    container.querySelector('#pay-add-company-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = container.querySelector('#pay-new-company')?.value.trim();
      const rate = container.querySelector('#pay-new-rate')?.value;
      if (!name) return;
      try { await window.DB.setPayRate(name, rate); await render(); } catch (err) { alert(err.message || 'Could not sync pay rate.'); }
    });
  }

  window.PayView = { render };
})();
