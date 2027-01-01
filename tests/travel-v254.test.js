const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
function loadRoster(){const s={window:{},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},console};
 vm.createContext(s);vm.runInContext(read('js/roster.js'),s);return s.window.RosterView}
test('v254 travel segment Feb1-15 start mid end, across months',()=>{
 const {travelSegment}=loadRoster();const t={id:'a',start:'2027-02-01',end:'2027-02-15'};
 assert.equal(travelSegment(t,'2027-01-31'),'');
 assert.equal(travelSegment(t,'2027-02-01'),'start');
 assert.equal(travelSegment(t,'2027-02-08'),'mid');
 assert.equal(travelSegment(t,'2027-02-15'),'end');
 assert.equal(travelSegment(t,'2027-02-16'),'');
 const x={id:'b',start:'2027-01-30',end:'2027-02-02'};
 assert.equal(travelSegment(x,'2027-02-01'),'mid');
 assert.equal(travelSegment({start:'2027-02-01',end:'2027-02-01'},'2027-02-01'),'single');
});
test('v254 travel lanes overlap separate, edit rules creator/traveller',()=>{
 const {travelLanes,travelCanEdit}=loadRoster();
 const l=travelLanes([{id:'a',start:'2027-02-01',end:'2027-02-15'},{id:'b',start:'2027-02-03',end:'2027-02-05'},{id:'c',start:'2027-02-16',end:'2027-02-20'}]);
 assert.equal(l.map(x=>x.lane).join(','),'0,1,0');
 const t={person:'Sandhya',createdBy:'Sachet'};
 assert.equal(travelCanEdit(t,'Sachet'),true);
 assert.equal(travelCanEdit(t,'Sandhya'),true);
 assert.equal(travelCanEdit(t,'Other'),false);
});
test('v254 travel form, life sync, quick add, overlay no cell growth',()=>{
 const r=read('js/roster.js'),life=read('js/life.js'),css=read('phase1.css');
 assert.match(r,/id="travel-person"/);assert.match(r,/id="travel-destination"/);
 assert.match(r,/Depart/);assert.match(r,/Return/);assert.match(r,/submitTravel/);
 assert.match(r,/data-travel-edit/);assert.match(r,/data-travel-del/);
 assert.match(r,/UI\.confirm\(`Delete/);
 assert.match(life,/travels: \[\]/);assert.match(life,/'actualPay','travels'/);
 assert.match(read('js/redesign.js'),/✈ Travel.*openTravel/);
 const block=css.slice(css.indexOf('v254 travel range'),css.indexOf('v255 swipe-down'));
 assert.match(block,/\.travel-line\{position:absolute/);
 assert.match(block,/border-top:2px dotted/);
 assert.match(block,/\.travel-line\.is-start\{left:50%\}/);
 assert.match(block,/\.travel-line\.is-end\{right:50%\}/);
 assert.doesNotMatch(block,/min-height|height:\d+px.*cal-day|padding/);
 assert.match(read('sw.js'),/couple-pwa-v265/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v265'/);
});
