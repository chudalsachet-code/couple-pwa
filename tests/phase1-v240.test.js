const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v247 shell 4 tabs centre quick add',()=>{
 const html=read('index.html');
 assert.match(html,/phase1-nav/);
 for(const label of ['Today','Roster','Money','Life'])assert.match(html,new RegExp('>'+label+'<'));
 assert.match(html,/data-quick-add/);assert.match(html,/more-avatar/);
 assert.doesNotMatch(html,/data-tab="pay"[^>]*>.*?<span>Pay<\/span>/s);
 assert.match(read('sw.js'),/couple-pwa-v266/);assert.match(read('sw.js'),/phase1\.js/);assert.match(read('sw.js'),/phase1\.css/);
});
test('colour x design x mode independent, teal liquid default',()=>{
 const ui=read('js/ui.js'),css=read('phase1.css');
 for(const c of ['crimson','teal','indigo','amber','rose'])assert.match(ui,new RegExp("id:'"+c+"'"));
 for(const d of ['claymorphism','liquid-glass','glassmorphism','neumorphism','skeuomorphism','spatial-ui'])assert.match(ui,new RegExp(d));
 assert.match(ui,/LEGACY_MAP/);assert.match(ui,/'teal'/);assert.match(ui,/'liquid-glass'/);
 assert.match(ui,/data-color-pick/);assert.match(ui,/data-design-pick/);assert.match(ui,/data-mode-pick/);
 assert.doesNotMatch(css,/backdrop-filter:(?!none)/);
});
test('dashboard widgets visuals filter privacy edit',()=>{
 const js=read('js/phase1.js');
 for(const v of ['kpi','ring','pills','column','horizontal','stacked','donut','line','sparkline','heatmap','table'])assert.match(js,new RegExp(v));
 assert.match(js,/Everyone/);assert.match(js,/Private — only they can see/);
 assert.match(js,/data-p1-dash-edit/);assert.match(js,/couple_pwa_dashboard_/);
 assert.match(js,/Glance/);assert.match(js,/Dashboard/);
 assert.match(js,/p1-life-hub/);assert.match(js,/SHELL=/);
});
test('old routes still navigable',()=>{
 assert.match(read('js/app.js'),/window\.AppNav/);
 assert.match(read('js/redesign.js'),/AppNav/);
});
