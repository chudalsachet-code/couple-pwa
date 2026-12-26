// Restores a "the-roster-export" JSON bundle. It only ever adds missing records, under the signed-in
// account and household; nothing already there is changed. Database rules still apply to every row.
//
// The file is untrusted input (it may have been shared or edited), so every value is
// validated here before it can reach Supabase: bounded amounts, real dates, known
// enums, hex colours, length caps, and section-forced settlement flags. A crafted
// export must not be able to fabricate settlements, attach repayments to other
// loans, or smuggle in negative/huge amounts.
(() => {
  'use strict';
  const FORMAT = 'the-roster-export', VERSION = 1, MAX_ROWS = 3000;
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const MAX_AMOUNT = 1000000;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // In dependency order. `columns` is the allow-list: anything else in the file is ignored.
  const SECTIONS = [
    { key: 'shifts', category: 'shifts', table: 'shifts', label: 'shifts and events', columns: ['shift_date', 'person', 'label', 'company', 'color', 'start_time', 'end_time', 'entry_type'] },
    { key: 'recurring_expenses', category: 'recurring_expenses', table: 'recurring_expenses', label: 'recurring bills', creator: true, columns: ['description', 'category', 'amount', 'paid_by', 'split_between', 'day_of_month', 'next_due', 'billing_cycle', 'is_active', 'covered_amount', 'amount_type', 'last_paid_on', 'anchor_date'] },
    { key: 'expenses', category: 'expenses', table: 'household_expenses', label: 'expenses', creator: true, columns: ['description', 'category', 'amount', 'paid_by', 'spent_on', 'notes', 'split_between', 'is_settlement', 'settled_at', 'recurring_id', 'expense_type', 'idempotency_key'] },
    { key: 'settlements', category: 'settlements', table: 'household_expenses', label: 'settlements', creator: true, columns: ['description', 'category', 'amount', 'paid_by', 'spent_on', 'notes', 'split_between', 'is_settlement', 'expense_type', 'idempotency_key'] },
    { key: 'loans', category: 'loans', table: 'household_loans', label: 'loans', creator: true, columns: ['borrower_name', 'relationship', 'amount', 'lent_on', 'due_on', 'privacy_scope'] },
    { key: 'loan_repayments', category: 'loans', table: 'household_loan_repayments', label: 'loan repayments', creator: true, columns: ['loan_id', 'amount', 'paid_on', 'idempotency_key'] },
    { key: 'shopping', category: 'shopping', table: 'shopping_items', label: 'shopping items', columns: ['name', 'checked'] },
    { key: 'reminders', category: 'reminders', table: 'reminders', creator: true, columns: ['title', 'description', 'remind_at', 'status', 'for_person'] }
  ];

  const damaged = section => new Error(`The ${section.label} in that file are damaged.`);

  function text(section, value, max, required = false) {
    if (value === undefined || value === null) {
      if (required) throw damaged(section);
      return undefined;
    }
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw damaged(section);
    return value;
  }
  function amount(section, value, { required = false, allowZero = false } = {}) {
    if (value === undefined || value === null) {
      if (required) throw damaged(section);
      return undefined;
    }
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof number !== 'number' || !Number.isFinite(number) || number > MAX_AMOUNT || (allowZero ? number < 0 : number <= 0)) throw damaged(section);
    return Math.round(number * 100) / 100;
  }
  function dateOnly(section, value, required = false) {
    if (value === undefined || value === null) {
      if (required) throw damaged(section);
      return undefined;
    }
    const match = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) throw damaged(section);
    const [, y, m, d] = match.map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) throw damaged(section);
    return value;
  }
  function dateTime(section, value, required = false) {
    if (value === undefined || value === null) {
      if (required) throw damaged(section);
      return undefined;
    }
    if (typeof value !== 'string' || value.length > 64 || Number.isNaN(Date.parse(value))) throw damaged(section);
    return value;
  }
  function oneOf(section, value, allowed) {
    if (value === undefined || value === null) return undefined;
    if (!allowed.includes(value)) throw damaged(section);
    return value;
  }
  function bool(section, value) {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'boolean') throw damaged(section);
    return value;
  }
  function uuid(section, value, required = false) {
    if (value === undefined || value === null) {
      if (required) throw damaged(section);
      return undefined;
    }
    if (!UUID.test(String(value))) throw damaged(section);
    return String(value);
  }
  function splitBetween(section, value) {
    if (value === undefined || value === null) return undefined;
    if (!Array.isArray(value) || value.length > 20 || value.some(id => !UUID.test(String(id)))) throw damaged(section);
    return [...new Set(value.map(String))];
  }
  function timeOfDay(section, value) {
    if (value === undefined || value === null || value === '') return value === '' ? '' : undefined;
    if (typeof value !== 'string' || !/^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value.trim())
      && !/^(?:1[0-2]|0?[1-9]):[0-5]\d\s?[AP]M$/i.test(value.trim())) throw damaged(section);
    return value;
  }

  // Validate and normalise one row. Unknown/dangerous values reject the file
  // rather than being silently coerced into money records.
  function cleanRow(section, row) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !UUID.test(String(row.id || ''))) throw damaged(section);
    const clean = { id: String(row.id) };
    const put = (column, value) => { if (value !== undefined) clean[column] = value; };
    switch (section.key) {
      case 'shifts':
        put('shift_date', dateOnly(section, row.shift_date, true));
        put('person', text(section, row.person, 40));
        put('label', text(section, row.label, 120));
        put('company', text(section, row.company, 120));
        if (row.color !== undefined && row.color !== null && row.color !== '') {
          if (!/^#[0-9a-f]{6}$/i.test(String(row.color))) throw damaged(section);
          clean.color = String(row.color).toLowerCase();
        }
        put('start_time', timeOfDay(section, row.start_time));
        put('end_time', timeOfDay(section, row.end_time));
        put('entry_type', text(section, row.entry_type, 40));
        break;
      case 'recurring_expenses':
        put('description', text(section, row.description, 180, true));
        put('category', text(section, row.category, 40));
        put('amount', amount(section, row.amount, { required: true }));
        put('paid_by', text(section, row.paid_by, 40));
        put('split_between', splitBetween(section, row.split_between));
        if (row.day_of_month !== undefined && row.day_of_month !== null) {
          if (!Number.isInteger(row.day_of_month) || row.day_of_month < 1 || row.day_of_month > 31) throw damaged(section);
          clean.day_of_month = row.day_of_month;
        }
        put('next_due', dateOnly(section, row.next_due, true));
        put('billing_cycle', oneOf(section, row.billing_cycle, ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly']));
        put('is_active', bool(section, row.is_active));
        put('covered_amount', amount(section, row.covered_amount, { allowZero: true }));
        put('amount_type', oneOf(section, row.amount_type, ['fixed', 'variable']));
        put('last_paid_on', dateOnly(section, row.last_paid_on));
        put('anchor_date', dateOnly(section, row.anchor_date));
        break;
      case 'expenses':
      case 'settlements':
        put('description', text(section, row.description, 180, true));
        put('category', text(section, row.category, 40));
        put('amount', amount(section, row.amount, { required: true }));
        put('paid_by', text(section, row.paid_by, 40));
        put('spent_on', dateOnly(section, row.spent_on, true));
        put('notes', text(section, row.notes, 1000));
        put('split_between', splitBetween(section, row.split_between));
        // The section decides, never the file: an "expenses" row cannot become
        // a settlement (which would erase a debt), and vice versa.
        clean.is_settlement = section.key === 'settlements';
        if (section.key === 'expenses') {
          put('recurring_id', uuid(section, row.recurring_id));
        }
        put('expense_type', oneOf(section, row.expense_type, ['fixed', 'variable']));
        put('idempotency_key', text(section, row.idempotency_key, 100));
        break;
      case 'loans':
        put('borrower_name', text(section, row.borrower_name, 180, true));
        put('relationship', oneOf(section, row.relationship, ['friend', 'family']));
        put('amount', amount(section, row.amount, { required: true }));
        put('lent_on', dateOnly(section, row.lent_on, true));
        put('due_on', dateOnly(section, row.due_on));
        put('privacy_scope', oneOf(section, row.privacy_scope, ['household', 'private']));
        break;
      case 'loan_repayments':
        put('loan_id', uuid(section, row.loan_id, true));
        put('amount', amount(section, row.amount, { required: true }));
        put('paid_on', dateOnly(section, row.paid_on, true));
        put('idempotency_key', text(section, row.idempotency_key, 100));
        break;
      case 'shopping':
        put('name', text(section, row.name, 180, true));
        put('checked', bool(section, row.checked));
        break;
      case 'reminders':
        put('title', text(section, row.title, 180, true));
        put('description', text(section, row.description, 1000));
        put('remind_at', dateTime(section, row.remind_at, true));
        put('status', oneOf(section, row.status, ['pending', 'sent', 'completed', 'cancelled', 'dismissed']));
        put('for_person', text(section, row.for_person, 40));
        break;
      default:
        throw damaged(section);
    }
    return clean;
  }

  function plan(text, selected) {
    // Cap before parsing so a huge file cannot hang the tab.
    if (typeof text !== 'string' || text.length > MAX_FILE_BYTES) throw new Error('That file is too large to import.');
    let bundle;
    try { bundle = JSON.parse(text); } catch (_) { throw new Error('That file is not valid JSON.'); }
    if (bundle?.format !== FORMAT) throw new Error('That is not an export from this app.');
    if (bundle.version !== VERSION) throw new Error(`This app reads export version ${VERSION}; that file is version ${bundle.version}.`);
    const sections = [];
    let total = 0;
    for (const section of SECTIONS) {
      if (!selected.includes(section.category) || bundle[section.key] === undefined) continue;
      if (!Array.isArray(bundle[section.key])) throw damaged(section);
      total += bundle[section.key].length;
      if (total > MAX_ROWS) throw new Error(`That file has more than ${MAX_ROWS} records. Export fewer categories at a time.`);
      const rows = bundle[section.key].map(row => cleanRow(section, row));
      if (rows.length) sections.push({ ...section, rows });
    }
    return { sections, total };
  }

  const describe = ({ sections }) => sections.map(s => `${s.rows.length} ${s.label}`).join(', ');

  async function run({ sections }) {
    const db = window.DB, client = window.supabaseClient;
    const household_id = await db.requireHousehold();
    await db.loadMembers();
    const members = new Set((db.members || []).map(m => m.user_id));
    const result = { added: 0, duplicates: 0, skipped: [] };
    for (const section of sections) {
      for (const row of section.rows) {
        const found = await client.from(section.table).select('id').eq('household_id', household_id).eq('id', row.id).maybeSingle();
        if (found.error) throw new Error(`Import stopped: ${found.error.message}`);
        if (found.data) { result.duplicates += 1; continue; }
        const skip = reason => result.skipped.push(`${row.description || row.title || row.name || row.shift_date || section.label}: ${reason}`);
        try {
          if (section.key === 'shifts') {
            // Shifts belong to whoever adds them, so another person's must not be re-created as yours.
            if (String(row.person || '').toLowerCase() !== String(db.currentPersonName || '').toLowerCase()) { skip("another person's entry"); continue; }
            await db.addShift(row, { id: row.id, history: false });
          } else {
            // A past pending reminder would send its notification straight away.
            if (section.key === 'reminders' && row.status === 'pending' && !(Date.parse(row.remind_at) > Date.now())) { skip('its time has passed'); continue; }
            // A repayment may only attach to a loan in this household (including
            // one imported earlier in this same run).
            if (section.key === 'loan_repayments') {
              const loan = await client.from('household_loans').select('id').eq('household_id', household_id).eq('id', row.loan_id).maybeSingle();
              if (loan.error || !loan.data) { skip('its loan is not in this household'); continue; }
            }
            const record = { ...row, household_id };
            if (section.creator) record.created_by = db.currentUser.id;
            if (Array.isArray(record.split_between)) {
              record.split_between = record.split_between.filter(id => members.has(id));
              if (!record.split_between.length) record.split_between = null;
            }
            // Drop a recurring link that does not point at this household's bills.
            if (record.recurring_id) {
              const recurring = await client.from('recurring_expenses').select('id').eq('household_id', household_id).eq('id', record.recurring_id).maybeSingle();
              if (recurring.error || !recurring.data) delete record.recurring_id;
            }
            const { error } = await client.from(section.table).insert(record);
            if (error?.code === '23505') { result.duplicates += 1; continue; }
            if (error) throw new Error(error.message);
          }
          result.added += 1;
        } catch (error) { skip(error.message); }
      }
    }
    if (result.added) await db.addHistorySafe(`${db.currentPersonName} imported ${result.added} records from a file`);
    return result;
  }

  window.DataImport = Object.freeze({ plan, describe, run, MAX_FILE_BYTES });
})();
