'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('historical push setup scripts do not undo the hardened invoker RPCs', () => {
  for (const file of ['REGISTER_PUSH_DEVICE.sql', 'UPDATE_PUSH_TOGGLE.sql']) {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'setup', file), 'utf8');
    assert.match(sql, /SECURITY INVOKER/i, file);
    assert.match(sql, /SET search_paths*=s*''/i, file);
    assert.match(sql, /\(select auth\.uid\(\)\)/i, file);
    assert.doesNotMatch(sql, /SECURITY DEFINER|SET search_path\s*=\s*public/i, file);
  }
});
