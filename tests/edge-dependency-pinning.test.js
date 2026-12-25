'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

for (const functionName of ['send-reminder-push', 'weekly-briefing']) {
  test(`${functionName} pins its Edge Function runtime dependencies`, () => {
    const source = read(`supabase/functions/${functionName}/index.ts`);
    assert.match(source, /npm:@portable\/web-push@0\.2\.0/);
    assert.match(source, /npm:@supabase\/supabase-js@2\.95\.0/);
    assert.doesNotMatch(source, /npm:@portable\/web-push@latest/);
    assert.doesNotMatch(source, /npm:@supabase\/supabase-js@2["']/);
  });
}
