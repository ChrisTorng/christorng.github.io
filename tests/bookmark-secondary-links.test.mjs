import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {secondarySourceLinks} from '../public/bookmarks/source-meta.mjs';
const item={url:'https://example.org/story',redirect_url:'https://example.com/reading',redirect_title:'原作者標題',references:[
 {url:'https://example.com/reading',title:'Duplicate'},{url:'https://news.ycombinator.com/item?id=123',title:'Discussion title',kind:'hacker-news'},
 {url:'https://example.net/original',title:'我的原文 <title>'},{url:'javascript:alert(1)',title:'Do not render'}]};
test('source metadata renders titles, HN discussion and no duplicate or unsafe links',()=>{
 const html=secondarySourceLinks(item);
 assert.match(html,/替代網址：原作者標題/);
 assert.match(html,/Hacker News 留言：Discussion title/);
 assert.match(html,/我的原文 &lt;title&gt;/);
 assert.doesNotMatch(html,/Duplicate|javascript:/);
 assert.equal((html.match(/target="_blank"/g)||[]).length,3);
});
test('quick and full cards show the source links before the summary',()=>{
 for(const [name,summary] of [['admin-quick.js','+summaryMarkup(b)'],['admin.js',"+thumb(b.image_url"]]){
  const js=readFileSync(new URL('../public/bookmarks/'+name,import.meta.url),'utf8');
  assert.ok(js.indexOf('secondarySourceLinks(b)')<js.indexOf(summary,js.indexOf('secondarySourceLinks(b)')));
 }
});
