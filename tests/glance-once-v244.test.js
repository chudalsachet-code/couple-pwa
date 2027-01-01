const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
// Minimal DOM shim: just enough for dedupeGlance selectors/order.
class N{constructor(cls='',data={}){this.cls=new Set(cls.split(' ').filter(Boolean));this.dataset=data;this.children=[];this.parent=null}
 append(...kids){kids.forEach(k=>{k.remove();k.parent=this;this.children.push(k)});return this}
 prepend(k){k.remove();k.parent=this;this.children.unshift(k)}
 after(k){this.parent.insertBefore(k,this.nextSibling)}
 insertBefore(k,ref){k.remove();k.parent=this;const i=ref?this.children.indexOf(ref):-1;if(i<0)this.children.push(k);else this.children.splice(i,0,k)}
 get nextSibling(){if(!this.parent)return null;const i=this.parent.children.indexOf(this);return this.parent.children[i+1]||null}
 removeAttribute(){} remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}}
 get textContent(){return [...this.cls].join(' ')+this.children.map(c=>c.textContent).join('')}
 get firstElementChild(){return this.children[0]||null}
 get previousElementSibling(){if(!this.parent)return null;const i=this.parent.children.indexOf(this);return this.parent.children[i-1]||null}
 matches(sel){if(sel.startsWith(':scope > '))return this.parent&&this.matches(sel.slice(9));
   if(sel==='[data-bento]')return !!this.dataset.bento;
   if(sel==='[data-rd-home]')return this.dataset.rdHome!==undefined;
   if(sel.startsWith('[data-bento='))return this.dataset.bento===sel.match(/"([^"]+)"/)[1];
   return this.cls.has(sel.slice(1))}
 querySelectorAll(sel){const out=[];const walk=n=>n.children.forEach(c=>{if(sel.startsWith(':scope > ')?(c.parent===this&&c.matches(sel)):c.matches(sel))out.push(c);walk(c)});walk(this);return out}
 querySelector(sel){return this.querySelectorAll(sel)[0]||null}}
test('v246 rendered Glance section ids/classes unique, hero first',()=>{
 const src=read('js/phase1.js');
 const code=src.match(/const GLANCE_SECTIONS=[\s\S]*?\n}\n(?=function injectToday)/)[0];
 const dedupeGlance=new Function(code+';return dedupeGlance')();
 const card=(id,cls)=>new N('bento-card',{bento:id}).append(new N(cls));
 const slot=()=>new N('',{rdHome:'1'}).append(new N('rd-usuals'),new N('rd-activity'));
 const grid=new N('bento-grid').append(slot(),card('bills','hm-dues-card'),card('shift','hm-hero'),
   card('shift','hm-hero'),card('bills','hm-dues-card'),slot());
 const page=new N('home-page').append(grid);
 const view=new N('').append(new N('p1-today-toggle'),page,new N('home-page').append(new N('bento-grid')));
 dedupeGlance(view);
 const ids=view.querySelectorAll('[data-bento]').map(n=>n.dataset.bento);
 assert.equal(new Set(ids).size,ids.length,'bento ids unique: '+ids);
 for(const sel of ['.home-page','.bento-grid','.hm-hero','.hm-dues-card','.rd-usuals','.rd-activity','[data-rd-home]'])
   assert.equal(view.querySelectorAll(sel).length,1,sel+' exactly once');
 assert.equal(grid.children[0].dataset.bento,'shift','hero first');
 assert.equal(grid.children[1].dataset.rdHome,'1','premium below hero');
 assert.equal(grid.children[2].dataset.bento,'bills','bills after premium');
});
test('v246 premium repositions before sig return, cache strips slot',()=>{
 assert.match(read('js/premium.js'),/BEFORE the sig early-return/);
 assert.match(read('js/home.js'),/querySelectorAll\('\[data-rd-home\],\.bento-tools'\)/);
});
