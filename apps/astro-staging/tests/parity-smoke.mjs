import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {XMLParser} from 'fast-xml-parser';
const root=new URL(process.env.STAGING_TEST_ORIGIN||'http://127.0.0.1:4328');
assert.ok(['127.0.0.1','localhost'].includes(root.hostname));
const parse=new XMLParser({ignoreAttributes:false,parseTagValue:false,processEntities:false});
const read=async(url)=>{
  const r=await fetch(new URL(url,root),{redirect:'manual'});
  assert.equal(r.status,200,url);
  assert.match(r.headers.get('x-robots-tag')||'',/noindex/,url);
  return r.text();
};
const itemList=xml=>{
  const rows=parse.parse(xml).rss.channel.item;
  return rows?Array.isArray(rows)?rows:[rows]:[];
};
const id=i=>typeof i.guid==='string'?i.guid:i.guid['#text'];
function pair(guid,date){return [guid,Date.parse(date)].join('|');}
const index=JSON.parse(await fs.readFile(new URL('../public/catalog/index.json',import.meta.url),'utf8'));
const bookmarksAI=JSON.parse(await fs.readFile(new URL('../public/catalog/bookmark-feeds/ai.json',import.meta.url),'utf8'));
assert.ok(bookmarksAI.some(x=>index.find(r=>r.kind==='bookmarks'&&r.slug===x.slug)?.archiveOnly),'AI fixture must exercise older-than-global entries');
const seen=itemList(await read('/bookmarks/tags/ai/feed.xml'));
assert.equal(seen.length,bookmarksAI.length);
assert.deepEqual(seen.map(i=>pair(id(i),i.pubDate)).sort(),bookmarksAI.map(i=>pair(i.guid,i.date)).sort());
const combined=itemList(await read('/feed.xml'));
const combinedExpected=index.filter(r=>r.kind==='notes'||r.kind==='blogs').sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.slug.localeCompare(b.slug)).slice(0,100);
assert.equal(combined.length,Math.min(combinedExpected.length,100));
assert.deepEqual(combined.map(i=>pair(id(i),i.pubDate)).sort(),combinedExpected.map(i=>pair(i.guid,i.date)).sort());
assert.ok(combined.every(i=>!i.link.includes('/bookmarks/')));
const filtered=await read('/projects/?q=eBird&category='+encodeURIComponent('賞鳥')+'&sort=name-asc');
assert.match(filtered,/顯示 2／[0-9]+ 個專案/);
assert.match(filtered,/data-project="eBird Scripts"/);
assert.match(filtered,/data-project="eBird 工具"/);
assert.doesNotMatch(filtered,/data-project="Tone Generator"|<script\b/);
const noMatches=await read('/projects/?q=nonexistentZZ');
assert.match(noMatches,/沒有符合條件的專案/);
assert.match(noMatches,/清除條件/);
console.log('Project search/filter/sort and native rendering; combined RSS and AI feed date/GUID parity passed.');
