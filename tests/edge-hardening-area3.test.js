'use strict';
// Area 3 (Edge Functions) hardening: Gemini payload sanitization, push
// endpoint allow-list, and source checks that the auth/terminal-state
// fixes stay in place. Deno is not available in CI, so the .ts files are
// checked by source and the shared .mjs helpers are exercised directly.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('gemini proxy drops paid/abusable generation options', async () => {
  const { sanitizeGenerationConfig, sanitizeToolConfig } =
    await import('../supabase/functions/gemini-proxy/validate.mjs');
  assert.deepEqual(
    sanitizeGenerationConfig({ temperature: 0.2, maxOutputTokens: 100000, candidateCount: 8, thinkingConfig: { thinkingBudget: 99999 } }),
    { temperature: 0.2, maxOutputTokens: 4096 });
  assert.deepEqual(sanitizeGenerationConfig(undefined), { temperature: 0.2, maxOutputTokens: 4096 });
  assert.deepEqual(sanitizeToolConfig({ functionCallingConfig: { mode: 'AUTO', allowedFunctionNames: ['x'] } }),
    { functionCallingConfig: { mode: 'AUTO' } });
  assert.deepEqual(sanitizeToolConfig({ functionCallingConfig: { mode: 'BOGUS' } }),
    { functionCallingConfig: { mode: 'AUTO' } });
});

test('gemini proxy only forwards plain function declarations as tools', async () => {
  const { sanitizeTools, sanitizeSystemParts } =
    await import('../supabase/functions/gemini-proxy/validate.mjs');
  assert.equal(sanitizeTools([{ functionDeclarations: [{ name: 'get_roster' }] }]).error, undefined);
  assert.match(sanitizeTools([{ googleSearch: {} }]).error, /Only app functions/);
  assert.match(sanitizeTools([{ urlContext: {} }]).error, /Only app functions/);
  assert.match(sanitizeTools([{ codeExecution: {} }]).error, /Only app functions/);
  assert.match(sanitizeTools([{ functionDeclarations: [{ name: 'bad name!' }] }]).error, /Invalid tools/);
  assert.equal(sanitizeSystemParts({ parts: [{ text: 'hi' }] }).parts.length, 1);
  assert.match(sanitizeSystemParts({ parts: [{ text: 'x'.repeat(40000) }] }).error, /Invalid system/);
  assert.match(sanitizeSystemParts({ parts: [{ inlineData: {} }] }).error, /Invalid system/);
});

test('gemini proxy rejects non-app message parts and image floods', async () => {
  const { checkAttachments } = await import('../supabase/functions/gemini-proxy/validate.mjs');
  const one = (part) => [{ role: 'user', parts: [part] }];
  assert.equal(checkAttachments(one({ text: 'hi' })), '');
  assert.equal(checkAttachments(one({ functionResponse: { name: 'get_roster', response: {} } })), '');
  assert.equal(checkAttachments(one({ fileData: { fileUri: 'https://example.com/x' } })).status, 415);
  assert.equal(checkAttachments(one({ executableCode: { code: 'x' } })).status, 415);
  assert.equal(checkAttachments(one({ inlineData: { mimeType: 'image/png', data: 'not base64!!' } })).status, 413);
  const flood = [{ role: 'user', parts: Array.from({ length: 5 }, () => ({ inlineData: { mimeType: 'image/png', data: 'AA==' } })) }];
  assert.equal(checkAttachments(flood).status, 413);
});

