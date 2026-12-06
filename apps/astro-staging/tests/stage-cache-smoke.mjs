import assert from 'node:assert/strict';
const base='http://127.0.0.1:4328';
const token=process.env.LOCAL_ADMIN_TOKEN;
assert.ok(token?.length>=20);
const auth={Authorization:'Bearer '+token};
async function get(path,{status=200,cache,method='GET',headers={}}={}){
  const r=await fetch(base+path,{method,headers,redirect:'manual'});
  const body=await r.text();
  assert.equal(r.status,status,path+' '+body.slice(0,120));
  assert.equal(r.headers.get('X-Stage-Cache'),cache??null,path);
  if(cache)assert.match(r.headers.get('Cache-Control')||'',/private, no-store/);
  return body;
}
async function write(path,status,method,body){
  const r=await fetch(base+path,{method,redirect:'manual',headers:{...auth,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  const raw=await r.text();
  assert.equal(r.status,status,path+' '+raw.slice(0,250));
  assert.equal(r.headers.get('X-Stage-Cache'),null);
  return JSON.parse(raw);
}
const stamp=crypto.randomUUID();
const title='Cache proof '+stamp;
const np='/notes/api/admin',bp='/bookmarks/api/admin';
let note,bm;
try{
  // Earlier tests may have warmed routes, only require a hit on repeat.
  await fetch(base+'/notes/').then(r=>r.text());
  assert.doesNotMatch(await get('/notes/',{cache:'HIT'}),new RegExp(stamp));
  await get('/notes/?q='+stamp);
  await get('/notes/',{method:'HEAD'});
  await get('/notes/editor/',{headers:auth});
  await get('/drafts/',{headers:auth});
  await get('/notes/api/categories');
  await get('/_astro-stage-cache/fake',{status:404});
  await get('/notes/cache-test-does-not-exist/',{status:404});
  const payload={title,markdown:'Unique test fixture '+stamp,tags:['ai'],status:'draft'};
  note=await write(np,201,'POST',payload);
  assert.doesNotMatch(await get('/notes/',{cache:'HIT'}),new RegExp(stamp));
  bm=(await write(bp,201,'POST',{url:'https://example.invalid/cache-'+stamp,title:'Cache bookmark '+stamp,summary:'Only local test.',tags:['AI']})).item;
  const published=await write(np+'/'+note.id,200,'PUT',{...payload,status:'published',bookmark_id:bm.id});
  assert.match(await get('/notes/',{cache:'MISS'}),new RegExp(stamp));
  assert.match(await get('/notes/',{cache:'HIT'}),new RegExp(stamp));
  assert.match(await get('/notes/'+published.slug+'/',{cache:'MISS'}),/引用書籤/);
  assert.match(await get('/notes/'+published.slug+'/',{cache:'HIT'}),new RegExp(stamp));
  assert.match(await get('/feed.xml',{cache:'MISS'}),new RegExp(stamp));
  assert.match(await get('/feed.xml',{cache:'HIT'}),new RegExp(stamp));
  await get('/bookmarks/',{cache:'MISS'});
  await get('/bookmarks/',{cache:'HIT'});
  // A saved snapshot may have many same-day records; never assume this fixture is on page one.
  const publicBookmark=await write(bp+'/'+bm.id,200,'GET');
  assert.equal(publicBookmark.status,4);
  const bookmarkUrl='/bookmarks/'+publicBookmark.slug+'/';
  assert.match(await get(bookmarkUrl,{cache:'MISS'}),new RegExp(stamp));
  assert.match(await get(bookmarkUrl,{cache:'HIT'}),new RegExp(stamp));
  const edited={...payload,title:'Edited cache proof '+stamp,status:'published',bookmark_id:bm.id};
  await write(np+'/'+note.id,200,'PUT',edited);
  assert.match(await get('/notes/',{cache:'MISS'}),/Edited cache proof/);
  assert.match(await get('/feed.xml',{cache:'MISS'}),/Edited cache proof/);
  await write(np+'/'+note.id,200,'DELETE');note=null;
  assert.doesNotMatch(await get('/feed.xml',{cache:'MISS'}),new RegExp(stamp));
  assert.doesNotMatch(await get('/notes/',{cache:'MISS'}),new RegExp(stamp));
  await get('/notes/'+published.slug+'/',{status:404});
  await write(bp+'/'+bm.id,200,'DELETE');bm=null;
  assert.doesNotMatch(await get('/bookmarks/',{cache:'MISS'}),new RegExp(stamp));
  assert.doesNotMatch(await get('/bookmarks/',{cache:'HIT'}),new RegExp(stamp));
  await get(bookmarkUrl,{status:404});
}finally{
  if(note)await write(np+'/'+note.id,200,'DELETE');
  if(bm)await write(bp+'/'+bm.id,200,'DELETE');
}
console.log('Staging SSR cache: hits, publication/edits/deletion, linked bookmark, clean RSS, uncached admin/search and no draft leak passed.');
