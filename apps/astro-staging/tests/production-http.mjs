import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Miniflare, convertV4MiniflareOptions, Response as MockResponse } from 'miniflare';
import { rss } from '../src/lib/routes.mjs';

const dist=path.resolve('dist');
const origin='https://christorng.idv.tw';
const conf=JSON.parse(await readFile(path.join(dist,'server','wrangler.production.json'),'utf8'));
assert.equal(conf.workers_dev,false);
assert.equal(conf.preview_urls,false);
assert.ok(!conf.d1_databases&&!conf.routes);
const note={id:'20261207-fixture',slug:'local-production-fixture',title:'Live note fixture',markdown:'**Present**',status:'published',bookmark_id:'9a9a9a9a-9b9b-4c4c-8d8d-9e9e9e9e9e9e',tags:['ai'],created_at:'2026-12-07T00:00:00Z'};
const bookmark={id:'9a9a9a9a-9b9b-4c4c-8d8d-9e9e9e9e9e9e',slug:'local-bookmark-fixture',title:'Live bookmark fixture',summary:'A useful bookmark',url:'https://example.net/valid',status:3,tags:['ai'],status_at:'2026-12-07'};
let visible=true;
const privateId='00000000-0000-4000-8000-000000000001';
let privateRedirectOverride=null;
const counts={notes:0,bookmarks:0};
let bookmarkQuery;
const make=(kind)=>async req=>{
 const u=new URL(req.url),p=u.pathname, row=kind==='notes'?note:bookmark;
 if(p.includes('/admin/')||p.includes('/editor/'))
  return new MockResponse(null,{status:302,headers:{Location:'https://example.cloudflareaccess.com/cdn-cgi/access/login'}});
 assert.equal(req.headers.get('cookie'),null);
 assert.equal(req.headers.get('authorization'),null);
 if(p==='/' + kind + '/api/tags')
  return MockResponse.json([{id:'ai',name:'AI',name_zh:'人工智慧',count:1}]);
 if(p==='/' + kind + '/api/'){
  counts[kind]++;
  if(kind==='bookmarks')bookmarkQuery=Object.fromEntries(u.searchParams);
  return MockResponse.json({items:visible?[row]:[],page:Number(u.searchParams.get('page')||1),total:visible?1:0,pages:1});
 }
 if(kind==='bookmarks'&&p==='/bookmarks/api/embed/'+bookmark.id)return new MockResponse('<article><h1 class="bookmark-heading">Embedded live bookmark fixture</h1></article>',{headers:{'Content-Type':'text/html'}});
 if(p.endsWith('sitemap.xml'))return new MockResponse('<urlset/>',{headers:{'Content-Type':'application/xml'}});
 if(p.endsWith('feed.xml')){
  const recommended=p==='/bookmarks/recommended/feed.xml';
  const entries=visible?[{...row,title:kind==='bookmarks'&&!recommended?'★ '+row.title:row.title,kind,guid:'fixture-'+kind,date:note.created_at,permalink:false}]:[];
  return new MockResponse(rss(entries,origin,p,recommended?'推薦書籤 RSS':kind),{headers:{'Content-Type':'application/rss+xml'}});
 }
 if(kind==='bookmarks'&&p.replace(/\/$/,'')==='/bookmarks/view'&&u.searchParams.get('id')===privateId)
  return new MockResponse(null,{status:302,headers:{Location:privateRedirectOverride||origin+'/bookmarks/api/admin/preview/?id='+privateId}});
 if(p.endsWith('/view/')&&visible)
  return new MockResponse(null,{status:308,headers:{Location:origin+'/'+kind+'/'+row.slug+'/'}});
 if(p.endsWith('/'+row.slug+'/')&&visible)return new MockResponse('<html><head><title>'+row.title+' | ChrisTorng 學習天地</title></head><body><div id="notes-content"><section><div data-blog-entry data-kind="'+kind+'" data-id="'+row.id+'"><h1>'+row.title+'</h1></div></section></div></body></html>',{headers:{'Content-Type':'text/html'}});
 return new MockResponse(null,{status:404});
};
const block=()=>{throw Error('Network disabled in the offline production rehearsal');};
const modulesRoot=path.join(dist,'server');
const names=(await readdir(modulesRoot,{recursive:true})).filter(n=>n.endsWith('.mjs')&&n!==conf.main);
const modules=[conf.main,...names].map(name=>({type:'ESModule',path:path.join(modulesRoot,name)}));
const m=new Miniflare(convertV4MiniflareOptions({
 compatibilityDate:conf.compatibility_date,compatibilityFlags:conf.compatibility_flags,
 modules,modulesRoot,outboundService:block,
 serviceBindings:{
  NOTES_LIVE:make('notes'),BOOKMARKS_LIVE:make('bookmarks'),RSS_MATH_LIVE:block,
  ASSETS:async req=>{
   const pathname=new URL(req.url).pathname;
   if(!/^\/catalog\/[a-z0-9/.-]+$/.test(pathname)||pathname.includes('..'))return new MockResponse(null,{status:404});
   try{
    const json=JSON.parse(await readFile(path.join(dist,'client',pathname.slice(1)),'utf8'));
    if(pathname==='/catalog/index.json') {
     const row=json.find(row=>row.kind==='blogs'&&row.tags.includes('ai'));
     Object.assign(row,{excerpt:'渲染後的第一段 接續下一段',summary:'legacy summary fixture',subtitle:'副標題 fixture <safe> & text'});
    }
    return MockResponse.json(json);
   }
   catch{return new MockResponse(null,{status:404});}
  },
 }
}));
try{
 const get=(p)=>m.dispatchFetch(origin+p,{redirect:'manual'});
 const root=await get('/');assert.equal(root.status,200);const rendered=await root.text();
 assert.match(rendered,/entry-list-title[^>]*><a[^>]*>Live note fixture/);
 assert.match(rendered,/entry-meta[^>]*><time[^>]*>2026\/12\/7<\/time>.*?<span class="entry-tags">.*?\/notes\/tags\/ai\//s);
 assert.match(rendered,/<span class="story-kind">隨筆<\/span>/);
 assert.equal([...rendered.matchAll(/<h1\b/g)].length,1);
 assert.match(rendered,/<h2 class="bookmark-heading">Embedded live bookmark fixture<\/h2>/);
 assert.match(rendered,/Live note fixture/);assert.match(rendered,/Embedded live bookmark fixture/);assert.doesNotMatch(rendered,/noindex,nofollow,noarchive|blog-staging\.christorng\.idv\.tw/);
 assert.ok(counts.notes===1);assert.ok(counts.bookmarks===0);
 for(const route of ['/blogs/?q=legacy+summary+fixture','/tags/ai/?q=legacy+summary+fixture','/blogs/?q=副標題+fixture']){
  const listing=await get(route);
  assert.equal(listing.status,200,route);
  const html=await listing.text();
  assert.match(html,/class="entry-list-title"/,route);
  assert.match(html,/class="entry-meta"><time[^>]*>\d{4}\/\d{1,2}\/\d{1,2}<\/time>\s+<span class="entry-tags">/,route);
  assert.match(html,/<p class="article-subtitle">副標題 fixture &lt;safe&gt; &amp; text<\/p>/,route);
  assert.match(html,/<p class="article-excerpt">渲染後的第一段 接續下一段 <a href="\/blogs\/[a-z0-9-]+\/">繼續閱讀\.\.\.<\/a><\/p>/,route);
 }
 assert.doesNotMatch(await (await get('/notes/')).text(),/class="article-excerpt"/);
 const projects=await get('/projects/');assert.equal(projects.status,200);assert.equal(projects.headers.get('x-robots-tag'),null);assert.match(await projects.text(),/https:\/\/christorng\.idv\.tw\/projects\//);
 const b=await get('/bookmarks/tags/ai/?sort=title');assert.equal(b.status,200);const bookmarkListing=await b.text();assert.match(bookmarkListing,/Live bookmark fixture/);
 assert.doesNotMatch(bookmarkListing,/bookmark-online-page|完整媒體及互動線上網頁/);
 assert.match(bookmarkListing,/href="(?:https:\/\/christorng\.idv\.tw)?\/bookmarks\/local-bookmark-fixture\/"/);
 assert.match(bookmarkListing,/href="https:\/\/example\.net\/valid"/);
 assert.match(bookmarkListing,/<a[^>]*href="https:\/\/example\.net\/valid"[^>]*><img[^>]*bookmark-original-favicon[^>]*>開啟原文/);
 assert.doesNotMatch(bookmarkListing,/example\.&#8203;net|title="example\.net\/valid"/);
 assert.match(bookmarkListing,/entry-meta[^>]*><time[^>]*>2026\/12\/7<\/time> <span class="entry-tags"><a[^>]*href="\/bookmarks\/tags\/ai\/"[^>]*>#人工智慧<\/a>/);
 assert.doesNotMatch(bookmarkListing,/<div class="bookmark-tags /);
 assert.equal(counts.bookmarks,1);
 const timed=await get('/bookmarks/?from=2026-12-19T08%3A00&to=2026-12-20T08%3A00&recommended=1');
 assert.equal(timed.status,200); assert.match(await timed.text(),/取消僅推薦篩選/);
 assert.equal(bookmarkQuery.from,'2026-12-19T08:00'); assert.equal(bookmarkQuery.to,'2026-12-20T08:00'); assert.equal(bookmarkQuery.recommended,'1');
 const previous=counts.bookmarks;
 const malformed=await get('/bookmarks/?from=2026-12-19T99%3A00&to=2026-12-20T08%3A00');
 assert.match(await malformed.text(),/起迄時間無效/); assert.equal(counts.bookmarks,previous);

 const notes=await get('/notes/');assert.equal(notes.status,200);
 const notesListing=await notes.text();
 assert.match(notesListing,/entry-list-title[^>]*><a[^>]*>Live note fixture/);
 assert.match(notesListing,/entry-meta[^>]*><time[^>]*>2026\/12\/7<\/time>.*?<span class="entry-tags">.*?\/notes\/tags\/ai\//s);
 assert.doesNotMatch(notesListing,/<span class="story-kind">隨筆<\/span>/);
 assert.equal([...notesListing.matchAll(/<h1\b/g)].length,1);
 for(const [kind,row] of [['notes',note],['bookmarks',bookmark]]){
  const page=await get('/'+kind+'/'+row.slug+'/');assert.equal(page.status,200);assert.match(page.headers.get('Content-Type'),/text\/html/);const html=await page.text();assert.match(html,/site-shell-css/);assert.match(html,/live-detail/);assert.ok(html.includes(row.title));assert.doesNotMatch(html,/id="notes-content"/);
 }
 assert.equal((await get('/bookmarks/view/?id='+bookmark.id)).status,308);
 for(const p of ['/bookmarks/view/?id=','/bookmarks/view?id=']){
   const preview=await get(p+privateId);
   assert.equal(preview.status,302);
   assert.equal(preview.headers.get('Location'),'/bookmarks/api/admin/preview/?id='+privateId);
   assert.match(preview.headers.get('Cache-Control'),/private.*no-store/);
   assert.match(preview.headers.get('X-Robots-Tag'),/noindex/);
   assert.equal(await preview.text(),'');
 }
 for(const bad of ['https://example.net/bookmarks/api/admin/preview/?id='+privateId,origin+'/bookmarks/api/admin/preview/?id='+bookmark.id,origin+'/bookmarks/api/admin/preview/?id='+privateId+'&extra=1']){
   privateRedirectOverride=bad;
   assert.equal((await get('/bookmarks/view/?id='+privateId)).status,503);
 }
 privateRedirectOverride=null;
 assert.equal((await get('/bookmarks/api/admin/preview/?id='+privateId)).status,302);
 const shell=await get('/bookmarks/bookmark-preview-shell-v1/?id='+privateId);
 assert.equal(shell.status,200);
 assert.match(shell.headers.get('cache-control'),/no-store/);
 assert.match(shell.headers.get('x-robots-tag'),/noindex/);
 assert.equal(shell.headers.get('referrer-policy'),'no-referrer');
 const shellHtml=await shell.text();
 assert.match(shellHtml,/id="site-shell-css"/);
 assert.match(shellHtml,/<a href="\/bookmarks\/" aria-current="location">書籤<\/a>/);
 assert.match(shellHtml,/<article[^>]+id="notes-content"[^>]+data-bookmark-preview-shell="v1"[^>]+class="reading legacy-reading live-detail"[^>]*>\s*<\/article>/);
 assert.doesNotMatch(shellHtml,/rel="canonical"|giscus\.app|訂閱網站更新|Live bookmark fixture|00000000-0000-4000-8000-000000000001/);

 for(const p of ['/notes/editor/','/bookmarks/admin/quick/','/draft/','/drafts/private-slug/'])
  assert.equal((await get(p)).status,302,p);
 assert.equal((await get('/_staging-admin/notes/editor/')).status,404);
 const map=await get('/sitemap.xml');assert.equal(map.status,200);assert.match(await map.text(),/articles-sitemap\.xml/);
 assert.equal((await get('/articles-sitemap.xml')).status,200);
 const allBook=await get('/bookmarks/feed.xml');
 const recBook=await get('/bookmarks/recommended/feed.xml');
 assert.equal(allBook.status,200); assert.equal(recBook.status,200);
 assert.match(await allBook.text(),/<item><title>★ Live bookmark fixture<\/title>/);
 assert.match(await recBook.text(),/<item><title>Live bookmark fixture<\/title>/);
 const articleFeed=await get('/blogs/tags/ai/feed.xml'); assert.equal(articleFeed.status,200);
 assert.match(await articleFeed.text(),/副標題 fixture &amp;lt;safe&amp;gt; &amp;amp; text/);
 const feed=await get('/tags/ai/feed.xml');assert.equal(feed.status,200);assert.match(await feed.text(),/fixture-notes/);
 // The cache is 30 seconds at the edge; demonstrate publish/withdraw at a
 // fresh cache key without waiting or making any external writes.
 visible=false;
 assert.equal((await get('/notes/'+note.slug+'/')).status,404);
 assert.doesNotMatch(await (await get('/tags/ai/feed.xml')).text(),/fixture-notes/);
 console.log('Offline production Worker passed live-list bindings, legacy details, RSS, sitemap, draft and owner gates');
}finally{await m.dispose();}
