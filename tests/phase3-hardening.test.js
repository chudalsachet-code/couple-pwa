const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('service worker copies the response before the page reads it and revalidates app code', () => {
  const sw = fs.readFileSync('sw.js', 'utf8');
  assert.match(sw, /const copy = response\.clone\(\);[^\n]*\n\s*return caches\.open/);
  assert.match(sw, /cache: 'no-cache'/);
});

test('an open page is offered a reload when a new worker takes over', () => {
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /if \(hadController && !reloadAfterUpdate\) showPwaUpdate\(null, true\)/);
});

test('error reports are scrubbed of personal data', () => {
  const account = fs.readFileSync('js/account.js', 'utf8');
  const source = account.slice(account.indexOf('const scrub = '), account.indexOf('function reportError('));
  const scrub = vm.runInNewContext(`${source}; scrub`);
  const out = scrub('pat@example.com eyJab.cd.ef https://x.test/a?token=abc Key (name)=(Pat Lee) 0412345678');
  for (const secret of ['pat@example.com', 'eyJab', 'token=abc', 'Pat Lee', '0412345678']) assert.ok(!out.includes(secret), secret);
  assert.equal(scrub("Cannot read properties of undefined (reading 'x')"), "Cannot read properties of undefined (reading 'x')");
});
