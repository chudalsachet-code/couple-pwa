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

test('manifest offers shortcuts, a share target and screenshot slots', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.deepEqual(manifest.shortcuts.map(s => s.url), ['./?tab=roster&action=add', './?tab=shopping', './?tab=reminders', './?ai=open']);
  assert.equal(manifest.share_target.params.text, 'share');
  assert.equal(manifest.screenshots, undefined);
  assert.equal(manifest.orientation, undefined, 'installed apps should not be locked to portrait on tablets/desktops');
  for (const icon of manifest.icons) {
    assert.equal(fs.existsSync(path.join(__dirname, '..', icon.src)), true, icon.src + ' must exist');
  }
  for (const shortcut of manifest.shortcuts) {
    for (const icon of shortcut.icons || []) {
      assert.equal(fs.existsSync(path.join(__dirname, '..', icon.src)), true, icon.src + ' must exist');
    }
  }
});
