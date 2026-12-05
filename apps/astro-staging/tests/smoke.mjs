import assert from 'node:assert/strict';
const local = process.env.STAGING_TEST_ORIGIN || 'http://127.0.0.1:4328';
const base = new URL(local);
assert.ok(['127.0.0.1','localhost'].includes(base.hostname), 'Smoke tests run against local isolated fixtures only');
async function fetchPath(path, status, options = {}) {
  const res = await fetch(new URL(path, base), { redirect: 'manual', ...options });
  assert.equal(res.status,status,path);
  assert.match(res.headers.get('x-robots-tag') ?? '', /noindex/, path);
  return res;
}
const pages = [
  ['/','data-render="ssr"'], ['/page/2/','測試文章'],
  ['/blogs/astro-fixture/','data-render="static"'], ['/notes/staging-note/','data-render="ssr"'],
  ['/bookmarks/staging-bookmark/','測試書籤'], ['/notes/tags/ai/','測試隨筆']
];
for (const [path, expected] of pages) {
  const html = await (await fetchPath(path,200)).text();
  assert.ok(html.includes(expected),path);
  assert.doesNotMatch(html, /<script\b|DRAFT MUST NOT LEAK/i,path);
}
for (const [path, required, forbidden] of [
  ['/feed.xml', ['article','note'], 'bookmark'],
  ['/tags/ai/feed.xml', ['article','note'], 'bookmark'],
  ['/blogs/feed.xml', ['article'], 'note'],
  ['/notes/tags/ai/feed.xml', ['note'], 'article'],
  ['/bookmarks/tags/ai/feed.xml', ['bookmark'], 'article'],
]) {
  const res = await fetchPath(path,200);
  assert.match(res.headers.get('content-type') ?? '', /^application\/rss\+xml/);
  const xml = await res.text();
  for(const kind of required) assert.ok(xml.includes('urn:staging:fixture:'+kind+':1'),path);
  assert.ok(!xml.includes('urn:staging:fixture:'+forbidden+':1'),path);
  assert.doesNotMatch(xml, /DRAFT MUST NOT LEAK/);
}
for (const [from,to] of [
  ['/blog/astro-fixture/','/blogs/astro-fixture/'],
  ['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],
  ['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml'],
]) {
  const res = await fetchPath(from,301);
  assert.equal(res.headers.get('location'),to);
  await fetchPath(to,200);
}
for(const path of ['/draft/','/drafts/','/notes/editor/','/bookmarks/admin/quick/']) await fetchPath(path,403);
for(const path of ['/notes/fixture-draft/','/unimplemented/']) await fetchPath(path,404);
await fetchPath('/notes/staging-note/',405,{method:'POST'});
const robot = await (await fetchPath('/robots.txt',200)).text();
assert.match(robot, /Disallow: \//);
console.log('Worker HTTP smoke passed: static/SSR HTML, pagination, RSS scopes, redirects, draft/admin isolation, noindex.');
