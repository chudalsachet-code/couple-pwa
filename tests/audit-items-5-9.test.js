// Audit items 5-9 (2026-12-26): AI money confirmation gate, supabase/config.toml
// JWT documentation, rollback coverage, Pearl/Onyx grip offset, .temp cleanup.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const sandbox = { window: {} };
vm.runInNewContext(read('js/ai-guard.js'), sandbox);
const guard = sandbox.window.AIGuard;

test('5: every AI money mutation needs confirmation, incl. future tools', () => {
  for (const tool of [
    'add_expense', 'update_expense', 'delete_expense', 'split_expense',
    // Not tools yet — gated by subject the day they are added:
    'settle_up', 'record_settlement', 'add_loan', 'update_loan',
    'record_payment', 'add_loan_repayment', 'mark_bill_paid', 'pay_bill',
    'delete_shift', 'remove_shopping_item'
  ]) assert.equal(guard.needsConfirmation(tool), true, tool);
});

test('5: read-only and non-money tools stay free', () => {
  for (const tool of [
    'get_roster', 'get_earnings', 'get_expense_report', 'list_expenses',
    'list_reminders', 'find_shared_days_off', 'plan_income_goal',
    'suggest_actions', 'compare_payslip', 'get_household_briefing',
    'add_shift', 'add_shifts_batch', 'update_shift', 'add_shopping_items',
    'mark_shopping_item', 'create_reminder', 'add_calendar_event', ''
  ]) assert.equal(guard.needsConfirmation(tool), false, tool);
  // The gate is actually wired into the tool loop.
  assert.match(read('js/ai.js'), /AIGuard\.needsConfirmation\(call\.name\)/);
});

test('6: config.toml documents JWT per function, weekly-briefing only off', () => {
  const cfg = read('supabase/config.toml');
  const sections = {};
  let current = null;
  for (const line of cfg.split('\n')) {
    const head = line.match(/^\[functions\.([\w-]+)\]/);
    if (head) { current = head[1]; sections[current] = null; continue; }
    const jwt = line.match(/^verify_jwt\s*=\s*(true|false)/);
    if (jwt && current) sections[current] = jwt[1] === 'true';
  }
  assert.deepEqual(sections, {
    'gemini-proxy': true,
    'send-reminder-push': true,
    'weekly-briefing': false,
    'delete-account': true,
    'owner-delete-user': true,
    'owner-delete-household': true
  });
  // Every function folder is covered, and nothing else is configured.
  const folders = fs.readdirSync(path.join(root, 'supabase/functions')).sort();
  assert.deepEqual(Object.keys(sections).sort(), folders);
  assert.doesNotMatch(cfg, /^\[(api|auth|db|storage|realtime)\]/m);
  assert.match(cfg, /dynamic-processor/); // folder name != deployed slug
});

test('7: every migration has a rollback file', () => {
  const migrations = fs.readdirSync(path.join(root, 'supabase/migrations'))
    .filter(f => f.endsWith('.sql')).map(f => f.replace(/\.sql$/, ''));
  const rollbacks = new Set(fs.readdirSync(path.join(root, 'supabase/rollback'))
    .filter(f => f.endsWith('.down.sql')).map(f => f.replace(/\.down\.sql$/, '')));
  assert.deepEqual(migrations.filter(m => !rollbacks.has(m)), []);
  // The ten added for this item are marked best-effort / stub in-file.
  for (const name of [
    '20261223090000_secure_household_invites',
    '20261225073320_enforce_suspended_account_access',
    '20261225091725_expense_idempotency_and_household_loans',
    '20261225092015_harden_finance_table_grants',
    '20261225111136_off_day_planner_rate_limit',
    '20261225115814_guard_new_tables_for_suspended_accounts',
    '20261225223504_owner_delete_household_with_records',
    '20261225224551_harden_household_transfer_authorization',
    '20261225224555_index_finance_foreign_keys',
    '20261226033531_recurring_bill_amount_type'
  ]) assert.match(read(`supabase/rollback/${name}.down.sql`), /BEST-EFFORT|STUB|Rollback for/, name);
});

test('8: --bot-nav-top matches the real nav cascade at each breakpoint', () => {
  const css = read('mobile.css');
  // Mobile: 1px border + 6px pad + 56px row (sunlit) + 6px + safe-area.
  assert.match(css, /:root \{ --bot-nav-top: calc\(69px \+ env\(safe-area-inset-bottom, 0px\)\); \}/);
  // Default Patro palette: 52px item + 4px top/bottom margin = 60px row.
  assert.match(css, /:root\[data-palette="patro"\] \{ --bot-nav-top: calc\(73px \+ env\(safe-area-inset-bottom, 0px\)\); \}/);
  // Desktop floating nav: bottom 12px + 70px tall (74px Patro), no safe-area.
  assert.match(css, /@media \(min-width: 760px\) \{[\s\S]*?:root \{ --bot-nav-top: 82px; \}[\s\S]*?:root\[data-palette="patro"\] \{ --bot-nav-top: 86px; \}/);
  // Inputs to that math still hold in the later sheets.
  assert.match(read('sunlit.css'), /\.bottom-nav \.nav-item \{ min-height: 56px;/);
  assert.match(read('themes.css'), /\[data-palette="patro"\] \.bottom-nav a,:root\[data-palette="patro"\] \.bottom-nav button \{\s*border-radius:18px; margin:4px 2px; min-height:52px;/);
  assert.match(read('ios.css'), /padding:6px max\(6px,env\(safe-area-inset-right,0px\)\) calc\(6px \+ env\(safe-area-inset-bottom,0px\)\)/);
  // Pearl and Onyx claws still hang off the variable, not a fixed offset.
  assert.match(css, /\.is-robot1-pearl \.bot-hands \{[\s\S]*?bottom: calc\(var\(--bot-nav-top\) - 10px\);/);
  assert.match(css, /\.is-robot4-onyx \.bot-hands \{[\s\S]*?bottom: calc\(var\(--bot-nav-top\) - 7px\);/);
});

test('9: .gitignore covers supabase/.temp and untrack command is documented', () => {
  assert.match(read('.gitignore'), /^supabase\/\.temp\/$/m);
  assert.match(read('README.md'), /git rm -r --cached supabase\/\.temp/);
});
