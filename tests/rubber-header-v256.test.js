const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
test('v261 phone shell fixed, tab view is rubber scroller below header above nav',()=>{
 const css=read('phase1.css'),layer=css.slice(css.indexOf('v256 rubber overscroll'));
 assert.match(layer,/@media\(max-width:699px\)/);
 assert.match(layer,/body:has\(>#app-screen:not\(\.hidden\)\)\{[^}]*overflow:hidden;overscroll-behavior:none/);
 assert.match(layer,/#app-screen\.app-shell:not\(\.hidden\)\{[^}]*position:fixed;inset:0;height:100dvh;[^}]*display:flex;flex-direction:column;overflow:hidden/);
 assert.match(layer,/padding-top:var\(--rd-header-h/);
 assert.match(layer,/#app-screen \.tab-view:not\(\.hidden\)\{[^}]*flex:1 1 auto;min-height:0;[^}]*overflow-y:auto;overflow-x:hidden;[^}]*overscroll-behavior-y:auto;overscroll-behavior-x:none/);
 assert.match(layer,/padding-bottom:calc\(var\(--p1-nav-h,64px\) \+ var\(--p1-ai-h,40px\) \+ 24px\)/);
 // header + nav fixed opaque, family background, no black gap
 assert.match(layer,/>header\.app-header\{[^}]*position:fixed;top:0;[^}]*z-index:45;opacity:1;[^}]*background:linear-gradient\(180deg,var\(--sun-card\),var\(--sun-paper\)\)!important/);
 assert.match(layer,/nav\.bottom-nav\.phase1-nav\{[^}]*position:fixed;z-index:60;transform:none;transition:none;opacity:1/);
 assert.match(layer,/background:radial-gradient\([^}]*var\(--sun-paper\)/);
 assert.doesNotMatch(layer,/background:[^;}]*#000/);
 // phase1.css loads last so layer wins cascade
 const idx=read('index.html');assert.ok(idx.indexOf('phase1.css')>idx.indexOf('redesign.css'));
});
test('v261 PageScroll reads/writes inner scroller on phone, document on desktop',()=>{
 const ui=read('js/ui.js'),src=ui.slice(ui.indexOf('window.PageScroll'),ui.indexOf('// No pinch zoom'));
 const view={scrollTop:321,scrollHeight:2000,clientHeight:700,scrollTo(o){this.scrollTop=o.top}};
 const run=(phone,hidden=false)=>{
  const sandbox={window:{scrollY:99,scrollTo(o){this.scrollY=o.top}},
   matchMedia:()=>({matches:phone}),innerHeight:800,
   document:{getElementById:()=>({classList:{contains:()=>hidden}}),
    querySelector:()=>view,documentElement:{scrollHeight:3000},body:{scrollHeight:3000}}};
  sandbox.window.PageScroll=undefined;vm.createContext(sandbox);
  vm.runInContext(src.replace('window.PageScroll','window.PageScroll'),sandbox);
  return sandbox.window.PageScroll;};
 let ps=run(true);assert.equal(ps.y(),321);assert.equal(ps.maxY(),1300);
 ps.to(0);assert.equal(view.scrollTop,0);
 ps=run(false);assert.equal(ps.scroller(),null);assert.equal(ps.y(),99);assert.equal(ps.maxY(),2200);
 ps=run(true,true);assert.equal(ps.scroller(),null);
 // all page-position callers routed through helper
 for(const f of ['js/app.js','js/redesign.js'])assert.doesNotMatch(read(f),/window\.scrollY|window\.scrollTo/,f);
 assert.match(read('js/app.js'),/PageScroll\.to\(0/);
 assert.match(read('js/redesign.js'),/document\.addEventListener\('scroll',onScroll,\{passive:true,capture:true\}\)/);
});
test('v261 version pins',()=>{assert.match(read('sw.js'),/couple-pwa-v261/);assert.match(read('js/account.js'),/APP_VERSION = 'v261'/);});
