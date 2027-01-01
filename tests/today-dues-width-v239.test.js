const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync('material-themes.css','utf8');
const home=fs.readFileSync('js/home.js','utf8');
const premium=fs.readFileSync('js/premium.js','utf8');
const shell=fs.readFileSync('desktop-shell.css','utf8');
test('v247 dues section is covered full-width below pairing width',()=>{
 assert.match(home,/bills:\['Bills & dues',duesHtml\(today\),false\]/);
 assert.match(home,/class="hm-card hm-dues-card"/);
 assert.match(css,/#view-home \.bento-card>\.hm-dues-card\{width:100%/);
 assert.match(css,/@media\(max-width:1099px\)\{[\s\S]*?\.bento-card,\.bento-card--half,\.bento-card--wide\{grid-column:1\/-1/);
 assert.match(css,/@media\(min-width:1100px\)\{[\s\S]*?\.bento-card--half\{grid-column:auto\}/);
});
test('v247 every Today direct child and premium slot spans full width',()=>{
 assert.match(css,/#view-home \.home-page>\*\{grid-column:1\/-1;min-width:0;width:100%/);
 assert.match(css,/#view-home \.home-page>\[data-rd-home\]>section\{grid-column:1\/-1/);
 assert.match(premium,/slot\.parentElement !== page/);
 assert.match(premium,/hero\.after\(slot\)/);
 assert.doesNotMatch(premium,/actions\.after\(slot\)/);
});
test('v247 due rows cannot collide or clip Mark paid',()=>{
 assert.match(css,/\.hm-dues-totals\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)\}/);
 assert.match(css,/\.hm-due-row\{grid-template-columns:40px minmax\(0,1fr\) minmax\(0,auto\)/);
 assert.match(css,/\.hm-due-paid\{justify-self:end;width:auto;max-width:100%;overflow:visible/);
 assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v257/);
 assert.match(fs.readFileSync('js/account.js','utf8'),/APP_VERSION = 'v257'/);
});

test('v247 desktop-shell cascade cannot re-half Today at 900-1099',()=>{
 assert.match(shell,/@media \(min-width:900px\) and \(max-width:1099px\)\{[\s\S]*?#view-home \.home-page\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(shell,/#view-home \.home-page>\[data-rd-home\]\{display:grid/);
 assert.match(shell,/#view-home \.bento-card\{grid-column:1\/-1/);
});
