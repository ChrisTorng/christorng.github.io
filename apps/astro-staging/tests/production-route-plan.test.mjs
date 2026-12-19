import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planProductionRoutes} from '../src/lib/production-route-plan.mjs';
const routes={
 '/notes/api*':'blog-notes','/bookmarks/api*':'blog-bookmarks','/bookmarks/math/v1/*':'blog-rss-math',
 '/notes/sitemap.xml*':'blog-notes','/bookmarks/sitemap.xml*':'blog-bookmarks',
 '/notes/*':'blog-notes','/bookmarks/*':'blog-bookmarks','/notes/feed.xml*':'blog-notes',
 '/notes/all/feed.xml*':'blog-notes','/bookmarks/feed.xml*':'blog-bookmarks',
};
const current=()=>Object.entries(routes).map(([path,script],i)=>({pattern:'christorng.idv.tw'+path,id:String(i+1),script}));
test('rollback restores old public route ownership and never reopens old draft paths',()=>{
 const {guard,activate,rollback,preserveOnRollback}=planProductionRoutes(current());
 assert.equal(guard.length,20);assert.equal(activate.length,6);assert.equal(rollback.length,6);
 for(const step of activate.slice(1)){
  const inv=rollback.find(x=>x.id===step.id);
  assert.equal(inv.pattern,step.pattern);
  assert.equal(inv.script,step.from);
 }
 assert.ok(preserveOnRollback.includes('christorng.idv.tw/draft/*'));
 for(const path of ['/bookmarks/admin.js*','/bookmarks/admin-quick.js*','/notes/editor.js*']){
  assert.ok(guard.some(x=>x.pattern==='christorng.idv.tw'+path));
  assert.ok(preserveOnRollback.includes('christorng.idv.tw'+path));
 }
 assert.ok(!rollback.some(x=>x.script==='blog-rss-math'||x.pattern?.includes('/api')));
 assert.throws(()=>planProductionRoutes(current().slice(1)));
 assert.throws(()=>planProductionRoutes([...current(),{pattern:'christorng.idv.tw/sensitive/*',script:'other'}]));
});
