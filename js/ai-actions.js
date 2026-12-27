// Buttons the assistant offers under a reply. Nothing is saved until the person taps one, and the
// wording is built here from the values that will be saved, not from text the model chose.
(() => {
  'use strict';

  const TYPES = ['add_shift', 'add_shopping', 'create_reminder', 'split_expense', 'add_expense'];
  const PAYSLIP = 'Payslip note';
  const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const isDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() === +m[3]; };
  const isTime = v => /^([01]?\d|2[0-3]):[0-5]\d$/.test(v);

  // Keeps only complete, well-formed suggestions.
  function normalise(items) {
    const list = [];
    for (const item of Array.isArray(items) ? items : []) {
      const type = item?.type;
      if (!TYPES.includes(type)) continue;
      if (type === 'add_shift') {
        const s = { type, shift_date: clean(item.date || item.shift_date, 10), start_time: clean(item.start_time, 5), end_time: clean(item.end_time, 5), company: clean(item.title || item.company, 80) };
        if (isDate(s.shift_date) && isTime(s.start_time) && isTime(s.end_time) && s.start_time !== s.end_time && s.company) list.push(s);
      } else if (type === 'add_shopping') {
        const names = [...new Set((Array.isArray(item.names) ? item.names : []).map(n => clean(n, 80)).filter(Boolean))].slice(0, 20);
        if (names.length) list.push({ type, names });
      } else if (type === 'create_reminder') {
        const s = { type, title: clean(item.title, 120), remind_at: clean(item.remind_at, 25) };
        if (s.title && !Number.isNaN(Date.parse(s.remind_at)) && Date.parse(s.remind_at) > Date.now()) list.push(s);
      } else {
        const s = { type, description: clean(item.title || item.description, 180), amount: Math.round(Number(item.amount) * 100) / 100, spent_on: clean(item.date || item.spent_on, 10), category: clean(item.category, 40) || 'General' };
        if (s.description && Number.isFinite(s.amount) && s.amount > 0 && s.amount <= 1000000 && s.category !== PAYSLIP) list.push({ ...s, spent_on: isDate(s.spent_on) ? s.spent_on : '' });
      }
    }
    return list.slice(0, 6);
  }

  function label(s, money) {
    if (s.type === 'add_shift') return `Add to roster: ${s.company}, ${s.shift_date} ${s.start_time}–${s.end_time}`;
    if (s.type === 'add_shopping') return `Add to shopping: ${s.names.join(', ')}`;
    if (s.type === 'create_reminder') return `Create reminder: ${s.title}, ${s.remind_at.slice(0, 16).replace('T', ' ')}`;
    return `${s.type === 'split_expense' ? 'Split expense' : 'Add expense'}: ${s.description}, ${money(s.amount)}`;
  }

  // Runs one suggestion through the same helpers the screens use, so the same checks apply.
  async function run(raw, db) {
    const s = normalise([raw])[0];
    if (!s) throw new Error('That suggestion is no longer valid.');
    if (s.type === 'add_shift') { await db.addShift({ ...s, entry_type: 'Shift' }); return 'Added to your roster.'; }
    if (s.type === 'add_shopping') {
      const have = new Set((await db.listShopping()).filter(i => !i.checked).map(i => i.name.trim().toLowerCase()));
      const missing = s.names.filter(n => !have.has(n.toLowerCase()));
      for (const name of missing) await db.addShopping(name);
      return missing.length ? `Added to shopping: ${missing.join(', ')}.` : 'Those are already on the list.';
    }
    if (s.type === 'create_reminder') { await db.saveReminder({ title: s.title, remind_at: s.remind_at, person: db.currentPersonName }); return 'Reminder saved.'; }
    await db.saveExpense({
      description: s.description, amount: s.amount, spent_on: s.spent_on, category: s.category, paid_by: db.currentPersonName,
      split_between: s.type === 'split_expense' ? db.members.map(m => m.user_id) : [db.currentUser?.id].filter(Boolean)
    });
    return s.type === 'split_expense' ? 'Saved and shared equally.' : 'Expense saved.';
  }

  // Rows of [name, roster estimate, payslip, difference]; null where the payslip did not show it.
  function payslipRows(estimate, payslip) {
    const row = (name, mine, theirs) => {
      const value = Number(theirs);
      const known = theirs !== null && theirs !== undefined && theirs !== '' && Number.isFinite(value) && value >= 0;
      return { name, estimate: mine, payslip: known ? value : null, difference: known ? Math.round((value - mine) * 100) / 100 : null };
    };
    return [row('Hours', estimate.total_hours, payslip.payslip_hours), row('Gross pay', estimate.known_gross_estimate, payslip.payslip_gross)];
  }

  window.AIActions = Object.freeze({ TYPES, PAYSLIP, normalise, label, run, payslipRows });
})();
