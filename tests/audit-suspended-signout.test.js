const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('a saved sign-in is checked with the server before the app opens', () => {
  const db = read('js/db.js');
  const get = db.slice(db.indexOf('async getSession()'), db.indexOf('async signIn('));
  assert.match(get, /sessionStillAllowed\(\)\)\) \{\s*await this\.signOut\(\)/);
});

test('an open app re-checks on return', () => {
  assert.match(read('js/app.js'), /addEventListener\('visibilitychange', leaveIfSignInRevoked\)/);
});
