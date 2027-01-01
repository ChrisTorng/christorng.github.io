import assert from 'node:assert/strict';
import test from 'node:test';
import {productionDispatch} from '../src/lib/production-dispatch.mjs';
const origin='https://christorng.idv.tw';
const get=async(path,env={})=>productionDispatch(new Request(origin+path),env,async()=>({
 index:async()=>[{kind:'blogs',slug:'article',guid:'stable',title:'An article',date:'2026-12-05T00:00:00Z',tags:['ai']}],
 asset:async()=>({}),topicNames:{ai:'AI'},
}),async()=>new Response('offline authored HTML'));
test('HTML without production bindings must not silently show staging snapshots',async()=>{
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
test('production lists use one bounded live page with filters and no request credentials',async()=>{
 const logs=[];
 const note={id:'20261206-abc123',slug:'new-note',title:'New live note',status:'published',tags:['ai'],created_at:'2026-12-06T00:00:00Z'};
 const bookmark={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',slug:'new-bookmark',status:3,title:'New live bookmark',tags:['ai'],status_at:'2026-12-06'};
 const make=(collection)=>({fetch:async req=>{
  logs.push(req);
  const u=new URL(req.url);
  if(u.pathname.endsWith('/tags'))return Response.json([{id:'ai',name:'AI',name_zh:'人工智慧',count:40}]);
  const page=Number(u.searchParams.get('page'));
  return Response.json({items:collection==='notes'?[note]:[bookmark],page,pages:collection==='notes'?1:2,total:collection==='notes'?1:40});
 }});
 const env={NOTES_LIVE:make('notes'),BOOKMARKS_LIVE:make('bookmarks')};
 const catalog=async()=>({index:async()=>[{kind:'blogs',slug:'keep-article'},{kind:'notes',slug:'do-not-serve-test-snapshot'}]});
 const render=async()=>new Response('rendered');
 let data;
 const params={setData:d=>{data=d;}};
 assert.equal((await productionDispatch(new Request(origin+'/',{headers:{Cookie:'priv'}}),env,catalog,render,params)).status,200);
 assert.deepEqual(data.rows.map(x=>x.slug),['keep-article','new-note']);
 const path='/bookmarks/tags/ai/page/2/?sort=title&q=report&to=2026-12-06';
 assert.equal((await productionDispatch(new Request(origin+path),env,catalog,render,params)).status,200);
 assert.deepEqual(data.rows.map(x=>x.slug),['new-bookmark']);
 assert.equal(data.page,2);
 assert.equal(data.total,40);
 assert.equal(logs.length,3);
 assert.ok(logs.every(r=>r.headers.get('Cookie')===null));
 assert.equal(new URL(logs[2].url).searchParams.get('page'),'2');
 assert.equal(new URL(logs[2].url).searchParams.get('to'),'2026-12-06');
 assert.equal(new URL(logs[2].url).searchParams.get('sort'),'title');
 assert.equal(new URL(logs[2].url).searchParams.get('q'),'report');
});
test('legacy id resolution preserves existing canonical URL and drafts remain private',async()=>{
 const BOOKMARKS_LIVE={fetch:async req=>new Response(null,{status:308,headers:{Location:origin+'/bookmarks/existing-slug/'}})};
 const r=await get('/bookmarks/view/?id=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',{BOOKMARKS_LIVE});
 assert.equal(r.status,308);
 assert.equal(r.headers.get('Location'),'/bookmarks/existing-slug/');
 assert.equal((await get('/_astro-production-cache/v1/bookmarks/api/')).status,404);
 assert.match(await (await get('/sitemap.xml')).text(),/articles-sitemap\.xml/);
});

test('recommended RSS has its own bounded upstream and canonical self-link, never category-specific',async()=>{
 const calls=[];
 const f='/bookmarks/recommended/feed.xml';
 const item='<item><title>Test</title><link>'+origin+'/bookmarks/starred/</link><guid isPermaLink="true">stable</guid><pubDate>Sat, 19 Dec 2026 00:00:00 GMT</pubDate><description>Body</description></item>';
 const feed=(title)=>'<rss version="2.0"><channel><title>'+title+'</title>'+item+'</channel></rss>';
 const env={BOOKMARKS_LIVE:{fetch:async request=>{
  calls.push(request.url);
  return new Response(feed('推薦書籤 RSS | ChrisTorng 學習天地'),{headers:{'content-type':'application/rss+xml'}});
 }}};
 const canonical=await get(f+'?tag=ai',env);
 assert.equal(canonical.status,301);
 assert.equal(canonical.headers.get('Location'),f);
 assert.equal(calls.length,0);
 assert.equal((await get('/bookmarks/recommended/tags/ai/feed.xml',env)).status,404);
 const response=await get(f,env);
 assert.equal(response.status,200);
 assert.deepEqual(calls,[origin+f]);
 const xml=await response.text();
 assert.match(xml,/<title>推薦書籤 RSS \| ChrisTorng 學習天地<\/title>/);
 assert.ok(xml.includes('<link>'+origin+'/bookmarks/</link>'));
 assert.ok(xml.includes('<atom:link href="'+origin+f+'" rel="self"'));
 assert.ok(xml.includes('<guid isPermaLink="true">stable</guid>'));
 assert.doesNotMatch(xml,/<category>/);
 const oldWorker={BOOKMARKS_LIVE:{fetch:async()=>new Response(feed('所有書籤 RSS | ChrisTorng 學習天地'),{headers:{'content-type':'application/rss+xml'}})}};
 assert.equal((await get(f,oldWorker)).status,503);
});
