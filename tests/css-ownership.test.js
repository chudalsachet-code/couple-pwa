'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const test=require('node:test');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('ai.css contains only AI/chat/widget selectors',()=>{
  const css=read('ai.css').replace(/\/\*[\s\S]*?\*\//g,'').replace(/@keyframes[^{]+\{(?:[^{}]+\{[^{}]*\})+\}/g,'');
  const selectors=[...css.matchAll(/(^|})\s*([^{}@]+)\{/g)].map(m=>m[2].trim()).filter(Boolean);
  const allowed=/^(\.ai-|\.household-chat|#view-ai|\.ai-page-locked|#ai-)/;
  for(const group of selectors) for(const sel of group.split(',').map(x=>x.trim()).filter(Boolean))
    assert.match(sel,allowed,`non-AI selector in ai.css: ${sel}`);
});
test('hm-next layout single source in styles.css',()=>{
  assert.match(read('styles.css'),/\.home-page \.hm-next \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, auto\)/);
  for(const f of ['ai.css','ios.css','ui-refresh.css','mobile.css','sunlit.css'])
    assert.doesNotMatch(read(f),/\.hm-next\s*\{[^}]*display:\s*(grid|flex)/,f);
  assert.doesNotMatch(read('desktop.css'),/hm-next > span:not/);
  assert.doesNotMatch(read('themes.css'),/\.home-page \.hm-next \{[^}]*grid-template-columns/);
});
test('css load order styles base, ai widget, themes, desktop last',()=>{
  const html=read('index.html');const idx=n=>html.indexOf(`./${n}`);
  assert.ok(idx('styles.css')<idx('ai.css'));assert.ok(idx('ai.css')<idx('themes.css'));assert.ok(idx('themes.css')<idx('desktop.css'));
});
