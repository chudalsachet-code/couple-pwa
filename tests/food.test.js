const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
global.window={};global.document={addEventListener(){}};global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
eval(read('js/food.js'));
test('food estimate local',()=>{
  assert.equal(window.FoodView.estimateLocal('2 roti and dal').kcal,420);
  assert.ok(window.FoodView.estimateLocal('chicken momo').kcal>600);
  assert.equal(window.FoodView.estimateLocal('xyzzy'),null);
  assert.deepEqual(window.FoodView.totals([{kcal:100,protein:5,carbs:10,fat:2},{kcal:50,protein:1,carbs:2,fat:3}]),{kcal:150,protein:6,carbs:12,fat:5});
});
test('food wiring v209',()=>{
  assert.match(read('index.html'),/data-open-food[\s\S]*Food &amp; calories/);
  assert.match(read('index.html'),/js\/food\.js/);
  assert.match(read('js/home.js'),/data-open-food/);assert.match(read('js/home.js'),/homeCardHtml/);
  assert.doesNotMatch(read('js/home.js'),/item\('chat'/);
  assert.match(read('js/food.js'),/capture="environment"/);
  assert.match(read('js/food.js'),/AIClient\.callJson/);
  assert.match(read('js/food.js'),/Log it/);
  assert.match(read('sw.js'),/food\.js/);assert.match(read('sw.js'),/couple-pwa-v260/);
  assert.match(read('supabase/migrations/20261227190000_food_log.sql'),/food_log_own/);
});
