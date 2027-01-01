const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v261 Company + BS toggles inside weather card, calendar clean',()=>{
 const r=read('js/roster.js'),css=read('phase1.css');
 const wx=r.slice(r.indexOf('function renderWeatherCard'),r.indexOf('function closeDatePopover'));
 assert.match(wx,/wx-off[\s\S]*\$\{layersHtml\(\)\}/,'weather off still hosts toggles');
 assert.match(wx,/wx-empty[\s\S]*wx-empty-main[\s\S]*\$\{layersHtml\(\)\}/,'empty/loading weather hosts toggles');
 assert.match(wx,/wx-days[\s\S]*\$\{layersHtml\(\)\}\s*<\/section>/,'full weather: toggles at card bottom');
 assert.match(r,/function layersHtml\(\)/);
 assert.match(r,/p2-layers wx-layers/);
 assert.match(r,/data-p2-layer="company"[^>]*state\.showCompany \? ' checked'/);
 assert.match(r,/data-p2-layer="bs"[^>]*state\.showBs \? ' checked'/);
 assert.doesNotMatch(r,/cal-view-bar'\)\?\.insertAdjacentHTML\('afterend', layersHtml/);
 assert.doesNotMatch(r,/\$\{layersHtml\(\)\}\s*<div class="r-slot" data-slot="calendar">/);
 assert.match(r,/querySelectorAll\('\[data-p2="layers"\]'\)[\s\S]*closest\('\[data-slot="weather"\]'\)[\s\S]*el\.remove\(\)/,'cached calendar row migrated out');
 assert.match(r,/'data-p2-layer'\]\.find/,'focus restored after weather repaint');
 assert.match(css,/v261 calendar layers inside weather card/);
 assert.match(css,/#view-roster \.wx \.p2-layers\.wx-layers\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:8px;\s*width:auto;max-width:none/);
 assert.doesNotMatch(css.slice(css.indexOf('v261 calendar layers')),/calc\(100% - 1(12|28)px\)/,'no Ask AI reserve needed inside weather');
 assert.match(read('sw.js'),/couple-pwa-v261/);assert.match(read('js/account.js'),/APP_VERSION = 'v261'/);});
test('v261 toggles still persist via existing layer handlers',()=>{
 const r=read('js/roster.js');
 assert.match(r,/matches\('\[data-p2-layer\]'\)\) setLayer\(e\.target\.dataset\.p2Layer, e\.target\.checked\)/);
 assert.match(r,/localStorage\.setItem\('roster_layer_company'/);
 assert.match(r,/localStorage\.setItem\('roster_show_bs'/);
 assert.match(r,/querySelectorAll\('\[data-slot="weather"\] \[data-p2-layer\]'\)/);});
