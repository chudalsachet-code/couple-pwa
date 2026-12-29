const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
test('legacy own birthday deletable',()=>{const db=fs.readFileSync('js/db.js','utf8');assert.match(db,/shift\.person.*currentPersonName/s);assert.doesNotMatch(db,/delete\(\)\s*\.eq\('id', shift\.id\)\.eq\('owner_id'/);assert.match(fs.readFileSync('sw.js','utf8'),/v231/)});
