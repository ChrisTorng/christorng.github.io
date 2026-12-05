import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entries } from '../src/lib/fixtures.mjs';
import { route, rss } from '../src/lib/routes.mjs';
const origin = 'https://blog-staging.christorng.idv.tw';
const at = p => route(new URL(p, origin));
test('legacy article and RSS routes resolve within staging', () => {
  for (const [from,to] of [
    ['/blog/','/blogs/'], ['/blog/page/2/','/blogs/page/2/'], ['/blog/a%20b/?x=1','/blogs/a%20b/?x=1'],
    ['/notes/all/feed.xml','/feed.xml'], ['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],
    ['/notes/feed.xml?tag=ai','/notes/tags/ai/feed.xml'], ['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml'],
    ['/tags/%E9%9F%B3%E6%A8%82/feed.xml','/blogs/tags/music/feed.xml'],
  ]) assert.equal(at(from).redirect,to,from);
  assert.equal(at('/notes/feed.xml?tag=https://example.com').status,404);
  assert.equal(at('/%zz').status,400);
});
test('fixture visibility and feed scopes', () => {
  assert.deepEqual(entries().map(e=>e.kind),['notes','blogs']);
  assert.deepEqual(entries('bookmarks','ai').map(e=>e.kind),['bookmarks']);
  assert.equal(entries('notes','future').length,0);
  for (const path of ['/draft/','/drafts/','/notes/editor/','/notes/api/admin/export','/bookmarks/admin/quick/','/bookmarks/api']) assert.equal(at(path).status,403,path);
  const xml = rss(entries(),origin,'/feed.xml','<scope>');
  assert.match(xml, /&lt;scope&gt;/);
  assert.match(xml, /urn:staging:fixture:article:1/);
  assert.doesNotMatch(xml, /DRAFT MUST NOT LEAK|fixture:bookmark/);
});
