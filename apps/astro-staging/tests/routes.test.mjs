import assert from 'node:assert/strict';
import { test } from 'node:test';
import { route, rss } from '../src/lib/routes.mjs';
const origin = 'https://blog-staging.christorng.idv.tw';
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
