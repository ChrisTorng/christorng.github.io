import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:4328';
const adminToken = process.env.LOCAL_ADMIN_TOKEN;
assert.ok(adminToken?.length>=20,'Only use the ephemeral local test token');
const tokenHeader = {authorization:'Bearer '+adminToken};
async function call(path,expect,method='GET',body,auth=true,more={}){
  const res=await fetch(origin+path,{method,redirect:'manual',headers:{...(auth?tokenHeader:{}),...(body?{'content-type':'application/json'}:{}),...more},body:body&&JSON.stringify(body)});
  const raw=await res.text();
  assert.equal(res.status,expect,path+' '+raw.slice(0,280));
  return res.headers.get('content-type')?.includes('json')?JSON.parse(raw):raw;
}
const noteRoute='/notes/api/admin';
const bookmarkRoute='/bookmarks/api/admin';
const nonce=crypto.randomUUID().slice(0,8);
const title='Stage note '+nonce;
const bmPayload={url:'https://example.invalid/'+nonce,title:'Stage bookmark '+nonce,summary:'Staging test summary: isolated database write and publishing.',tags:['AI']};
let note, bookmark;
try {
  await call('/notes/editor/',401,'GET',undefined,false);
  await call('/drafts/',401,'GET',undefined,false);
  await call('/bookmarks/admin/',401,'GET',undefined,false);
  await call('/_staging-admin/notes/editor/',403);
  assert.match(await call('/notes/editor/',200),/編輯隨筆/);
  assert.match(await call('/bookmarks/admin/',200),/書籤管理/);
  for(const url of ['/bookmarks/admin/quick/','/bookmarks/admin/repair/','/bookmarks/admin/triage/','/notes/editor.js','/shared/math-v1/katex.min.css']) await call(url,200);
  await call(noteRoute,403,'POST',{markdown:'Cross origin'},true,{origin:'https://not-the-stage.invalid'});
  const preview=await call(noteRoute+'/preview',200,'POST',{title,markdown:'**Preview**'});
  assert.match(preview.html,/<strong>Preview<\/strong>/);
  bookmark=(await call(bookmarkRoute,201,'POST',bmPayload)).item;
  assert.ok(bookmark.id);
  const quick=await call(bookmarkRoute+'/quick',200);
  assert.ok(quick.pending.some(x=>x.id===bookmark.id));
  const draftPayload={title,markdown:'Stage only private text '+nonce,tags:['ai'],status:'draft'};
  note=await call(noteRoute,201,'POST',draftPayload);
  assert.ok(note.id);
  const drafts=await call('/drafts/',200);
  assert.match(drafts,new RegExp(title));
  assert.doesNotMatch(drafts,/Stage only private text/);
  assert.doesNotMatch(await call('/notes/',200),new RegExp(nonce));
  assert.doesNotMatch(await call('/notes/feed.xml',200),new RegExp(nonce));
  assert.match((await call(noteRoute+'/'+note.id,200)).markdown,new RegExp(nonce));
  const pub=await call(noteRoute+'/'+note.id,200,'PUT',{...draftPayload,status:'published',bookmark_id:bookmark.id});
  assert.ok(pub.slug);
  assert.doesNotMatch(await call('/drafts/',200),new RegExp(title));
  assert.match(await call('/notes/'+pub.slug+'/',200),new RegExp(nonce));
  assert.match(await call('/notes/feed.xml',200),new RegExp(nonce));
  const updated=await call(bookmarkRoute+'/'+bookmark.id,200);
  assert.equal(updated.status,4);
  assert.ok(updated.slug);
  assert.match(await call('/bookmarks/'+updated.slug+'/',200),new RegExp(nonce));
  await call(bookmarkRoute+'/enrich',501,'POST',{id:bookmark.id});
  console.log('Admin acceptance: auth, CSRF, pages/assets, preview, draft isolation, quick queue, publishing and bookmark recommendation passed.');
}finally{
  if(note?.id)await call(noteRoute+'/'+note.id,200,'DELETE');
  if(bookmark?.id)await call(bookmarkRoute+'/'+bookmark.id,200,'DELETE');
}
