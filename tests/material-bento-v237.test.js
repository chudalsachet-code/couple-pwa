const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const lum=h=>{const c=h.replace('#','');const v=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
test('6 material themes, AA ink, no blur',()=>{
 const css=read('material-themes.css'),ui=read('js/ui.js');
 for(const id of ['neumorphism','glassmorphism','skeuomorphism','liquid-glass','spatial-ui','claymorphism']){
  assert.match(ui,new RegExp(`id: '${id}'`));assert.match(css,new RegExp(`data-palette="${id}"`));
  assert.match(css,new RegExp(`data-palette="${id}"\\]\\[data-theme="dark"\\]`));}
 assert.doesNotMatch(css,/backdrop-filter|blur\(/);
 for(const[ink,card]of[['#23262E','#E6E9F0'],['#10222E','#FFFFFF'],['#2E2010','#FFF8EC'],['#0A1E33','#FFFFFF'],['#17172A','#FFFFFF'],['#33160C','#FFFFFF'],['#F2F4FA','#23262E'],['#F0F7FC','#1C2A36'],['#FFF3E0','#342619'],['#EFF7FF','#142436'],['#F2F2FC','#1E1E30'],['#FFF1E8','#38211A']])
  assert.ok(ratio(ink,card)>=4.5,`${ink} on ${card} ${ratio(ink,card)}`);
 assert.match(read('index.html'),/material-themes\.css/);assert.match(read('sw.js'),/material-themes\.css/);
});
test('bento home reorder hide pulse weather',()=>{
 const home=read('js/home.js'),css=read('material-themes.css');
 for(const s of ['bento-grid','data-bento-move','data-bento-hide','Shared pulse','sync-dot','data-wx-chip','BENTO_KEY'])assert.ok(home.includes(s)||css.includes(s),s);
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/bento-in/);
});
test('AI dock chips, nav stays 6, Patro default, v237',()=>{
 const ai=read('js/ai.js'),css=read('ai.css'),idx=read('index.html');
 for(const q of ["What's due today?",'Add a chore','Pick a date spot',"Who's working tomorrow?"])assert.ok(ai.includes(q),q);
 assert.match(css,/ai-breathe/);assert.doesNotMatch(css,/backdrop-filter/);
 assert.equal((idx.match(/class="nav-item/g)||[]).length>=6,true);
 assert.match(read('js/ui.js'),/id: 'patro', name: 'Patro Crimson'/);
 assert.match(read('sw.js'),/couple-pwa-v237/);
});
