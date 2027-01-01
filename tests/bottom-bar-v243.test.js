const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v247 phone bottom bar slim floating icon pill',()=>{
 const css=read('phase1.css'),html=read('index.html');
 assert.match(css,/@media\(max-width:899px\)\{[\s\S]*nav\.bottom-nav\.phase1-nav\{[\s\S]*left:0;right:0;bottom:0/);
 assert.match(css,/left:14px;right:14px;bottom:calc\(10px \+ env\(safe-area-inset-bottom,0px\)\);width:auto/);
 assert.match(css,/border-radius:999px/);
 assert.match(css,/\.phase1-nav \.nav-item>span:last-child\{display:none\}/);
 assert.match(css,/nav-quick-plus\{width:56px;height:56px;transform:translateY\(-16px\)/);
 assert.match(css,/nav-item\.active::after/);
 assert.match(css,/env\(safe-area-inset-bottom,0px\)/);
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 for(const label of ['Today','Roster','Money','Life'])assert.match(html,new RegExp(`aria-label="${label}"`));assert.match(html,/aria-label="Quick add"/);
});
test('v247 Ask AI above bar with reserved content space',()=>{
 const css=read('phase1.css');
 assert.match(css,/--p1-nav-h:calc\(73px \+ env\(safe-area-inset-bottom,0px\)\)/);
 assert.match(css,/bottom:calc\(var\(--p1-nav-h\) \+ 12px\)!important;z-index:61!important/);
 assert.match(css,/\.app-shell\{padding-bottom:calc\(var\(--p1-nav-h\) \+ var\(--p1-ai-h\) \+ 28px\)\}/);
 assert.match(css,/body\.has-sheet #ai-widget-root \.ai-widget-launcher/);
 assert.match(read('sw.js'),/couple-pwa-v256/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v256'/);
});
test('v247 Glance each card exactly once, no legacy trailing render',()=>{
 const home=read('js/home.js');
 assert.equal((home.match(/homeCardHtml/g)||[]).length,2); // food + holiday, once each in bentoCards
 assert.equal((home.match(/LifeView\?\.homeHtml/g)||[]).length,1);
 assert.equal((home.match(/overviewHtml\(\)/g)||[]).length,2); // definition + one render
 assert.doesNotMatch(home,/<\/div>\$\{window\.FoodView/);
 assert.match(home,/new Set\(\[\.\.\.bentoPrefs\(\)\.order,\.\.\.BENTO_DEFAULT\]\)/);
 assert.match(home,/reminders once: Essential reminders/);
 assert.doesNotMatch(home,/actions:\['Quick actions'/);
});
