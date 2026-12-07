import assert from 'node:assert/strict';
import test from 'node:test';
import {productionDispatch} from '../src/lib/production-dispatch.mjs';
const origin='https://christorng.idv.tw';
const get=async(path,env={})=>productionDispatch(new Request(origin+path),env,async()=>({
 index:async()=>[{kind:'blogs',slug:'article',guid:'stable',title:'An article',date:'2026-12-05T00:00:00Z',tags:['ai']}],
 asset:async()=>({}),topicNames:{ai:'AI'},
}),async()=>new Response('offline authored HTML'));
test('HTML with unresolved production data must not silently show staging snapshots',async()=>{
 assert.equal((await get('/')).status,503);
 assert.equal((await get('/notes/')).status,503);
 assert.equal((await get('/bookmarks/')).status,503);
 assert.equal((await get('/about/')).status,200);
 assert.equal((await get('/projects/')).status,200);
 assert.equal((await get('/notes/api/admin/')).status,503);
 assert.equal((await get('/drafts/')).status,302);
});
test('feed routes use production data, keep direct legacy redirects, and fail safely',async()=>{
 const f=await get('/blogs/feed.xml');
 assert.equal(f.status,200);
 assert.match(await f.text(),/https:\/\/christorng.idv.tw\/blogs\/article\//);
 const legacy=await get('/notes/all/feed.xml?tag=ai');
 assert.equal(legacy.status,301);
 assert.equal(legacy.headers.get('location'),'/tags/ai/feed.xml');
 assert.equal((await get('/feed.xml')).status,503);
});
