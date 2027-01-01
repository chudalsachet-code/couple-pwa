const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
test('delete click does not bubble to edit, scroll optimized',()=>{
 const home=fs.readFileSync('js/home.js','utf8'),css=fs.readFileSync('themes.css','utf8');
 assert.match(home,/closest\('\[data-home-delete-upcoming\]/);assert.match(home,/stopPropagation/);
 assert.doesNotMatch(css,/content-visibility:\s*auto/);assert.doesNotMatch(css,/contain-intrinsic-size/);assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v259/);
});
