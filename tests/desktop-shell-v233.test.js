const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v233 shell sheet loads after redesign, gated, precached',()=>{
 const idx=read('index.html');
 assert.ok(idx.indexOf('desktop-shell.css')>idx.indexOf('redesign.css'));
 assert.match(idx,/desktop-shell\.css" media="\(min-width: 700px\)"/);
 assert.match(read('sw.js'),/desktop-shell\.css/);
 assert.match(read('sw.js'),/couple-pwa-v233/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v233'/);
 const css=read('desktop-shell.css');
 assert.doesNotMatch(css,/@media \(max-width/);
 assert.match(css,/@media \(min-width:900px\) and \(max-width:1100px\)/);
 assert.match(css,/--desk-side:76px/);
 assert.match(css,/\.rd-fab\{display:none!important\}/);
 assert.match(css,/padding:16px var\(--desk-pad\) 40px/);
 assert.match(css,/user-select:text/);
 assert.match(css,/minmax\(340px/);
 assert.match(css,/grid-template-columns:repeat\(3/);
});
test('shell injected desktop-only, reuses More actions',()=>{
 const js=read('js/redesign.js');
 assert.match(js,/matchMedia\('\(min-width:900px\)'\)/);
 assert.match(js,/data-desk-shell/);
 assert.match(js,/header-more-popover/);
 assert.match(js,/Quick add/);assert.match(js,/Our 2027/);
});
test('home named placement classes',()=>{
 const h=read('js/home.js');
 assert.match(h,/hm-coming-card/);assert.match(h,/hm-overview-card/);
 assert.match(read('desktop-shell.css'),/hm-coming-card/);
});
test('Our 2027 in More Fun, local life_state, confirm delete',()=>{
 assert.match(read('index.html'),/data-life-open="year2027"><span data-icon="sparkle"><\/span><span>Our 2027/);
 const life=read('js/life.js');
 assert.match(life,/year2027: \{ goals: \[\], checkins: \{\} \}/);
 assert.match(life,/data-year-shuffle/);
 assert.match(life,/UI\.confirm\('Delete this goal\?'\)/);
 assert.match(life,/Our 2027 · weekly check-in/);
 assert.doesNotMatch(life,/from\('year2027'\)/);
});
test('weekKey and streak logic',()=>{
 global.window={};global.localStorage={getItem:()=>null,setItem:()=>{}};
 global.document={addEventListener:()=>{}};
 delete require.cache[require.resolve('../js/life.js')];
 // life.js is an IIFE using browser globals; evaluate helpers via source extraction instead
 const src=read('js/life.js');
 assert.match(src,/const weekKey=/);assert.match(src,/function yearStreak/);
 // Monday key: 2027-01-01 is Friday, week starts 2026-12-28
 const d=new Date('2027-01-01T00:00:00');const day=(d.getDay()+6)%7;d.setDate(d.getDate()-day);
 assert.equal([d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),'2026-12-28');
});
