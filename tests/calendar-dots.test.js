const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const roster=fs.readFileSync('js/roster.js','utf8');
// extract dotColorsFor
const m=roster.match(/function dotColorsFor[\s\S]*?\n  }\n/);assert.ok(m);
const dotColorsFor=eval('('+m[0].replace('function dotColorsFor','function')+')');
const member=n=>({Sachet:'#00f',Sandhya:'#f0f'}[n]);const entry=e=>e.color;
const entries=[{person:'Sachet',company:'Gas',color:'red'},{person:'Sachet',company:'Rose',color:'blue'},{person:'Sandhya',company:'Gas',color:'red'}];
test('everyone: one member dot per person',()=>{assert.deepStrictEqual(dotColorsFor(entries,'All',member,entry),['#00f','#f0f'])});
test('filtered: company colours deduped',()=>{assert.deepStrictEqual(dotColorsFor(entries.filter(e=>e.person==='Sachet'),'Sachet',member,entry),['red','blue'])});
test('wiring monthly yearly legend sw v151',()=>{assert.match(roster,/dotColors\(visibleEntries\)/);assert.match(roster,/dotColors\(dayEntries\)/);assert.match(roster,/personNames\.map\(name => \(\{ name, hex: window\.DB\.memberColor\(name\) \}\)\)/);assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v199/)});
