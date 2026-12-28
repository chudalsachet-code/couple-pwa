const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
function load(){const store={};global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v};
global.window={DB:{currentHouseholdId:'h',currentPersonName:'Sachet',members:[{display_name:'Sachet'},{display_name:'Sandhya'}]}};
global.document={addEventListener(){}};eval(read('js/life.js'));return window.LifeView;}
test('daily questions deterministic one per category',()=>{const L=load();
assert.deepEqual(L.duelQuestions('daily-2026-12-28'),L.duelQuestions('daily-2026-12-28'));
assert.deepEqual(L.duelQuestions('x').map(i=>L.DUEL_QS[i].cat),['Would You Rather','Know Me','This or That']);});
test('score matches perfect winners',()=>{const L=load();
const g={players:['A','B'],answers:{A:[0,1,0],B:[0,1,0]}};assert.equal(L.duelScore(g).perfect,true);
assert.deepEqual(L.duelScore(g).winners,['A','B']);
const g2={players:['A','B','C'],answers:{A:[0,0,0],B:[0,0,1],C:[1,1,1]}};
assert.equal(L.duelScore(g2).pts.A,20);assert.deepEqual(L.duelScore(g2).winners,['B']);});
test('stats streak level leaderboard derived',()=>{const L=load();const mk=(day,a,b)=>({id:'daily-'+day,day,players:['A','B'],answers:{A:a,B:b}});
const s=L.duelStats([mk('2026-12-27',[0,0,0],[0,0,0]),mk('2026-12-28',[0,0,0],[1,1,1])],'2026-12-28');
assert.equal(s.streak,2);assert.equal(s.wins.A,2);assert.ok(s.level>=1);});
test('merge partner answers sync',()=>{const L=load();
const m=L.mergeDuel({games:[{id:'daily-x',players:['A','B'],answers:{A:[0,0,0]}}],family:['Mum']},
{games:[{id:'daily-x',players:['A','B'],answers:{B:[0,1,0]}}],family:['Dad']});
assert.equal(L.duelDone(m.games[0]),true);assert.deepEqual(m.family.sort(),['Dad','Mum']);});
test('wiring More Fun Today confetti SW v221',()=>{assert.match(read('index.html'),/data-life-open="duel"/);
assert.match(read('js/life.js'),/Daily Duel · play today/);assert.match(read('themes.css'),/duel-confetti/);
assert.match(read('sw.js'),/couple-pwa-v221/);assert.match(read('js/account.js'),/APP_VERSION = 'v221'/);});
