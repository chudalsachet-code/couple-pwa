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
      const payer = byName.get(key(row.paid_by));
      if (!split.length || !payer) continue;
      const cents = Math.round(Number(row.amount) * 100);
      const share = Math.floor(cents / split.length);
      split.forEach((id, i) => total.set(id, (total.get(id) || 0) - share - (i < cents - share * split.length ? 1 : 0)));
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
  function nextMonthly(date, dayOfMonth) {
    const [year, month] = date.split('-').map(Number);
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(dayOfMonth, last))).toISOString().slice(0, 10);
  }

  // Money actually spent: not a payment between members, and not a saved payslip check.
  const isSpending = row => !row.is_settlement && row.category !== 'Payslip note';

  window.Settle = Object.freeze({ isSpending, balances, transfers, nextMonthly });
})();
