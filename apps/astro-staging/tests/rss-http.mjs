import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {XMLParser, XMLValidator} from 'fast-xml-parser';

const base=new URL(process.env.BLOG_STAGE_TEST_URL||'http://127.0.0.1:4328');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname),'Only the isolated Worker may be tested');
const catalog=new URL('../dist/client/catalog/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,catalog),'utf8'));
const rows=await read('index.json');
const archivedBodies=await read('feed-bodies.json');
const tags=new Map((await read('api-bookmark-tags.json')).map(x=>[x.id,x.name_zh||x.name]));
const names={ai:'AI',future:'未來趨勢',music:'音樂',english:'English',personal:'個人'};
const labels={'':'文章與隨筆',blogs:'文章',notes:'隨筆',bookmarks:'書籤'};
const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false,trimValues:false});
const array=x=>x==null?[]:Array.isArray(x)?x:[x];
const get=path=>fetch(new URL(path,base),{redirect:'manual',signal:AbortSignal.timeout(30000)});
let feeds=0,entries=0;
for(const [kind,label] of Object.entries(labels)){
  const scope=rows.filter(x=>kind?x.kind===kind:x.kind!=='bookmarks');
  const topics=[...new Set([...(kind==='bookmarks'?[]:Object.keys(names)),...scope.flatMap(x=>x.tags)])];
  for(const topic of ['',...topics]){
    const section='/'+[kind,topic?'tags/'+topic:null].filter(Boolean).map(x=>x+'/').join('');
    const feedPath=section+'feed.xml';
    const tagName=(kind==='bookmarks'&&tags.get(topic))||names[topic]||topic;
    const title=topic?tagName+' · '+label:'所有'+label;
    const res=await get(feedPath);
    assert.equal(res.status,200,feedPath);
    assert.match(res.headers.get('content-type'),/^application\/rss\+xml;.*utf-8/i,feedPath);
    const xml=await res.text();
    assert.equal(XMLValidator.validate(xml),true,feedPath);
    const doc=parser.parse(xml).rss.channel;
    assert.equal(doc.title,title+' | ChrisTorng 學習天地',feedPath);
    assert.equal(doc.description,'ChrisTorng 學習天地：'+title,feedPath);
    assert.equal(doc.link,base.origin+section,feedPath);
    assert.deepEqual(doc['atom:link'],{'@_href':base.origin+feedPath,'@_rel':'self','@_type':'application/rss+xml'},feedPath);
    const page=await get(section);
    assert.equal(page.status,200,section);
    await page.body.cancel();
    let source=scope;
    if(kind==='bookmarks'&&topic){
      try{source=await read('bookmark-feeds/'+topic+'.json');}catch(e){if(e.code!=='ENOENT')throw e;}
    }
    const wanted=source.filter(x=>!x.archiveOnly&&(!topic||x.tags.includes(topic)))
      .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.slug.localeCompare(b.slug)).slice(0,kind==='blogs'?20:100);
    const items=array(doc.item);
    assert.equal(items.length,wanted.length,feedPath);
    for(let n=0;n<items.length;n++){
      const got=items[n],row=wanted[n],p='/'+row.kind+'/'+row.slug+'/';
      assert.equal(got.link,base.origin+p,feedPath);
      assert.equal(got.guid['#text'],row.guid,p);
      assert.equal(got.guid['@_isPermaLink'],String(Boolean(row.permalink)),p);
      assert.equal(Date.parse(got.pubDate),Math.floor(Date.parse(row.date)/1000)*1000,p);
      assert.deepEqual(array(got.category),row.kind==='bookmarks'?row.tags:[...new Set(row.tags.map(t=>names[t]||Object.values(names).find(n=>n===t)).filter(Boolean))],p);
      if(row.kind==='blogs')for(const tag of array(got.category))assert.ok(got['content:encoded']?.includes('#'+tag),p+' visible tag');
      const body=row.body||archivedBodies[row.kind+'/'+row.slug];
      if(body)assert.ok(got['content:encoded']?.trim().length,p+' body');
    }
    feeds++;entries+=items.length;
  }
}
for(const [old,to] of [
  ['/notes/all/feed.xml','/feed.xml'],['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],
  ['/notes/feed.xml?tag=ai','/notes/tags/ai/feed.xml'],['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml'],
  ['/tags/%E9%9F%B3%E6%A8%82/feed.xml','/blogs/tags/music/feed.xml'],
]){
  const r=await get(old);
  assert.equal(r.status,301,old);
  assert.equal(r.headers.get('location'),to,old);
  await r.body?.cancel();
}
console.log('RSS HTTP verified:',feeds,'scopes;',entries,'entries; 5 legacy redirects');
