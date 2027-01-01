const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const css=fs.readFileSync('material-themes.css','utf8');
test('v247 Today bento spans full home grid, no half-width clipping',()=>{
 assert.match(css,/#view-home \.home-page>\.bento-grid[\s\S]*?grid-column:1\/-1/);
 assert.match(css,/\.bento-grid\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(css,/@media\(max-width:699px\)\{\.bento-grid\{grid-template-columns:minmax\(0,1fr\)\}\}/);
 assert.match(css,/\.hm-due-row\{grid-template-columns:40px minmax\(0,1fr\) minmax\(0,auto\)/);
 assert.match(css,/\.hm-due-paid\{white-space:nowrap/);
 assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v257/);
});
