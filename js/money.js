// Money in, money out: pure calculations for the income + savings
// dashboard. All sums in cents. Income is entered per fortnight;
// a week counts half a fortnight,
// a month counts 26/12 fortnights and a year counts 26.
(() => {
  'use strict';
  const DAY = 86400000;
  const isRealDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() === +m[3]; };
  const toMs = d => new Date(d + 'T00:00:00Z').getTime();
  const toStr = ms => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => toStr(toMs(d) + n * DAY);
  const centsOf = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };

  // Current period containing `today`. Fortnight runs in 14-day blocks
  // from the user's pay-day anchor (any past or future pay day works).
  function periodRange(period, today, anchor) {
    if (!isRealDate(today)) return null;
    if (period === 'month') {
      const [y, m] = today.split('-').map(Number);
      const start = `${y}-${String(m).padStart(2, '0')}-01`;
      const end = toStr(Date.UTC(y, m, 0));
      return { start, end, prevStart: toStr(Date.UTC(y, m - 2, 1)), prevEnd: addDays(start, -1) };
    }
    if (period === 'year') {
      const y = Number(today.slice(0, 4));
      return { start: `${y}-01-01`, end: `${y}-12-31`, prevStart: `${y - 1}-01-01`, prevEnd: `${y - 1}-12-31` };
    }
    const days = period === 'week' ? 7 : 14;
    const base = isRealDate(anchor) ? anchor : today;
    const blocks = Math.floor((toMs(today) - toMs(base)) / (days * DAY));
    const start = addDays(base, blocks * days);
    return { start, end: addDays(start, days - 1), prevStart: addDays(start, -days), prevEnd: addDays(start, -1) };
  }

  const incomeCents = (fortnightlyCents, period) =>
    Math.round(Math.max(0, fortnightlyCents || 0) * (period === 'year' ? 26 : period === 'month' ? 26 / 12 : period === 'week' ? 0.5 : 1));

  // One person's share of a row, same maths as Settle.balances: split
  // equally between split_between (remainder cents to the first names),
  // otherwise the payer carries it all.
  function shares(row, members, pre) {
    const cents = Math.round(Number(row.amount) * 100);
    // Member lookup maps are built once per summarize(), not per row.
    const ids = pre?.ids || new Set(members.map(m => m.user_id));
    const byName = pre?.byName || new Map(members.map(m => [String(m.display_name || '').trim().toLowerCase(), m.user_id]));
    const payer = (row.paid_by_id && ids.has(row.paid_by_id)) ? row.paid_by_id
      : byName.get(String(row.paid_by || '').trim().toLowerCase());
    const split = Array.isArray(row.split_between) ? [...new Set(row.split_between)].sort() : [];
    const out = new Map();
    if (split.length && split.every(id => ids.has(id))) {
      const share = Math.floor(cents / split.length);
      const remainder = cents - share * split.length;
      split.forEach((id, i) => out.set(id, share + (i < remainder ? 1 : 0)));
    } else if (payer) out.set(payer, cents);
    return out;
  }

  // rows: paid expenses (settlements/payslip notes already filtered out).
  // incomes: [{ user_id, amount (per fortnight), anchor_date }]
  // kindOf(row): 'regular' | 'everyday' | 'installment'
  function summarize({ rows = [], members = [], incomes = [], actualPays = [], period = 'fortnight', today, anchor, kindOf }) {
    const range = periodRange(period, today, anchor);
    if (!range) return null;
    const inRange = (r, a, b) => isRealDate(r.spent_on) && r.spent_on >= a && r.spent_on <= b && r.spent_on <= today && centsOf(r.amount) > 0;
    const current = rows.filter(r => inRange(r, range.start, range.end));
    const previous = rows.filter(r => inRange(r, range.prevStart, range.prevEnd));
    const spentOf = list => list.reduce((n, r) => n + centsOf(r.amount), 0);

    const incomeByUser = new Map(incomes.filter(i => i && i.user_id)
      .map(i => [i.user_id, incomeCents(centsOf(i.amount), period)]));
    // v249 actual pay in period replaces estimate per person.
    const actualByUser=new Map();
    (actualPays||[]).filter(x=>x&&x.date>=range.start&&x.date<=range.end&&x.date<=today&&centsOf(x.amount)>0)
      .forEach(x=>{const id=x.user_id||members.find(m=>String(m.display_name||'').toLowerCase()===String(x.person||'').toLowerCase())?.user_id;
        if(id)actualByUser.set(id,(actualByUser.get(id)||0)+centsOf(x.amount))});
    actualByUser.forEach((c,id)=>incomeByUser.set(id,c));
    const incomeSource=actualByUser.size?'Actual':'Estimate';
    const income = [...incomeByUser.values()].reduce((n, c) => n + c, 0);
    const spent = spentOf(current);
    const prevSpent = spentOf(previous);
    const saved = income - spent;

    const byCategory = new Map();
    const byKind = { regular: 0, everyday: 0, installment: 0 };
    const shareByUser = new Map(members.map(m => [m.user_id, 0]));
    const memberMaps = { ids: new Set(members.map(m => m.user_id)),
      byName: new Map(members.map(m => [String(m.display_name || '').trim().toLowerCase(), m.user_id])) };
    for (const r of current) {
      const cents = centsOf(r.amount);
      const cat = String(r.category || 'General').trim() || 'General';
      byCategory.set(cat, (byCategory.get(cat) || 0) + cents);
      const kind = kindOf ? kindOf(r) : (r.recurring_id ? 'regular' : 'everyday');
      if (kind in byKind) byKind[kind] += cents;
      for (const [id, c] of shares(r, members, memberMaps)) shareByUser.set(id, (shareByUser.get(id) || 0) + c);
    }
    const categories = [...byCategory].map(([name, cents]) => ({ name, cents, pct: spent ? Math.round(cents / spent * 100) : 0 }))
      .sort((a, b) => b.cents - a.cents);
    const top = categories.slice(0, 6);
    if (categories.length > 6) {
      const rest = categories.slice(6).reduce((n, c) => n + c.cents, 0);
      top.push({ name: 'Other', cents: rest, pct: spent ? Math.round(rest / spent * 100) : 0 });
    }
    const people = members.map(m => {
      const inc = incomeByUser.get(m.user_id) || 0;
      const share = shareByUser.get(m.user_id) || 0;
      return { user_id: m.user_id, name: m.display_name || 'Member', incomeCents: inc,
        spentCents: share, savedCents: inc - share,
        rate: inc ? Math.round((inc - share) / inc * 100) : null };
    });
    const totalDays = Math.round((toMs(range.end) - toMs(range.start)) / DAY) + 1;
    const daysElapsed = Math.min(totalDays, Math.max(1, Math.round((toMs(today) - toMs(range.start)) / DAY) + 1));
    return { period, ...range, incomeCents: income, spentCents: spent, savedCents: saved,
      rate: income ? Math.round(saved / income * 100) : null,
      spentPct: income ? Math.min(100, Math.round(spent / income * 100)) : 0,
      prevSpentCents: prevSpent, spentDeltaCents: spent - prevSpent,
      incomeSource, actualIncomeCents:[...actualByUser.values()].reduce((n,c)=>n+c,0), prevSavedCents: income - prevSpent, categories: top, byKind, people,
      totalDays, daysElapsed, hasIncome: income > 0 };
  }

  window.Money = Object.freeze({ periodRange, incomeCents, shares, summarize, isRealDate });
})();
