import assert from 'node:assert/strict';
const base='http://127.0.0.1:4328';
const token=process.env.LOCAL_ADMIN_TOKEN;
assert.ok(token?.length>=20);
const auth={authorization:'Bearer '+token};
async function call(path,status=200,{method='GET',headers={},body}={}){
  const r=await fetch(base+path,{method,headers:body?{...headers,'content-type':'application/json'}:headers,
    body:body&&JSON.stringify(body),redirect:'manual'});
  assert.equal(r.status,status,path+' '+(r.status===status?'':(await r.text()).slice(0,400)));
  const raw=await r.text();
  if(!path.includes('/admin')){
    assert.equal(r.headers.get('cache-control'),'no-store',path);
    assert.match(r.headers.get('x-robots-tag')||'',/noindex/,path);
    assert.equal(r.headers.get('access-control-allow-origin'),null,path);
  }
  if(method==='HEAD'){assert.equal(raw,'',path);return;}
  if(r.headers.get('content-type')?.includes('json'))return JSON.parse(raw);
  assert.match(r.headers.get('content-type')||'',/^text\/html/,path);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  assert.match(r.headers.get('content-security-policy')||'',/script-src 'none'/);
  return raw;
}
const n='/notes/api',b='/bookmarks/api';
const noteList=await call(n+'/');
assert.equal(noteList.pageSize,20);
assert.ok(noteList.total>=4);
assert.ok(noteList.items.every(x=>x.status==='published'&&typeof x.markdown==='string'));
const note=noteList.items[0];
assert.deepEqual(await call(n+'/'+note.id),note);
assert.deepEqual(await call(n+'?page=99999'),{items:[],page:99999,pages:noteList.pages,total:noteList.total,pageSize:20});
assert.deepEqual(await call(n+'/session'),{admin:false});
assert.deepEqual(await call(n+'/session',200,{headers:auth}),{admin:true});
const cats=await call(n+'/categories');
assert.deepEqual(await call(n+'/tags'),cats.map(({id,displayName})=>({id,displayName})));
const combined=await call(n+'/all');
assert.ok(combined.total>=81+noteList.total);
assert.ok(combined.items.some(x=>x.kind==='blog'&&x.url.startsWith(base+'/blogs/')));
const bList=await call(b+'/?filter=published');
assert.ok(bList.total>=1000);
assert.equal(bList.items.length,20);
assert.ok(bList.items.every(x=>[3,4].includes(x.status)&&x.read_at===null&&/^\d{4}-\d{2}-\d{2}$/.test(x.status_at)));
const bm=bList.items[0];
assert.deepEqual(await call(b+'/'+bm.id+'/'),bm);
assert.match(await call(b+'/embed/'+bm.id),/<article\b/);
assert.doesNotMatch(await call(b+'/embed/'+bm.id+'?reading=0'),/aria-label="精讀摘要"/);
assert.ok((await call(b+'?page=2')).items.every(x=>!bList.items.some(y=>x.id===y.id)));
const bmCats=await call(b+'/tags');
const ai=bmCats.find(x=>x.id==='ai');
assert.ok(ai.count>0);
assert.equal((await call(b+'?tag=ai')).total,ai.count);
assert.ok((await call(b+'?from='+bm.status_at+'&to='+bm.status_at)).items.every(x=>x.status_at===bm.status_at));
assert.equal((await call(b+'?q=abcxyz-not-found-'+crypto.randomUUID())).total,0);
assert.equal((await call(b+'?filter=private')).total,bList.total); // never authenticate into a private view
assert.equal((await call(b+'?filter=pending',200,{headers:auth})).total,bList.total);
for(const path of [n,n+'/all',b,b+'/'+bm.id,b+'/embed/'+bm.id,b+'/tags']){
  await call(path,200,{method:'HEAD'});
  await call(path,405,{method:'POST',headers:auth,body:{attempt:'must not write'}});
}
await call(b+'/ingest',405,{method:'POST',headers:auth,body:{url:'https://example.invalid/never'}});
await call(b+'/ingest/tags',403,{headers:auth});
const uuid=crypto.randomUUID();
await call(b+'/'+uuid,404);
await call(b+'/embed/'+uuid,404);
await call(n+'/'+uuid,404);
let stagedNote,stagedBookmark;
try{
  stagedBookmark=(await call(b+'/admin',201,{method:'POST',headers:auth,body:{
    url:'https://example.invalid/api-'+uuid,title:'API staging probe',summary:'Local test only',tags:['AI']
  }})).item;
  const payload={title:'API staging probe',markdown:'**Local API proof** '+uuid,tags:['ai'],status:'draft'};
  stagedNote=await call(n+'/admin',201,{method:'POST',headers:auth,body:payload});
  await call(n+'/'+stagedNote.id,404,{headers:auth});
  await call(b+'/'+stagedBookmark.id,404,{headers:auth});
  await call(b+'/embed/'+stagedBookmark.id,404,{headers:auth});
  assert.equal((await call(n)).total,noteList.total);
  assert.equal((await call(b+'?q='+uuid)).total,0);
  await call(n+'/admin/'+stagedNote.id,200,{method:'PUT',headers:auth,body:{...payload,status:'published',bookmark_id:stagedBookmark.id}});
  const published=await call(n+'/'+stagedNote.id);
  assert.equal(published.bookmark_id,stagedBookmark.id);
  assert.match(published.markdown,new RegExp(uuid));
  assert.equal((await call(b+'/'+stagedBookmark.id)).status,4);
  assert.match((await call(b+'/'+stagedBookmark.id)).related_notes_html,/Local API proof/);
  assert.ok((await call(b+'?q='+uuid)).items.some(x=>x.id===stagedBookmark.id));
  const feedItem=(await call(n+'/all?tag=ai')).items.find(x=>x.id===stagedNote.id);
  assert.match(feedItem.html,/<strong>Local API proof<\/strong>/);
}finally{
  if(stagedNote?.id)await call(n+'/admin/'+stagedNote.id,200,{method:'DELETE',headers:auth});
  if(stagedBookmark?.id)await call(b+'/admin/'+stagedBookmark.id,200,{method:'DELETE',headers:auth});
}
await call(n+'/'+stagedNote.id,404);
await call(b+'/'+stagedBookmark.id,404);
assert.equal((await call(n)).total,noteList.total);
assert.equal((await call(b)).total,bList.total);
console.log('Public API: archived and staged publication, paging, tags, filters, read-only methods, HTML embed, and draft/pending isolation passed.');
