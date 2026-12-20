// Review only the compile-time public snapshot. Do not send this exhaustive
// matrix to production or to an Access-protected remote worker.
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {XMLParser} from 'fast-xml-parser';

const base=new URL(process.env.STAGING_TEST_ORIGIN||'http://127.0.0.1:4328');
assert.deepEqual([base.protocol,base.hostname,base.pathname,base.search],['http:','127.0.0.1','/','']);
assert.ok(!base.username&&!base.password);
const catalog=process.env.STAGING_PUBLIC_CATALOG
  ? pathToFileURL(resolve(process.env.STAGING_PUBLIC_CATALOG)+'/')
  : new URL('../public/catalog/',import.meta.url);
const fixture=async file=>JSON.parse(await readFile(new URL(file,catalog),'utf8'));
const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false});
const array=x=>x==null?[]:Array.isArray(x)?x:[x];
const rows=await fixture('index.json');
const route=r=>'/'+r.kind+'/'+r.slug+'/';
const grouped=Object.groupBy(rows,r=>r.kind);
const {blogs=[],notes=[],bookmarks=[]}=grouped;
assert.ok(blogs.length>=75&&notes.length>=4&&bookmarks.length>=1000);
const unique=new Set(rows.map(route));
assert.equal(unique.size,rows.length,'Duplicate canonical item URLs');
async function check(path,status=200,location=null){
  const r=await fetch(new URL(path,base),{redirect:'manual',signal:AbortSignal.timeout(30000)});
  assert.equal(r.status,status,path);
  assert.match(r.headers.get('x-robots-tag')??'',/noindex/,path);
  assert.equal(r.headers.get('location'),location,path);
  return r.text();
}
const canonical=(html,path)=>assert.match(html,new RegExp('rel="canonical" href="[^"]+'+path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"'),path);
const tasks=[];
for(const {kind,slug,id} of rows){
  const target=route({kind,slug});
  tasks.push([target,200,null,true]);
  if(kind==='blogs'){
    tasks.push(['/blog/'+slug+'/',301,target]);
    const old=slug.replace(/^(\d{4})\d{4}-/,'$1/');
    if(old!==slug)tasks.push(['/blog/'+old+'/',301,target]);
  }else{
    assert.ok(id&&/^[a-f0-9-]{1,80}$/i.test(id),target+' public legacy ID');
    tasks.push(['/'+kind+'/view/?id='+encodeURIComponent(id),308,target],['/'+kind+'/'+id+'/',308,target]);
  }
}
const oldBookmarks=await fixture('bookmark-aliases.json');
for(const [old,slug] of Object.entries(oldBookmarks)){
  const target='/bookmarks/'+slug+'/';
  assert.ok(unique.has(target),target);
  tasks.push(['/bookmarks/'+old+'/',308,target]);
}
for(let page=1;page<=Math.ceil(blogs.length/20);page++){
  tasks.push(['/blog/page/'+page+'/',301,page===1?'/blogs/':'/blogs/page/'+page+'/']);
  const body=await check(page===1?'/blogs/':'/blogs/page/'+page+'/');
  const list=body.match(/<ul class="story-list">([\s\S]*?)<\/ul>/)?.[1]||'';
  const headings=[...list.matchAll(/<h2 class="entry-list-title"><a href="([^"]+)"/g)].map((m)=>m[1]);
  assert.equal(headings.length,Math.min(20,blogs.length-(page-1)*20),'Article page '+page);
  assert.equal(new Set(headings).size,headings.length,'Article-page target duplication '+page);
  assert.ok(headings.every(path=>path.startsWith('/blogs/')&&unique.has(path)),'Article-page canonical targets '+page);
}
for(const path of ['/blog/page/999/','/blog/not-a-published-post/','/notes/view/?id=20200101-0000000000',
                   '/bookmarks/00000000-0000-4000-b000-000000000000/','/notes/does-not-exist/',
                   '/about/unlisted-page/','/tags/not-a-known-category/','/bookmarks/tags/not-a-known-category/feed.xml'])
  tasks.push([path,404]);
for(const [path,to] of [
  ['/blog/'+blogs[0].slug+'/?utm_source=previous%20newsletter',route(blogs[0])+'?utm_source=previous%20newsletter'],
  ['/bookmarks/?tag=%61i&q=%E6%90%9C%E5%B0%8B&page=2','/bookmarks/tags/ai/?q=%E6%90%9C%E5%B0%8B&page=2'],
  ['/notes/?tag=%61i&q=note','/notes/tags/ai/?q=note'],
  ['/tags/%E9%9F%B3%E6%A8%82/feed.xml','/blogs/tags/music/feed.xml'],
  ['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],
  ['/notes/feed.xml?tag=%61i','/notes/tags/ai/feed.xml'],
  ['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml']
])tasks.push([path,301,to]);
assert.match(await check('/about/public-piano/'),/公共鋼琴彈奏/);
assert.match(await check('/about/'),/id="音樂歷程"/);
assert.match(await check('/projects/'),/顯示 40／40 個專案/);
let cursor=0;
await Promise.all(Array.from({length:8},async()=>{
 while(cursor<tasks.length){
   const [path,status,target,canonicalItem]=tasks[cursor++];
   const html=await check(path,status,target??null);
   if(canonicalItem)canonical(html,path);
 }
}));
const notePaths=notes.map(route);
const sitemap=async path=>array(parser.parse(await check(path)).urlset.url).map(x=>new URL(x.loc,base).pathname);
const main=await sitemap('/sitemap.xml');
assert.equal(new Set(main).size,main.length);
assert.deepEqual([...main].sort(),[...unique,'/','/blogs/','/notes/','/bookmarks/','/projects/','/about/','/about/public-piano/'].sort());
assert.deepEqual((await sitemap('/notes/sitemap.xml')).sort(),[...notePaths,'/notes/'].sort());
assert.deepEqual((await sitemap('/bookmarks/sitemap.xml')).sort(),[...bookmarks.map(route),'/bookmarks/'].sort());
console.log('Canonical/legacy matrix:',rows.length,'canonical items;',tasks.filter(t=>t[1]===301||t[1]===308).length,'direct redirects;',oldBookmarks&&Object.keys(oldBookmarks).length,'verified former bookmark slug(s), plus three complete sitemaps.');

const pair=(guid,date)=>guid+'|'+Date.parse(date);
const feed=async path=>{
 const xml=await check(path);
 const doc=parser.parse(xml).rss.channel;
 assert.equal(doc['atom:link']['@_href'],base.origin+path,'Feed self '+path);
 const list=array(doc.item);
 for(const i of list){
  const u=new URL(i.link);
  assert.equal(u.origin,base.origin,path);
  assert.ok(unique.has(u.pathname),path+' -> '+u.pathname);
  assert.ok(Number.isFinite(Date.parse(i.pubDate)),path);
 }
 return list.map(i=>pair(typeof i.guid==='string'?i.guid:i.guid['#text'],i.pubDate)).sort();
};
const tags=(await readdir(new URL('bookmark-feeds/',catalog))).filter(n=>/^[a-z0-9-]+\.json$/.test(n));
assert.ok(tags.length>=20);
for(const file of tags){
 const source=await fixture('bookmark-feeds/'+file);
 const slug=file.slice(0,-5);
 const expected=source.filter(x=>x.tags.includes(slug)).map(x=>pair(x.guid,x.date)).sort();
 assert.deepEqual(await feed('/bookmarks/tags/'+slug+'/feed.xml'),expected,slug);
}
await feed('/feed.xml');
await feed('/notes/feed.xml');
await feed('/blogs/feed.xml');
await feed('/bookmarks/feed.xml');
console.log('RSS self and canonical targets checked for four base + '+tags.length+' bookmark category feeds; public GUID/date parity checked for every captured category item.');
