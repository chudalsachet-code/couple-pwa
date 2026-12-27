const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('themes.css','utf8')+fs.readFileSync('styles.css','utf8'),app=fs.readFileSync('js/app.js','utf8');
test('no emoji eye; standard show/hide svg on all password fields',()=>{
  assert.ok(!html.includes('👁'));
  assert.strictEqual((html.match(/data-toggle-password=/g)||[]).length,3);
  assert.ok(html.includes('pw-icon--show')&&html.includes('pw-icon--hide'));
  assert.ok(css.includes('[aria-pressed="true"] .pw-icon--hide'));
});
test('distinct sign in and sign up panels with switch',()=>{
  assert.ok(html.includes('auth-panel--signin')&&html.includes('auth-panel--signup'));
  assert.ok(html.includes('data-auth-switch="signup"')&&html.includes('data-auth-mode="signin"'));
  assert.ok(app.includes('switchAuthMode')&&app.includes('prefers-reduced-motion'));
  for(const id of ['login-form','login-email','login-password','signup-form','signup-display-name','signup-name','signup-email','signup-password','signup-confirm-password','signup-invite-code','login-btn','signup-btn']) assert.ok(html.includes(`id="${id}"`),id);
  assert.ok(html.includes('autocomplete="current-password"')&&html.includes('autocomplete="new-password"'));
});
test('inputs at least 16px, no blur in auth layer',()=>{
  assert.ok(css.includes('input, textarea, select { font-size: max(1rem, 16px); }'));
  const layer=css.slice(css.indexOf('v203: luxurious'));
  assert.ok(!/blur\(/.test(layer));
});
