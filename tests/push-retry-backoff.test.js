import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { retryDelaySeconds } from "../supabase/functions/send-reminder-push/retry.mjs";

 test("push retries use bounded exponential backoff", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(retryDelaySeconds), [30, 60, 120, 240, null]);
  assert.equal(retryDelaySeconds(0), null);
  assert.equal(retryDelaySeconds(1.5), null);
});

test("database claim functions only reclaim failed deliveries after next_attempt_at", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261226044407_push_retry_backoff.sql", import.meta.url), "utf8");
  assert.equal((sql.match(/next_attempt_at IS NULL OR d\.next_attempt_at <= statement_timestamp\(\)/g) || []).length, 2);
  assert.match(sql, /d\.attempts < 5/);
  assert.match(sql, /FOR UPDATE OF d SKIP LOCKED/);
});

test("both push workers schedule retries and clear retry timestamps on success", async () => {
  const source = await readFile(new URL("../supabase/functions/send-reminder-push/index.ts", import.meta.url), "utf8");
  assert.equal((source.match(/retryDelaySeconds\(job\.attempts\)/g) || []).length, 2);
  assert.ok((source.match(/next_attempt_at: null/g) || []).length >= 4);
  assert.match(source, /@portable\/web-push@0\.2\.0/);
  assert.match(source, /@supabase\/supabase-js@2\.95\.0/);
});
