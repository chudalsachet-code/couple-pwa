'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(read('js/share-route.js'), sandbox);
const parse = query => sandbox.window.ShareRoute.parse(new URLSearchParams(query));

test('shared text goes to shopping unless it mentions a time', () => {
  assert.equal(parse('share=oat+milk').target, 'shopping');
  assert.equal(parse('share=Opal+7am+to+3pm').target, 'roster');
  assert.equal(parse('share=Rose+Lodge+14:00').target, 'roster');
  assert.equal(parse('share=&share_url=https%3A%2F%2Fexample.com').text, 'https://example.com');
  assert.equal(parse('tab=roster'), null);
});

test('manifest offers shortcuts and a share target (no broken screenshot refs)', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.shortcuts.map(s => s.url), ['./?tab=roster&action=add', './?tab=shopping', './?tab=reminders', './?ai=open']);
  assert.equal(manifest.share_target.params.text, 'share');
  assert.equal(manifest.screenshots, undefined);
});
