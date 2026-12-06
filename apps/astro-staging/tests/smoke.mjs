import assert from 'node:assert/strict';
const base=new URL(process.env.STAGING_TEST_ORIGIN || 'http://127.0.0.1:4328');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname),'Use local isolated smoke target');
async function read(p,s=200,opt={}){
  const r=await fetch(new URL(p,base),{redirect:'manual',...opt});
  assert.equal(r.status,s,p);
  assert.match(r.headers.get('x-robots-tag')??'',/noindex/,p);
  return r;
}
const assertTrustedShell=(html,path)=>{
  assert.doesNotMatch(html,/javascript:|\bonerror=/i,path);
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length,2,path+' known shell scripts only');
  assert.match(scripts[0][2],/^try\{const t=localStorage\.getItem\('theme'\)/);
  assert.match(scripts[1][1],/src="\/_original-ui\/shell\.mjs"/);
  const frames=[...html.matchAll(/<iframe\b[^>]*\bsrc="([^"]+)"/gi)].map(x=>x[1]);
  assert.ok(frames.every(x=>x==='/_original-ui/kit.html'||/^https:\/\/giscus\.app\/zh-TW\/widget\?/.test(x)||/^https:\/\/www\.youtube\.com\/embed\/[A-Za-z0-9_-]{11}$/.test(x)),path+' trusted embeds only');
};
const rows=await (await read('/catalog/index.json')).json();
const row=kind=>rows.find(x=>x.kind===kind);
const firstArticle=row('blogs');
assert.ok(rows.filter(r=>r.kind==='blogs').length>=75);
const pages=['/','/page/2/','/blogs/','/notes/','/bookmarks/','/bookmarks/page/2/','/projects/','/about/','/tags/ai/','/blogs/?q=AI',
  ...['blogs','notes','bookmarks'].map(k=>'/'+k+'/'+row(k).slug+'/')];
for(const path of pages){
  const html=await (await read(path)).text();
  assert.match(html,/ChrisTorng 學習天地/,path);
  assertTrustedShell(html,path);
  assert.doesNotMatch(html,/href="\/(?:notes\/editor|bookmarks\/admin|staging-copy|drafts)(?:[\/?"]|$)|notes\/api\/session/);

  if(path==='/blogs/'+firstArticle.slug+'/')assert.match(html,/data-render="static"/);
}
const cases=[['/feed.xml',['blogs','notes']],['/tags/ai/feed.xml',['blogs','notes']],['/blogs/feed.xml',['blogs']],
 ['/notes/feed.xml',['notes']],['/bookmarks/tags/ai/feed.xml',['bookmarks']]];
for(const [path,kinds] of cases){
  const r=await read(path);assert.match(r.headers.get('content-type'),/^application\/rss\+xml/);
  const xml=await r.text();assert.match(xml,/<content:encoded>/);
  if(kinds.includes('blogs')) assert.match(xml,/<guid isPermaLink="true">https:\/\/christorng\.idv\.tw\/blog\//);
  const targets=[...xml.matchAll(/<item><title>[^<]*<\/title><link>[^<]*?\/(blogs|notes|bookmarks)\//g)].map(x=>x[1]);
  assert.deepEqual([...new Set(targets)].sort(),kinds.sort(),path);
}
for(const [from,to] of [
 ['/blog/', '/blogs/'],['/blog/page/2/','/blogs/page/2/'],['/blog/'+firstArticle.slug+'/','/blogs/'+firstArticle.slug+'/'],
 ['/notes/all/feed.xml?tag=ai','/tags/ai/feed.xml'],['/bookmarks/feed.xml?tag=ai','/bookmarks/tags/ai/feed.xml']]){
 const r=await read(from,301);assert.equal(r.headers.get('location'),to);await read(to);
}
assert.equal((await read('/draft/',301)).headers.get('location'),'/drafts/');
await read('/drafts/',401);
for(const p of ['/notes/editor/','/bookmarks/admin/quick/'])await read(p,401);
await read('/blog/nonexistent-test/',404);
await read('/does-not-exist/',404);
assert.equal((await read('/tags/',301)).headers.get('location'),'/');
await read('/tags/ai/');
await read('/tags/ai/feed.xml');
await read('/notes/',405,{method:'POST'});
await read('/sitemap.xml');await read('/articles-index.json');await read('/robots.txt');
console.log('Public rehearsal passed:',pages.length,'HTML routes,',cases.length,'feeds, 5 redirects, and isolation checks.');

// The production userscript must not be used against a live staging ingest API.
await read('/bookmarks/api/ingest/status',403);
for(const path of ['/bookmarks/api/ingest','/bookmarks/api/ingest/preview','/bookmarks/api/ingest/remove'])
  await read(path,405,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
console.log('BetaCats live ingestion, observations and writes are denied on staging.');

// Recover original typed video embeds without enabling arbitrary snapshot scripts/iframes.
const piano=await (await read('/blogs/20260330-my-piano/')).text();
for(const name of ['three-hands-piano','la-campanella-opening'])
  assert.ok(piano.includes(`<video src="https://media.christorng.idv.tw/piano/video/${name}.mp4"`),name);
assert.equal((piano.match(/<video\b[^>]*\bcontrols\b[^>]*preload="none"/g)||[]).length,2);
assert.match(piano,/src="https:\/\/www\.youtube\.com\/embed\/DhJXYy0deJE"/);
assertTrustedShell(piano,"my-piano");
const audio=await (await read('/blogs/20250223-breezyvoice-taiwanese-accent-speech/')).text();
const samples=audio.match(/<audio\b[^>]*>/g)||[];
assert.equal(samples.length,7);
assert.ok(samples.every(x=>x.includes(' preload="none"') && x.includes(' controls')));
const course=await (await read('/blogs/20250409-advanced-github-copilot-recording/')).text();
assert.match(course,/src="https:\/\/www\.youtube\.com\/embed\/gnXLUEJocJA"/);
assertTrustedShell(course,"copilot course");
const pianoPage=await (await read('/about/public-piano/')).text();
assertTrustedShell(pianoPage,'public piano');
assert.match(pianoPage,/href="mailto:piano@christorng\.idv\.tw\?subject=/);
assert.doesNotMatch(pianoPage,/\/cdn-cgi\/l\/email-protection|在 YouTube 觀看：/);
if(!process.env.BLOG_ARTICLE_CANDIDATE) assert.equal((pianoPage.match(/src="https:\/\/www\.youtube\.com\/embed\//g)||[]).length,6);
assert.match(pianoPage,/href="\/static\/favicons\/favicon.ico"/);
assert.match(pianoPage,/id="comment"/);
assert.match(pianoPage,/data-social="github"/);
assert.match(pianoPage,/src="\/_original-ui\/kit.html"/);
assert.match(pianoPage,/term=about%2Fpublic-piano%2F/);
await read('/static/favicons/favicon.ico');
const search=await (await read('/search.json')).json();
assert.ok(search.length>=75&&search.every(x=>!x.draft&&x.slug&&x.title));
console.log('Original shell parity: favicon, correct contact link, original iframe players, Kit, Giscus and footer. No external forms submitted.');