test('gemini proxy blocks suspended/unknown-status accounts and hides upstream errors', () => {
  const source = read('supabase/functions/gemini-proxy/index.ts');
  assert.match(source, /account_access_allowed/);
  assert.match(source, /approval\.status !== "approved"/);
  assert.doesNotMatch(source, /Response\.json\(upstreamData/);
  assert.match(source, /sanitizeGenerationConfig\(body\.generationConfig\)/);
  assert.match(source, /sanitizeTools\(body\.tools\)/);
  // Preserved invariants: hard-coded quotas, dynamic-processor slug in README.
  assert.match(source, /const RATE_LIMIT = 15;/);
  assert.match(source, /p_limit: 6, p_window_seconds: 3600/);
  assert.match(read('supabase/functions/gemini-proxy/README.md'), /dynamic-processor/);
});

test('push workers only POST to known push services', async () => {
  for (const dir of ['send-reminder-push', 'weekly-briefing']) {
    // endpoint.mjs is stubbed; helper is inlined in index.ts for single-file paste deploy.
    const idx = read(`supabase/functions/${dir}/index.ts`);
    const block = idx.match(/\/\/ --- inlined from endpoint\.mjs[^\n]*\n([\s\S]*?)\/\/ --- end inlined endpoint\.mjs ---/)[1];
    const isAllowedPushEndpoint = new Function(`${block}; return isAllowedPushEndpoint;`)();
    assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true, dir);
    assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/abc'), true, dir);
    assert.equal(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true, dir);
    assert.equal(isAllowedPushEndpoint('https://evil.example.com/hook'), false, dir);
    assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false, dir);
    assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com@evil.example.com/'), false, dir);
    assert.equal(isAllowedPushEndpoint('not a url'), false, dir);
    assert.match(read(`supabase/functions/${dir}/index.ts`), /isAllowedPushEndpoint/);
  }
});

test('reminder worker finishes expired/cancelled deliveries instead of reclaiming them', () => {
  const source = read('supabase/functions/send-reminder-push/index.ts');
  assert.match(source, /finishDelivery\(supabase, "reminder_push_deliveries"/);
  assert.match(source, /finishDelivery\(supabase, "household_chat_push_deliveries"/);
  assert.match(source, /if \(readError\) throw readError;/);
  assert.match(source, /stillDeliverable/);
});

test('weekly briefing bounds queries, validates timezone and retries total failure', () => {
  const source = read('supabase/functions/weekly-briefing/index.ts');
  assert.match(source, /Invalid BRIEFING_TIME_ZONE/);
  assert.match(source, /\.lt\("shift_date", weekEnd\)/);
  assert.match(source, /claim\.error\.code !== "23505"/);
  assert.match(source, /weekly_briefing_log"\)\s*\n?\s*\.delete\(\)/);
});

test('briefing ignores a malformed reminder date instead of failing the household', async () => {
  const { buildBriefing } = await import('../supabase/functions/weekly-briefing/briefing.mjs');
  const result = buildBriefing({
    members: [{ user_id: 'u1', display_name: 'A' }],
    shifts: [], shopping: [],
    reminders: [
      { status: 'pending', remind_at: 'not-a-date' },
      { status: 'pending', remind_at: '2026-12-29T00:00:00Z' },
    ],
    recurring: [], rates: {},
  }, { weekStart: '2026-12-28', timeZone: 'Australia/Melbourne', holidays: [] });
  assert.equal(result.reminders, 1);
});

test('account deletion functions cap bodies and do not leak raw DB errors', () => {
  const self = read('supabase/functions/delete-account/index.ts');
  assert.match(self, /MAX_BODY_BYTES/);
  assert.match(self, /KNOWN_ERRORS/);
  assert.doesNotMatch(self, /error: error\.message/);
  const owner = read('supabase/functions/owner-delete-user/index.ts');
  assert.match(owner, /\[0-9a-f\]\{8\}/);
  assert.match(owner, /audit log failed/);
});

test('every edge function is a self-contained single file for Dashboard paste deploy', () => {
  for (const dir of ['gemini-proxy','send-reminder-push','weekly-briefing','delete-account','owner-delete-user']) {
    const src = read(`supabase/functions/${dir}/index.ts`);
    assert.doesNotMatch(src, /from\s+["']\.\//, dir + ' must not import relative files');
  }
});
