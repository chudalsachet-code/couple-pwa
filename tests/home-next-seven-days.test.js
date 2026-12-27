import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Home schedule is a rolling today-plus-six-days window", async () => {
  const source = await readFile(new URL("../js/home.js", import.meta.url), "utf8");
  assert.match(source, /const nextSevenDays = Array\.from\(\{ length: 7 \}, \(_, i\) => plusDays\(today, i\)\)/);
  assert.match(source, /s\.shift_date >= nextSevenDays\[0\] && s\.shift_date <= nextSevenDays\[6\]/);
  assert.match(source, /<h2>My next 7 days<\/h2>/);
  assert.doesNotMatch(source, /const monday = plusDays\(today/);
  assert.doesNotMatch(source, /<h2>My week<\/h2>/);
});

test("Home schedule summary labels the rolling seven-day period", async () => {
  const source = await readFile(new URL("../js/home.js", import.meta.url), "utf8");
  assert.match(source, /aria-label="Next seven days"/);
  assert.match(source, /Hours · 7 days/);
  assert.match(source, /Est\. pay/);
  assert.doesNotMatch(source, /YOUR ROLLING SCHEDULE/);
});

test("Home schedule has responsive premium styling and reduced-motion support", async () => {
  const css = await readFile(new URL("../ui-refresh.css", import.meta.url), "utf8");
  assert.match(css, /\.hm-next7-card/);
  assert.match(css, /\.hm-next7-card \.hm-day\.is-today/);
  assert.match(css, /@media\(max-width:380px\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});
