'use strict'; const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path'); const test=require('node:test');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('pay systematic spacing and equal stats',()=>{const css=read('themes.css');const l=css.slice(css.indexOf('v180: systematic Pay'));
 assert.match(l,/#view-pay \{ display: grid; gap: var\(--gap-section\)/);
 assert.match(l,/pay-hero-stats > div \{[^}]*min-height: calc/);
 assert.match(l,/pay-hero-stats strong \{[^}]*white-space: nowrap/);
 assert.match(l,/pay-person-card \{[^}]*min-height: calc/);
 assert.match(read('js/pay.js'),/class="label"><span class="dot"/);
 assert.match(read('sw.js'),/couple-pwa-v238/);});
