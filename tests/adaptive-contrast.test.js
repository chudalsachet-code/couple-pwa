const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('Adaptive Contrast palette in picker, Patro default',()=>{
 assert.match(read('js/ui.js'),/id: 'contrast', name: 'Adaptive Contrast'/);
 assert.match(read('js/ui.js'),/PALETTES = \[\s*\n\s*\{ id: 'patro'/);
});
test('contrast-color with fallback first, company exact',()=>{
 const css=read('themes.css');const layer=css.slice(css.indexOf('v174: Adaptive Contrast'));
 assert.match(layer,/color: #FFFFFF; color: contrast-color\(var\(--block\)\)/);
 assert.doesNotMatch(layer,/#FFD60A/);
 assert.match(layer,/--hero-bg:linear-gradient\(145deg,#5B21B6,#2E1065\)/);
 assert.match(layer,/--hero-bg:linear-gradient\(145deg,#3B1470,#1B0B33\)/);
 assert.match(layer,/\.hm-next \{\s*\n\s*background: var\(--hero-panel\) !important; color: #FFFFFF !important;/);
 assert.match(layer,/\.hm-next-countdown \{\s*\n\s*background: rgba\(255,255,255,\.16\) !important; color: #FFFFFF !important;/);
 assert.match(layer,/color: #FFFFFF; color: contrast-color\(var\(--sun-terra-fill\)\)/);
 assert.match(layer,/background: var\(--company\) !important;\s*\n\s*color: var\(--on-company\) !important; color: contrast-color\(var\(--company\)\) !important;/);
 assert.match(layer,/\[data-palette="contrast"\]\[data-theme="dark"\]/);
});
test('SW v243',()=>{assert.match(read('sw.js'),/couple-pwa-v243/);assert.match(read('js/account.js'),/APP_VERSION = 'v243'/);});
