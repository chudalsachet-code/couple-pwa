// Restores a "the-roster-export" JSON bundle. It only ever adds missing records, under the signed-in
// account and household; nothing already there is changed. Database rules still apply to every row.
(() => {
  'use strict';
  const FORMAT = 'the-roster-export', VERSION = 1, MAX_ROWS = 3000;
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
    { key: 'reminders', category: 'reminders', table: 'reminders', label: 'reminders', creator: true, columns: ['title', 'description', 'remind_at', 'status', 'for_person'] }
  ];

  function plan(text, selected) {
    let bundle;
    try { bundle = JSON.parse(text); } catch (_) { throw new Error('That file is not valid JSON.'); }
    if (bundle?.format !== FORMAT) throw new Error('That is not an export from this app.');
    if (bundle.version !== VERSION) throw new Error(`This app reads export version ${VERSION}; that file is version ${bundle.version}.`);
    const sections = [];
    let total = 0;
    for (const section of SECTIONS) {
      if (!selected.includes(section.category) || bundle[section.key] === undefined) continue;
      if (!Array.isArray(bundle[section.key])) throw new Error(`The ${section.label} in that file are damaged.`);
      const rows = bundle[section.key].map(row => {
        if (!row || typeof row !== 'object' || !UUID.test(String(row.id || ''))) throw new Error(`The ${section.label} in that file are damaged.`);
        const clean = { id: row.id };
        for (const column of section.columns) if (row[column] !== undefined) clean[column] = row[column];
        return clean;
      });
      total += rows.length;
      if (rows.length) sections.push({ ...section, rows });
    }
    if (total > MAX_ROWS) throw new Error(`That file has more than ${MAX_ROWS} records. Export fewer categories at a time.`);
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
            const record = { ...row, household_id };
            if (section.creator) record.created_by = db.currentUser.id;
            if (Array.isArray(record.split_between)) {
              record.split_between = record.split_between.filter(id => members.has(id));
              if (!record.split_between.length) record.split_between = null;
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

  window.DataImport = Object.freeze({ plan, describe, run });
})();
