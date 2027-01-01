import assert from 'node:assert/strict';
import { test } from 'node:test';
import {articleDetailsCompatibility} from '../src/lib/article-compat-outputs.mjs';
import { route, rss } from '../src/lib/routes.mjs';
const origin = 'http://127.0.0.1:4321';
const at = p => route(new URL(p, origin));
test('legacy route compatibility', () => {
  assert.equal(at('/blog/20260516-tokenmaxxing/').oldArticle,'/blog/20260516-tokenmaxxing');
  assert.equal(at('/blog/2026/tokenmaxxing/').oldArticle,'/blog/2026/tokenmaxxing');
  for (const [from,to] of [
    ['/notes/all/feed.xml','/feed.xml'], ['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],
    ['/notes/?tag=ai&q=source','/notes/tags/ai/?q=source'],
    ['/notes/feed.xml?tag=ai','/notes/tags/ai/feed.xml'], ['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml'],
    ['/tags/%E9%9F%B3%E6%A8%82/feed.xml','/blogs/tags/music/feed.xml'],
  ]) assert.equal(at(from).redirect,to,from);
  assert.equal(at('/notes/feed.xml?tag=https://example.com').status,404);
  assert.equal(at('/%zz').status,400);
  assert.equal(at('/notes/').kind,'notes');
  assert.equal(at('/notes/tags/ai/page/2/').page,2);
  assert.equal(at('/draft/').redirect,'/drafts/');
  for (const path of ['/drafts/','/notes/editor/','/notes/api/admin/export','/bookmarks/admin/quick/','/bookmarks/api'])
    assert.equal(at(path).status,403,path);
});
test('RSS keeps stable identifiers and publish dates while moving links', () => {
  const guid = 'https://christorng.idv.tw/blog/legacy/';
  const xml = rss([{kind:'blogs',slug:'legacy',title:'A & B',guid,permalink:true,date:'2026-05-31T00:00:00Z',body:'<p>full body</p>',tags:['ai']}],origin,'/feed.xml','<scope>');
  assert.match(xml,/&lt;scope&gt;/);
  assert.match(xml,/isPermaLink="true">https:\/\/christorng.idv.tw\/blog\/legacy\//);
  assert.ok(xml.includes(origin+'/blogs/legacy/'));
  assert.match(xml,/Sun, 31 May 2026 00:00:00 GMT/);
  assert.match(xml,/&lt;p&gt;full body&lt;\/p&gt;/);
});

test('article and note categories have human names, never preferences; bookmark vocabulary is independent',()=>{
  const base={slug:'test',title:'Test',date:'2026-12-07T00:00:00Z',guid:'stable',body:'<p>Body</p>'};
  const item=(kind,tags,extra={})=>({...base,kind,tags,...extra});
  const xml=rss([item('blogs',['ai','AI','future','personal','pref:all','topic:ai','全部']),item('notes',['AI','future']),item('bookmarks',['人工智慧']),item('blogs',['music'],{draft:true,guid:'private'}),item('blogs',[],{guid:'untagged'})],origin,'/feed.xml','All');
  assert.deepEqual([...xml.matchAll(/<category>(.*?)<\/category>/g)].map(m=>m[1]),['AI','未來趨勢','個人','AI','未來趨勢','人工智慧']);
  assert.match(xml,/\/blogs\/tags\/ai\/&quot;&gt;#AI/);
  assert.match(xml,/\/blogs\/tags\/personal\/&quot;&gt;#個人/);
  assert.doesNotMatch(xml,/private|pref:|topic:|全部/);
  assert.match(xml,/<guid isPermaLink="false">untagged<\/guid>/);
});

test('article RSS preserves the title and canonical item metadata without a repeated media link',()=>{
  const article={kind:'blogs',slug:'test',title:'1 < 2 & 3',guid:'stable',permalink:false,date:'2026-12-07T00:00:00Z',tags:['ai'],body:'<p>保留文章內容</p>'};
  const note={...article,kind:'notes',slug:'note',body:'<p>原本的隨筆內容</p>'};
  const xml=rss([article,note],origin,'/feed.xml','All');
  const bodies=[...xml.matchAll(/<content:encoded>(.*?)<\/content:encoded>/g)].map(x=>x[1]);
  assert.match(bodies[0],/^&lt;div class=&quot;entry-meta&quot;&gt;&lt;time[^>]*&gt;2026\/12\/7&lt;\/time&gt; &lt;span class=&quot;entry-tags&quot;&gt;/);
  assert.match(bodies[0],/&lt;h1&gt;1 &amp;lt; 2 &amp;amp; 3&lt;\/h1&gt;/);
  assert.doesNotMatch(xml,/完整媒體及互動線上網頁/);
  assert.match(bodies[0],/保留文章內容/);
  assert.equal(bodies[1],'&lt;p&gt;原本的隨筆內容&lt;/p&gt;&lt;p&gt;&lt;a href=&quot;'+origin+'/notes/note/&quot;&gt;在網站閱讀本文並留言&lt;/a&gt;&lt;/p&gt;');
  assert.match(xml,/<link>[^<]*\/blogs\/test\/<\/link><guid isPermaLink="false">stable<\/guid>/);
});

test('article RSS displays only a nonblank subtitle and escapes it for both reading modes',()=>{
  const article={kind:'blogs',slug:'with-title',title:'Test',subtitle:' 第二行 <em> & text ',guid:'stable',date:'2026-12-07T00:00:00Z',body:'<p>Full text</p>',summary:'Summary',tags:[]};
  const absent={...article,slug:'without-title',subtitle:'  '};
  const note={...article,kind:'notes',slug:'note'};
  const xml=rss([article,absent,note],origin,'/feed.xml','All');
  assert.equal(xml.match(/class=&quot;article-subtitle&quot;/g)?.length,1);
  assert.match(xml,/&lt;h1&gt;Test&lt;\/h1&gt;&lt;p class=&quot;article-subtitle&quot;&gt;第二行 &amp;lt;em&amp;gt; &amp;amp; text&lt;\/p&gt;/);
  assert.match(xml,/<description>第二行 &amp;lt;em&amp;gt; &amp;amp; text\n\nSummary<\/description>/);
  assert.equal(xml.match(/<description>Summary<\/description>/g)?.length,2);
});

test('article RSS and Kit detail use the audited JPEG without rewriting links, transparent PNG or bookmarks',()=>{
  const jpegPath='/blog-assets/responsive/example/cover%20photo-768w.jpg';
  const jpeg='https://assets.christorng.idv.tw/responsive/example/cover%20photo-768w.jpg';
  const original='https://assets.christorng.idv.tw/images/example/cover%20photo.png';
  const transparent='https://assets.christorng.idv.tw/images/example/fine-diagram.png';
  const registry={
    '/blog-assets/images/example/cover%20photo.png':{width:1024,height:768,bytes:500000,hasAlpha:false,animated:false,formats:{jpeg:[{src:jpegPath,width:768,height:576,bytes:32000}]}},
    '/blog-assets/images/example/fine-diagram.png':{width:1024,height:768,bytes:500000,hasAlpha:true,animated:false,formats:{jpeg:[{src:jpegPath,width:768,height:576,bytes:32000}]}}
  };
  const markup='<a href="'+original+'"><picture><source srcset="https://assets.christorng.idv.tw/responsive/example/cover.avif"><img src="'+original+'" alt="cover image"></picture></a><img src="'+transparent+'" alt="transparent">'+'<img src="https://example.org/external.webp" alt="original external">';
  const detail=articleDetailsCompatibility(markup,registry);
  assert.ok(detail.includes('data-compat-src="'+jpeg+'"'));
  assert.ok(detail.includes('src="'+original+'"'));
  assert.equal(articleDetailsCompatibility(detail,registry),detail);
  const rows=[{kind:'blogs',slug:'fixture',title:'Article fixture',date:'2026-12-20',guid:'article-guid',permalink:false,tags:[],body:markup}];
  const feed=rss(rows,'https://christorng.idv.tw','/blogs/feed.xml','文章',registry);
  assert.ok(feed.includes('src=&quot;'+jpeg+'&quot;'));
  assert.ok(feed.includes('href=&quot;'+original+'&quot;'));
  assert.ok(feed.includes('src=&quot;'+transparent+'&quot;'));
  assert.ok(feed.includes('src=&quot;https://example.org/external.webp&quot;'));
  assert.doesNotMatch(feed,/srcset=|data-compat-src|cover\.avif/);
  assert.ok(rss([{...rows[0],kind:'bookmarks'}],'https://christorng.idv.tw','/bookmarks/feed.xml','書籤',registry).includes('cover.avif'));
});
