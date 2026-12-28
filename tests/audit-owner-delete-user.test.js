const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('owner delete user clears the records that would block it, after the password check', () => {
  const sql = read('supabase/migrations/20261228190000_owner_delete_user_clears_records.sql');
  const del = sql.indexOf('delete from auth.users where id = p_target');
  for (const line of ['delete from public.reminders where created_by = p_target', 'delete from public.household_expenses where created_by = p_target']) {
    const at = sql.indexOf(line);
    assert.ok(at > sql.indexOf("return 'bad_password'") && at < del, line);
  }
});

test('the confirm prompt says their records are deleted too', () => {
  assert.match(read('js/admin.js'), /including shared bills/);
});

test('life sync table has the same protections as the other household tables', () => {
  assert.match(read('supabase/migrations/20261228180000_life_features.sql'), /create policy account_active_guard on public\.life_state as restrictive/);
});
