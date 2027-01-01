const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
/* Specificity (classes/attrs/pseudo-classes, elements) for the simple
   selectors used by sheet rules; :has()/:not() count their argument. */
function spec(sel){
  let b=0,c=0,s=sel.replace(/:has\(([^)]*)\)|:not\(([^)]*)\)/g,(m,a,n)=>{const i=spec(a||n);b+=i[0];c+=i[1];return ''});
  b+=(s.match(/\.[\w-]+|\[[^\]]*\]|:[a-z-]+/g)||[]).length;
  c+=(s.replace(/\.[\w-]+|\[[^\]]*\]|:[a-z-]+(\([^)]*\))?/g,' ').match(/[a-z][\w-]*/g)||[]).length;
  return [b,c];
}
const gt=(a,b)=>a[0]>b[0]||(a[0]===b[0]&&a[1]>b[1]);
test('v253 sheet background shorthand solid, outranks ios/themes competitors',()=>{
  const css=read('phase1.css'),layer=css.slice(css.indexOf('v253 sheet ghost'));
  assert.ok(layer.length>500);
  // One shorthand, final layer --sun-paper (solid hex, alpha 1), !important.
  assert.match(layer,/background:linear-gradient\(var\(--sun-card\),var\(--sun-card\)\),var\(--sun-paper\)!important/);
  assert.match(layer,/opacity:1!important;visibility:visible!important/);
  assert.match(layer,/backdrop-filter:none!important;filter:none!important/);
  // Sheet rule itself (not the scrim rule) has no translucent background.
  const sheetRule=layer.slice(layer.indexOf('html body .tab-view .form-sheet.is-open'),
    layer.indexOf('html body .tab-view .form-sheet.is-open,',layer.indexOf('isolation')));
  assert.doesNotMatch(sheetRule,/rgba|transparent/);
  // Cascade: our selector beats every known competitor for the same box.
  const ours=spec('html body .tab-view.hidden.qa-host .form-sheet.is-open');
  assert.ok(layer.includes('html body .tab-view.hidden.qa-host .form-sheet.is-open,'));
  for(const rival of ['.form-sheet.is-open',':root[data-palette="glass"] .form-sheet',
      '.tab-view.hidden.qa-host .form-sheet.is-open','body.has-sheet .form-sheet.is-open'])
    assert.ok(gt(ours,spec(rival)),`ours ${ours} must beat ${rival} ${spec(rival)}`);
  // phase1.css loads last, so equal-specificity rivals lose on order too.
  const html=read('index.html');
  assert.ok(html.indexOf('phase1.css')>html.indexOf('themes.css'));
  assert.ok(html.indexOf('phase1.css')>html.indexOf('ios.css'));
  // --sun-paper is a solid hex in every palette: computed alpha is 1.
  for(const f of fs.readdirSync('.').filter(f=>f.endsWith('.css')))
    for(const m of read(f).matchAll(/--sun-paper:\s*([^;}]+)/g))
      assert.match(m[1].trim(),/^#[0-9a-f]{3,8}$/i,`${f}: --sun-paper ${m[1]}`);
});
test('v253 qa-host cannot trap/fade sheet, scrim dark uniform, nav aside',()=>{
  const layer=read('phase1.css').slice(read('phase1.css').indexOf('v253 sheet ghost'));
  assert.match(layer,/html body \.tab-view\.hidden\.qa-host\{[^}]*z-index:119!important[^}]*opacity:1!important[^}]*transform:none!important/s);
  assert.match(layer,/qa-host \.form-sheet\.is-open,\s*html body \.tab-view\.hidden\.qa-host \.sheet-scrim\{\s*visibility:visible!important;opacity:1!important/);
  assert.match(layer,/background:rgba\(8,12,16,\.82\)!important/);
  assert.match(layer,/z-index:120!important/);
  assert.match(layer,/z-index:121!important/);
  assert.match(layer,/body:has\(\.form-sheet\.is-open[^)]*\) nav\.bottom-nav\.phase1-nav\{\s*visibility:hidden!important;pointer-events:none!important\}/);
  assert.match(layer,/\.sheet-bar\{touch-action:none;cursor:grab\}/);
});
test('v253 drag-down dismiss form + rd sheets, snap back small pull',()=>{
  const ui=read('js/ui.js'),rd=read('js/redesign.js');
  for(const src of [ui,rd]){
    assert.match(src,/pointerdown/);assert.match(src,/setPointerCapture/);
    assert.match(src,/dy > 90|dy>90/);assert.match(src,/220/); // flick window
    assert.match(src,/translateY\(/);assert.match(src,/snap|reset\(true\)|dragReset\(true\)/);
  }
  assert.match(ui,/bar\.addEventListener\('pointermove'/);
  assert.match(ui,/closest\('button,input,select,textarea,a'\)/); // bar buttons keep taps
  assert.match(rd,/head\.addEventListener\('pointermove'/);
  assert.match(read('sw.js'),/couple-pwa-v253/);
  assert.match(read('js/account.js'),/APP_VERSION = 'v253'/);
});
