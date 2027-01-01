const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v262 morph preserves subnav hub actual pay',()=>{const s=read('js/ui.js');assert.equal((s.match(/\.p1-subnav,\.p1-life-hub,\[data-actual-pay\]/g)||[]).length,2)});
test('v262 life hub below shopping card without duplicates',()=>{const s=read('js/phase1.js');assert.match(s,/card\.after\(hub\)/);assert.doesNotMatch(s,/\['Chores','chores'\]/);assert.doesNotMatch(s,/shopping:\[\['Shop'/ )});
test('v262 date spots next up not duplicated',()=>{assert.match(read('js/life.js'),/spots\.filter\(x=>!nextUp\|\|x\.id!==nextUp\.id\)/)});
test('v262 audit css fixes present',()=>{const s=read('phase1.css');for(const x of ['.p2-week-day{height:auto','.wx[data-weather] .p2-layer','.yr-day.has-entries::after','.shop-row{height:auto','.swipe-shell .reminder-delete','.duel-banner{top:','grid-column:1/-1'])assert.ok(s.includes(x),x)});
test('v262 dashboard loading has no empty widgets',()=>{assert.match(read('js/phase1.js'),/Loading your visuals/)});
