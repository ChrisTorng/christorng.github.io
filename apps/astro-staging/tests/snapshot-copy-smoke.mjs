import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4328';
const token=process.env.LOCAL_ADMIN_TOKEN;
assert.ok(token?.length>=20);
async function req(path,status,{auth=true,method='GET',body,form,from}={}){
 const headers={...(auth?{authorization:'Bearer '+token}:{}),...(method==='POST'?{origin:from??origin}:{}),
               ...(form?{'content-type':'application/x-www-form-urlencoded'}:body?{'content-type':'application/json'}:{})};
 const r=await fetch(origin+path,{method,headers,body:form??(body&&JSON.stringify(body)),redirect:'manual'});
 const raw=await r.text();
 assert.equal(r.status,status,path+' '+raw.slice(0,450));
 // Astro's outer CSRF guard can reject a form before our route adds its headers.
 if(!(status===403 && from && from!==origin))assert.match(r.headers.get('x-robots-tag')??'',/noindex/,path);
 return {url:r.headers.get('location'),raw,data:r.headers.get('content-type')?.includes('json')?JSON.parse(raw):undefined};
}
const rows=(await req('/catalog/index.json',200)).data;
const path='/staging-copy/';
const form=(row)=>new URLSearchParams({kind:row.kind,slug:row.slug}).toString();
const nonce='Clone test '+crypto.randomUUID();
const records=[];
try {
 await req(path,401,{auth:false});
 await req(path,401,{auth:false,method:'POST',form:'kind=notes&slug=nonexistent'});
 await req(path,403,{method:'POST',form:'kind=notes&slug=nonexistent',from:'https://christorng.idv.tw'});
 await req(path+'?kind=notes&slug=does-not-exist',404);
 await req(path,404,{method:'POST',form:'kind=notes&slug=does-not-exist'});
 for(const kind of ['notes','bookmarks']){
   const source=rows.find(r=>r.kind===kind&&!r.archiveOnly&&r.tags.length);
   assert.ok(source,kind);
   const catalog='/catalog/details/'+kind+'/'+source.slug+'.json';
   const original=await req(catalog,200);
   const originalPath='/'+kind+'/'+source.slug+'/';
   const originalPage=(await req(originalPath,200)).raw;
   assert.doesNotMatch(originalPage,/href="\/staging-copy\/|建立測試副本/);
   assert.match(originalPage,/data-blog-entry[^>]*data-staged="false"/);
   const feed='/'+kind+'/feed.xml';
   const feedOriginal=(await req(feed,200)).raw;
   assert.ok(feedOriginal.includes('/'+kind+'/'+source.slug+'/'));
   const before=original.data.guid;
   const params='?'+form(source);
   assert.match((await req(path+params,200)).raw,/建立副本並開啟編輯器/);
   const made=await req(path,303,{method:'POST',form:form(source)+'&status=4'});
   assert.match(made.url,kind==='notes'?/^\/notes\/editor\/\?id=/:/^\/bookmarks\/admin\/\?edit=/);
   assert.equal((await req(made.url,200)).data,undefined);
   const id=new URL(made.url,origin).searchParams.get(kind==='notes'?'id':'edit');
   assert.notEqual(id,source.id);
   const api='/'+kind+'/api/admin/'+id;
   records.push(api);
   const record=(await req(api,200)).data;
   assert.match(record.slug,/^stage-copy-[\da-f-]{36}$/);
   assert.notEqual(record.slug,source.slug);
   assert.equal(record.status,kind==='notes'?'draft':0);
   const copyPath='/'+kind+'/'+record.slug+'/';
   await req(copyPath,404);
   assert.ok(!(await req(feed,200)).raw.includes(copyPath));
   if(kind==='notes'){
     assert.ok((await req('/drafts/',200)).raw.includes(made.url));
     assert.match((await req('/notes/api/admin/preview',200,{method:'POST',body:{markdown:record.markdown}})).data.html,/測試副本/);
     await req(api,200,{method:'PUT',body:{title:nonce,markdown:record.markdown,tags:record.tags,status:'published'}});
   }else{
     assert.equal((await req(path,409,{method:'POST',form:form(source)})).raw.includes(made.url),true);
     const queue=(await req('/bookmarks/api/admin/quick',200)).data;
     assert.ok(queue.pending.some(row=>row.id===id));
     await req(api,200,{method:'PATCH',body:{title:nonce,title_original:nonce,status:3,summary:'這是隔離測試手動編輯後的書籤摘要。只在測試站發佈，不會更改任何正式資料。'}});
   }
   const after=(await req(feed,200)).raw;
   assert.ok(after.includes(copyPath)&&after.includes('urn:stage:'+(kind==='notes'?'note':'bookmark')+':'+id));
   assert.ok(after.includes(before.replaceAll('&','&amp;')));
   assert.match((await req(copyPath,200)).raw,new RegExp(nonce));
   // Publishing the copy may add an adjacent navigation link, not rewrite the source.
   const articleAndNeighbors=page=>{
     const start=page.indexOf('<article data-render='), finish=page.indexOf('</main>',start);
     assert.ok(start>=0&&finish>start, originalPath);
     const body=page.slice(start,finish);
     const pager=/<nav class="entry-pager" aria-label="上下一篇">([\s\S]*?)<\/nav>/g;
     const neighbors=[...body.matchAll(pager)].flatMap(nav=>[...nav[1].matchAll(/<a\b[^>]*\brel="(prev|next)"[^>]*\bhref="([^"]+)"/g)]
       .map(([,direction,href])=>({direction,href})));
     for(const {href} of neighbors){
       assert.ok(href.startsWith('/'+kind+'/')&&href.endsWith('/'),href);
       assert.notEqual(href,originalPath);
     }
     return {body:body.replace(pager,''),neighbors};
   };
   const beforeCopy=articleAndNeighbors(originalPage);
   const afterCopy=articleAndNeighbors((await req(originalPath,200)).raw);
   assert.ok(beforeCopy.neighbors.length>0,originalPath);
   assert.ok(afterCopy.neighbors.length>0,originalPath);
   assert.ok(!beforeCopy.neighbors.some(({href})=>href===copyPath));
   assert.equal(afterCopy.body,beforeCopy.body);
   assert.equal((await req(catalog,200)).raw,original.raw);
 }
 console.log('Snapshot copies: explicit owner action, separate private IDs, no duplicate bookmarks, preview and publish in staging, original canonical and feed GUID untouched.');
} finally {
 for(const api of records)await req(api,200,{method:'DELETE'});
}
