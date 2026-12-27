// Who owes whom, worked out from each expense's "shared with" list. All sums are in cents.
(() => {
  'use strict';
  const key = name => String(name || '').trim().toLowerCase();

  // Expenses without a list (including everything recorded before this feature) are not shared.
  // A settlement is an expense paid by the person who owed, shared with only the person they paid.
  function balances(rows, members) {
    const total = new Map(members.map(m => [m.user_id, 0]));
    const byName = new Map(members.map(m => [key(m.display_name), m.user_id]));
    for (const row of rows) {
      const split = Array.isArray(row.split_between) ? [...new Set(row.split_between)].sort() : [];
      // paid_by_id is authoritative when present (renames and shared names
      // cannot mis-attribute it); older rows fall back to the payer name.
      const payer = (row.paid_by_id && total.has(row.paid_by_id))
        ? row.paid_by_id : byName.get(key(row.paid_by));
      if (!split.length || !payer) continue;
      const amount = Number(row.amount);
      // Skip (don't silently mis-split) rows with invalid amounts or split
      // members who are no longer in the household.
      if (!Number.isFinite(amount) || amount < 0) continue;
      if (split.some(id => !total.has(id))) continue;
      const cents = Math.round(amount * 100);
      const share = Math.floor(cents / split.length);
      const remainder = cents - share * split.length;
      split.forEach((id, i) => total.set(id, total.get(id) - share - (i < remainder ? 1 : 0)));
      total.set(payer, total.get(payer) + cents);
    }
    return total;
  }

  // The fewest sensible payments that bring everyone back to zero.
  function transfers(total) {
    const owed = [...total].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).map(x => [...x]);
    const owing = [...total].filter(([, c]) => c < 0).sort((a, b) => a[1] - b[1]).map(([id, c]) => [id, -c]);
    const list = [];
    for (let i = 0, j = 0; i < owing.length && j < owed.length;) {
      const cents = Math.min(owing[i][1], owed[j][1]);
      list.push({ from: owing[i][0], to: owed[j][0], cents });
      owing[i][1] -= cents; owed[j][1] -= cents;
      if (!owing[i][1]) i += 1;
      if (!owed[j][1]) j += 1;
    }
    return list;
  }

  // The same day next month, or that month's last day when it is shorter.
  const isRealDate = (date) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() === +m[3]; };
  function nextMonthly(date, dayOfMonth) {
    if (!isRealDate(date)) return date;
    dayOfMonth = Math.min(31, Math.max(1, Number(dayOfMonth) || 1));
    const [year, month] = date.split('-').map(Number);
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(dayOfMonth, last))).toISOString().slice(0, 10);
  }

  // Advance a recurring bill by its selected cycle using calendar-safe UTC arithmetic.
  function nextRecurring(date, cycle = 'monthly', dayOfMonth) {
    if (!isRealDate(date)) return date;
    const [year, month, day] = String(date).split('-').map(Number);
    const base = new Date(Date.UTC(year, month - 1, day));
    if (cycle === 'daily') base.setUTCDate(base.getUTCDate() + 1);
    else if (cycle === 'weekly') base.setUTCDate(base.getUTCDate() + 7);
    else if (cycle === 'fortnightly') base.setUTCDate(base.getUTCDate() + 14);
    else {
      const months = cycle === 'quarterly' ? 3 : cycle === 'yearly' ? 12 : 1;
      const wantedDay = Math.min(31, Math.max(1, Number(dayOfMonth) || day));
      const targetMonth = base.getUTCMonth() + months;
      const last = new Date(Date.UTC(base.getUTCFullYear(), targetMonth + 1, 0)).getUTCDate();
      base.setUTCDate(1);
      base.setUTCMonth(targetMonth);
      base.setUTCDate(Math.min(wantedDay, last));
    }
    return base.toISOString().slice(0, 10);
  }

  function dueSummary(items, today, horizonDays = 30) {
    const end = new Date(today + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + horizonDays);
    const endDate = end.toISOString().slice(0, 10);
    const upcoming = (items || []).filter(x => x.is_active !== false && isRealDate(x.next_due) && x.next_due <= endDate && !(isInstallment(x) && installmentInfo(x).complete))
      .sort((a,b) => String(a.next_due).localeCompare(String(b.next_due)));
    const centsOf = v => { const n = Number(v || 0); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
    const dueCents = x => isInstallment(x) ? installmentInfo(x).nextAmountCents : centsOf(x.amount);
    const total = upcoming.reduce((n,x) => n + dueCents(x), 0);
    const covered = upcoming.reduce((n,x) => n + Math.min(dueCents(x), centsOf(x.covered_amount)), 0);
    return { upcoming, totalCents: total, coveredCents: covered, neededCents: Math.max(0, total - covered), progress: total ? Math.min(100, Math.round(covered / total * 100)) : 0, endDate };
  }

  // "Today" / "Tomorrow" / "In N days" / "Overdue [N days]" for a due date.
  function relativeLabel(date, today) {
    if (!isRealDate(date) || !isRealDate(today)) return '';
    const days = Math.round((new Date(date + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
    return days < 0 ? (days === -1 ? 'Overdue 1 day' : `Overdue ${-days} days`)
      : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  }

  function daysUntil(date, today) {
    if (!isRealDate(date) || !isRealDate(today)) return null;
    return Math.round((new Date(date + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
  }
  // 'is-overdue' | 'is-due-soon' (due within 3 days) | ''
  function urgency(date, today) {
    const days = daysUntil(date, today);
    return days === null ? '' : days < 0 ? 'is-overdue' : days <= 3 ? 'is-due-soon' : '';
  }
  function dueSoonCount(items, today) {
    return billsDashboard(items, today).due3.count;
  }

  // Bills dashboard: every active, unfinished payment in date order, the
  // soonest one, and what falls due in the next 7 / 30 days (overdue
  // included — it is due now). Installments count their next payment,
  // which may be smaller than the usual amount on the last one.
  function billsDashboard(items, today) {
    const centsOf = v => { const n = Number(v || 0); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
    const payments = (items || [])
      .filter(x => x && x.is_active !== false && isRealDate(x.next_due))
      .map(bill => {
        const inst = isInstallment(bill);
        const info = inst ? installmentInfo(bill, today) : null;
        return { bill, type: inst ? 'installment' : 'regular', info,
          date: bill.next_due, relative: relativeLabel(bill.next_due, today), days: daysUntil(bill.next_due, today), urgency: urgency(bill.next_due, today),
          cents: inst ? info.nextAmountCents : centsOf(bill.amount) };
      })
      .filter(p => p.cents > 0 && !(p.info && p.info.complete))
      .sort((a, b) => a.date.localeCompare(b.date)
        || String(a.bill.description || '').localeCompare(String(b.bill.description || '')));
    const within = days => {
      const end = new Date(today + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + days);
      const endDate = end.toISOString().slice(0, 10);
      const list = payments.filter(p => p.date <= endDate);
      return { count: list.length, cents: list.reduce((n, p) => n + p.cents, 0) };
    };
    return { payments, next: payments[0] || null, upcoming: payments.slice(0, 5),
      due3: within(3), due7: within(7), due30: within(30) };
  }

  function categorySymbol(category) {
    const value = String(category || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const known = [
      [/rent|housing|lease/, '⌂'], [/electric|power/, 'ϟ'], [/sim|mobile|phone/, '▣'], [/wi fi|wifi|internet|broadband/, '◉'],
      [/grocer|food|supermarket/, '▤'], [/shop|retail/, '◇'], [/transport|fuel|petrol|travel/, '↗'], [/health|medical|pharmacy/, '＋'],
      [/restaurant|eating out|cafe|coffee/, '◒'], [/water|utility/, '≈'], [/gas/, '♨'], [/insurance/, '盾'], [/subscription|streaming/, '▷']
    ];
    const match = known.find(([pattern]) => pattern.test(value));
    if (match) return match[1];
    const fallback = ['◈','◇','○','▣','⌑','⌁','△','⊙'];
    let hash = 0; for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return fallback[hash % fallback.length];
  }


  // ---- Installments: a recurring bill with a finish line ----
  // amount = each payment; total_amount = whole plan; payments_made counts
  // payments already done. Last payment may be smaller than the usual amount.
  const centsOf = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
  function advanceRecurring(date, cycle, steps, dayOfMonth) {
    let out = date;
    const n = Math.max(0, Math.floor(Number(steps) || 0));
    for (let i = 0; i < n; i++) out = nextRecurring(out, cycle, dayOfMonth);
    return out;
  }
  function installmentInfo(item, today) {
    const eachCents = centsOf(item?.amount);
    const totalCents = centsOf(item?.total_amount);
    if (!eachCents || !totalCents) return null;
    const paymentsTotal = Math.max(1, Math.floor(Number(item.payments_total) || Math.ceil(totalCents / eachCents)));
    const paymentsMade = Math.min(paymentsTotal, Math.max(0, Math.floor(Number(item.payments_made) || 0)));
    const paidCents = Math.min(totalCents, paymentsMade * eachCents);
    const remainingCents = Math.max(0, totalCents - paidCents);
    const paymentsLeft = Math.max(0, paymentsTotal - paymentsMade);
    const complete = paymentsLeft === 0 || remainingCents === 0;
    const nextAmountCents = complete ? 0 : Math.min(eachCents, remainingCents);
    const cycle = item.billing_cycle || 'monthly';
    const finishDate = !complete && isRealDate(item.next_due)
      ? advanceRecurring(item.next_due, cycle, paymentsLeft - 1, item.day_of_month) : (item.next_due || '');
    let relative = '';
    if (!complete && isRealDate(item.next_due) && isRealDate(today)) {
      const days = Math.round((new Date(item.next_due + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
      relative = days < 0 ? (days === -1 ? 'Overdue 1 day' : `Overdue ${-days} days`)
        : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
    }
    return { eachCents, totalCents, paymentsTotal, paymentsMade, paymentsLeft,
      paidCents, remainingCents, nextAmountCents, complete, finishDate, relative,
      progress: Math.min(100, Math.round(paidCents / totalCents * 100)) };
  }
  const isInstallment = item => item?.kind === 'installment' && Boolean(installmentInfo(item));

  // Money actually spent: not a payment between members, and not a saved payslip check.
  const isSpending = row => !row.is_settlement && row.category !== 'Payslip note';

  window.Settle = Object.freeze({ isSpending, balances, transfers, nextMonthly, nextRecurring, advanceRecurring, installmentInfo, isInstallment, dueSummary, billsDashboard, relativeLabel, daysUntil, urgency, dueSoonCount, categorySymbol });
})();
