import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

 test("repository Gemini proxy retains deployed off-day planner and intent quota", async () => {
  const source = await readFile(new URL("../supabase/functions/gemini-proxy/index.ts", import.meta.url), "utf8");
  assert.match(source, /body\.mode === "off-day-planner"/);
  assert.match(source, /consume_ai_proxy_intent_rate_limit/);
  assert.match(source, /p_limit: 6, p_window_seconds: 3600/);
});

test("weekly briefing dependencies match deployed pinned versions", async () => {
  const source = await readFile(new URL("../supabase/functions/weekly-briefing/index.ts", import.meta.url), "utf8");
  assert.match(source, /@portable\/web-push@0\.2\.0/);
  assert.match(source, /@supabase\/supabase-js@2\.95\.0/);
  assert.doesNotMatch(source, /@portable\/web-push@latest|@supabase\/supabase-js@2"/);
});
