'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const sb={window:{APP_CONFIG:{}},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},console};
vm.runInNewContext(read('js/pay-utils.js'),sb);vm.runInNewContext(read('js/db.js'),sb);
const {DB,PayUtils}=sb.window;
test('same company keeps own colour, normalized variants excluded',()=>{
 assert.equal(DB.companyColorConflict('#2563eb','Rose Lodge',[{name:'rose  lodge 🏠',hex:'#2563eb'}]),null);
 assert.equal(DB.companyColorConflict('#2563eb','Rose-Lodge',[{name:'ROSE LODGE',hex:'#1d4ed8'}]),null);
 assert.ok(DB.companyColorConflict('#2563eb','Rose Lodge',[{name:'Opal',hex:'#2563eb'}]));
});
test('double shift same day non-overlap allowed, overlap warned',()=>{
 const a={person:'Sachet',entry_type:'Shift',shift_date:'2027-01-19',start_time:'7:00 AM',end_time:'2:00 PM'};
 assert.equal(PayUtils.findOverlaps([a,{...a,start_time:'3:00 PM',end_time:'8:00 PM'}]).length,0);
 assert.equal(PayUtils.findOverlaps([a,{...a,start_time:'1:00 PM',end_time:'8:00 PM'}]).length,1);
});
test('clash only work shifts, tile visible, fab hidden, v234',()=>{
 const r=read('js/roster.js'),css=read('redesign.css');
 assert.match(r,/Existing company \(pill selected/);assert.match(read('js/db.js'),/work-shift companies only/);assert.match(r,/<span>\$\{t\.value\}<\/span>/);
 assert.match(css,/v231 double shift/);assert.match(css,/body:has\(\.form-sheet\.is-open[^)]*\) \.rd-fab\{visibility:hidden/);
 assert.match(read('sw.js'),/couple-pwa-v256/);assert.match(read('js/account.js'),/APP_VERSION = 'v256'/);
});
