const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const read=p=>fs.readFileSync(p,'utf8');
test('household overview labels/date inputs/buttons/rows, SW v142',()=>{
 const css=read('themes.css'),home=read('js/home.js');
 assert.match(read('sw.js'),/couple-pwa-v148/);
 assert.match(css,/\.hm-toggle small\{color:var\(--sun-ink\)/);
 assert.match(css,/\.hm-filters label\{color:var\(--sun-ink\)/);
 assert.match(css,/\.hm-filters input,\.home-page \.hm-filters select\{\s*height:48px/);
 assert.match(css,/-webkit-text-fill-color:var\(--sun-ink\)/);
 assert.match(css,/\[data-theme="dark"\] input\[type="date"\][\s\S]*?color-scheme:dark/);
 assert.match(home,/hm-date\$\{state\.from \? '' : ' is-empty'\}/);
 assert.match(home,/placeholder="Any date"/);
 assert.match(home,/classList\.toggle\('is-empty', !el\.value\)/);
 assert.match(css,/\.hm-tools\{display:grid;grid-template-columns:1fr 1fr/);
 assert.match(css,/\.hm-export>summary\{[\s\S]*?height:44px/);
 assert.match(css,/\.hm-export>summary::-webkit-details-marker\{display:none\}/);
 assert.match(css,/\.hm-row\{grid-template-columns:68px minmax\(0,1fr\);\s*min-height:64px;padding:12px/);
});
