import assert from 'node:assert/strict';
import {test} from 'node:test';
import {productionOwnedRoute,publishedUpstream} from '../src/lib/production-upstream.mjs';
const origin='https://christorng.idv.tw';
const req=(p,o={})=>new Request(origin+p,o);

test('auth continues on its current hostname and user info never goes to asset services',async()=>{
 const calls=[];
 const recipient={fetch:async request=>{calls.push(request);return new Response('ok')}};
 const env={NOTES_LIVE:recipient,BOOKMARKS_LIVE:recipient,LEGACY_ASSETS:recipient,RSS_MATH_LIVE:recipient};
 const h={'Cookie':'CF_Authorization=fixture','Cf-Access-Jwt-Assertion':'fixture','Range':'bytes=0-4'};
 assert.equal((await productionOwnedRoute(req('/notes/editor/',{headers:h}),env)).status,200);
 assert.equal(calls.at(-1).headers.get('cf-access-jwt-assertion'),'fixture');
 assert.equal(await productionOwnedRoute(req('/'),env),null);
 assert.equal((await productionOwnedRoute(req('/blog-media/file.mp4',{headers:h}),env)).status,200);
 assert.equal(calls.at(-1).headers.get('cookie'),null);
 assert.equal(calls.at(-1).headers.get('cf-access-jwt-assertion'),null);
 assert.equal(calls.at(-1).headers.get('range'),'bytes=0-4');
 assert.equal((await productionOwnedRoute(req('/_staging-admin/file'),env)).status,404);
 const draft=await productionOwnedRoute(req('/d%72afts/private-title/',{headers:h}),env);
 assert.equal(draft.status,302);
 assert.equal(draft.headers.get('location'),'https://christorng-blog-drafts.vercel.app/drafts/');
 assert.equal((await productionOwnedRoute(new Request('https://blog-staging.christorng.idv.tw/'),env)).status,421);
 assert.equal((await productionOwnedRoute(req('/notes/editor/'),{})).status,503);
});
test('SSR data calls are anonymous, bounded and fail closed',async()=>{
 const calls=[];
 const NOTES_LIVE={fetch:async request=>{calls.push(request);return Response.json({items:[]});}};
 await publishedUpstream({NOTES_LIVE},'notes','/notes/api/',{page:'2'});
 assert.equal(calls[0].url,origin+'/notes/api/?page=2');
 assert.equal(calls[0].headers.get('cookie'),null);
 assert.equal(calls[0].redirect,'manual');
 await assert.rejects(publishedUpstream({NOTES_LIVE},'notes','/notes/api/admin/'));
 await assert.rejects(publishedUpstream({NOTES_LIVE},'notes','https://example.net/'));
 await assert.rejects(publishedUpstream({NOTES_LIVE},'notes','/notes/api/',{page:'201'}));
 await assert.rejects(publishedUpstream({NOTES_LIVE},'notes','/notes/api/',{withDrafts:'true'}));
 await assert.rejects(publishedUpstream({NOTES_LIVE},'notes','/notes/feed.xml'));
 assert.equal(calls.length,2);
});

test('management static modules bypass SSR slug matching without forwarding credentials',async()=>{
 const calls=[];
 const LEGACY_ASSETS={fetch:async r=>{calls.push(r);return new Response('static')}};
 for(const path of ['/bookmarks/admin.js','/bookmarks/admin.css','/bookmarks/admin-quick.js','/bookmarks/admin-quick.css','/bookmarks/admin-triage.js','/bookmarks/admin-triage.css','/bookmarks/redirect-options.mjs','/bookmarks/reference-editor.mjs','/bookmarks/source-meta.mjs','/notes/editor.js','/notes/editor.css','/notes/editor-state.js']){
  const res=await productionOwnedRoute(req(path+'?v=1',{headers:{Cookie:'private','Cf-Access-Jwt-Assertion':'private'}}),{LEGACY_ASSETS});
  assert.equal(res.status,200,path);
  assert.equal(calls.at(-1).headers.get('cookie'),null);
  assert.equal(calls.at(-1).headers.get('cf-access-jwt-assertion'),null);
 }
});
