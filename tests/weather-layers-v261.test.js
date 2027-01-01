const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v265 Company + BS toggles inside calendar menu, not weather card',()=>{
 const r=read('js/roster.js'),css=read('phase1.css');
 const wx=r.slice(r.indexOf('function renderWeatherCard'),r.indexOf('function closeDatePopover'));
 assert.doesNotMatch(wx,/layersHtml\(\)/,'weather card hosts no toggles in any state');
 assert.match(wx,/if \(!state\.weatherEnabled\) return '';/,'weather off = no card');
 assert.match(r,/function layersHtml\(\)/);
 assert.match(r,/p2-layers cal-menu-layers/);
 assert.doesNotMatch(r,/wx-layers/);
 assert.match(r,/data-p2-layer="company"[^>]*state\.showCompany \? ' checked'/);
 assert.match(r,/data-p2-layer="bs"[^>]*state\.showBs \? ' checked'/);
 // fresh shell: menu order Weather toggle, layers, Export, Import
 assert.match(r,/id="weather-toggle"[\s\S]*?\$\{layersHtml\(\)\}[\s\S]*?data-ics-export[\s\S]*?data-ics-import/);
 // cached shell migration: drop rows outside menu, insert once after Weather
 assert.match(r,/querySelectorAll\('\[data-p2="layers"\]'\)[\s\S]*closest\('\.cal-menu-list'\)[\s\S]*el\.remove\(\)/);
 assert.match(r,/menuList\.querySelector\('\[data-p2="layers"\]'\)[\s\S]*weatherBtn\.insertAdjacentHTML\('afterend', layersHtml\(\)\)/);
 assert.match(css,/v263 calendar layers inside the ⋯ menu/);
 assert.match(css,/#view-roster \.cal-menu-list \.p2-layers\.cal-menu-layers\{display:grid;grid-template-columns:1fr/);
 assert.match(read('sw.js'),/couple-pwa-v266/);assert.match(read('js/account.js'),/APP_VERSION = 'v266'/);});
test('v265 toggles still work and persist via existing layer handlers',()=>{
 const r=read('js/roster.js');
 assert.match(r,/matches\('\[data-p2-layer\]'\)\) setLayer\(e\.target\.dataset\.p2Layer, e\.target\.checked\)/);
 assert.match(r,/localStorage\.setItem\('roster_layer_company'/);
 assert.match(r,/localStorage\.setItem\('roster_show_bs'/);
 assert.match(r,/querySelectorAll\('\[data-p2-layer\]'\)\.forEach\(input => \{\s*input\.checked = input\.dataset\.p2Layer === 'company'/,'renderCalendar re-syncs menu toggles');});
