const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('optional new tables block anonymous, TRUNCATE and suspended-account access', () => {
  for (const [file, table] of [
    ['supabase/migrations/20261227180000_member_income.sql', 'member_income'],
    ['supabase/migrations/20261227190000_food_log.sql', 'food_log'],
  ]) {
    const sql = read(file);
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from public, anon;`));
    assert.match(sql, new RegExp(`revoke truncate, references, trigger on public\\.${table} from authenticated;`));
    assert.match(sql, new RegExp(`create policy account_active_guard on public\\.${table} as restrictive`));
  }
});
