const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const css=read('desktop-shell.css'),js=read('js/redesign.js');
test('v234 prototype tokens, Patro-light only hexes',()=>{
 assert.match(read('sw.js'),/couple-pwa-v249/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v249'/);
 for(const hex of ['#f7f1e7','#fffdf8','#efe5d5','#e6d9c8','#b3123f'])assert.ok(css.includes(hex),hex);
 assert.match(css,/data-palette="patro"\]:not\(\[data-theme="dark"\]\)/);
 assert.match(css,/--desk-radius:18px/);assert.match(css,/--desk-card-pad:20px/);
 assert.match(css,/--desk-gap:18px/);assert.match(css,/--desk-row:56px/);
 assert.match(css,/Fraunces/);assert.match(css,/Public Sans/);
 assert.match(read('index.html'),/Public\+Sans/);
});
test('geometry: 256 sidebar, 76 rail, 64 header, 1180/24 content',()=>{
 assert.match(css,/--desk-side:256px/);assert.match(css,/--desk-side:76px/);
 assert.match(css,/height:64px;min-height:64px;max-height:64px/);
 assert.match(css,/#header-title\{font-size:21px/);
 assert.match(css,/--desk-max:1180px/);assert.match(css,/\.tab-view[^{]*\{padding:24px\}/);
 assert.match(css,/flex:0 0 46px;min-height:46px/);
 assert.doesNotMatch(css,/@media \(max-width/);
});
test('sidebar: household, badges, expandable groups, footer',()=>{
 for(const s of ['HOUSEHOLD','desk-badge','listRecurring','listReminders',
  "document.createElement('details')",'desk-avatar','desk-robot','Compact','Dark',
  'Search everything','⌘K','Quick add','Our 2027'])assert.ok(js.includes(s),s);
 for(const g of ['Money','Life','Fun','Settings'])assert.ok(js.includes(`['${g}'`),g);
 assert.match(js,/data-theme-toggle/);assert.match(js,/desk_density/);
 assert.doesNotMatch(js,/Design notes/);
});
test('page grids match prototype',()=>{
 assert.match(css,/#view-home \.home-page\{display:grid;grid-template-columns:minmax\(0,1\.5fr\) minmax\(0,1fr\)/);
 assert.match(css,/\.hm-hero\{grid-column:1;background:linear-gradient\(135deg,var\(--desk-accent\)/);
 assert.match(css,/\.rd-safe\{grid-column:2\}/);
 assert.match(css,/\.home-stats\{grid-column:1\/-1;display:grid;grid-template-columns:repeat\(4/);
 assert.match(css,/roster-calendar-layout\{display:grid;\s*grid-template-columns:minmax\(0,1\.35fr\) minmax\(340px/);
 assert.match(css,/cal-grid\{grid-auto-rows:78px\}/);
 assert.match(css,/pay-person-strip\{display:flex/);assert.match(css,/border-radius:999px/);
 assert.match(css,/pay-shift-item\{display:grid/);
 assert.match(css,/#view-expenses:not\(\.hidden\)\{display:grid;grid-template-columns:minmax\(0,1\.5fr\) minmax\(0,\.8fr\)/);
 assert.match(css,/\.money-dash\{grid-column:2/);
 assert.match(css,/#view-reminders:not\(\.hidden\)\{display:grid;grid-template-columns:minmax\(0,1\.5fr\) minmax\(0,1fr\)/);
 assert.match(css,/\.life-sec\{grid-column:2/);
 assert.match(read('js/reminders.js'),/reminder-upcoming/);
 assert.match(css,/#view-shopping \.shopping-items\{grid-template-columns:repeat\(3/);
});
