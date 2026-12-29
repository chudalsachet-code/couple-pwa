const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('event and birthday symbols on calendar cells',()=>{
 const js=read('js/roster.js'),css=read('themes.css');
 assert.match(js,/function symbolsFor/); assert.match(js,/entry_type === 'Birthday'[\s\S]*slice\(5\)/); assert.match(js,/birthdayCache\.set\.has\(md\)/);
 assert.match(js,/cal-symbols/); assert.match(js,/yr-symbols/);
 assert.match(js,/🎂 Birthday/); assert.match(js,/🎉 Event/);
 assert.match(css,/\.cal-symbols \{ position: absolute/);
});
