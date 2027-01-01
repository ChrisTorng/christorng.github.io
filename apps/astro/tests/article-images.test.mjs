import test from 'node:test';
import assert from 'node:assert/strict';
import {compatibilityImageUrl,responsiveArticleHtml,responsiveManifestForHtml, ASSET_ORIGIN} from '../src/lib/article-images.mjs';
import manifest from '../../../data/responsive-images.json' with {type:'json'};

const key='/blog-assets/images/2026/Cover%2C%20Art.png';
const url=ASSET_ORIGIN+'/images/2026/Cover,%20Art.png';
const mk=(width,bytes,ext='avif')=>({src:'/blog-assets/responsive/2026/Cover%2C%20Art-'+width+'w.'+ext,width,height:width/2,bytes});
const row={width:1600,height:800,bytes:500000,hasAlpha:false,animated:false,formats:{avif:[mk(320,30000),mk(768,80000),mk(1024,110000)],jpeg:[mk(768,90000,'jpg'),mk(1024,140000,'jpg')]}};
const registry={[key]:row};
const body='<p><img src="'+url+'" alt="detail &amp; clarity"></p>';

test('responsive source sizes, efficient fallback, original link and accessible description',()=>{
  const out=responsiveArticleHtml(body,registry);
  assert.ok(out.includes('href="'+ASSET_ORIGIN+'/images/2026/Cover%2C%20Art.png"'));
  assert.ok(out.includes('aria-label="開啟原圖：detail &amp; clarity"'));
  assert.ok(out.includes('image/avif'));
  assert.ok(out.includes('320w, '+ASSET_ORIGIN+'/responsive/2026/Cover%2C%20Art-768w.avif 768w'));
  assert.ok(out.includes('sizes="(max-width: 53rem) calc(100vw - 2rem), 49rem"'));
  assert.ok(out.includes('<img src="'+ASSET_ORIGIN+'/responsive/2026/Cover%2C%20Art-1024w.jpg" alt="detail &amp; clarity" width="1600" height="800">'));
  assert.equal(compatibilityImageUrl(url,registry),ASSET_ORIGIN+'/responsive/2026/Cover%2C%20Art-1024w.jpg');
});
test('do not flatten transparency or replace an animated or unknown original',()=>{
  const alpha={[key]:{...row,hasAlpha:true}};
  assert.match(responsiveArticleHtml(body,alpha),/image\/avif/);
  assert.doesNotMatch(responsiveArticleHtml(body,alpha),/image\/jpeg/);
  assert.equal(compatibilityImageUrl(url,alpha),null);
  for(const meta of [{...row,animated:true},{...row,hasAlpha:null},{...row,bytes:0}]){
    assert.equal(responsiveArticleHtml(body,{[key]:meta}),body);
    assert.equal(compatibilityImageUrl(url,{[key]:meta}),null);
  }
});
test('no variant for unsupported paths, static markup, bad dimensions or tiny size gains',()=>{
  assert.equal(responsiveArticleHtml(body,{}),body);
  const foreign=body.replace(ASSET_ORIGIN,'https://example.com');
  assert.equal(responsiveArticleHtml(foreign,registry),foreign);
  const signature=body.replace('.png"', '.png?variant=print"');
  assert.equal(responsiveArticleHtml(signature,registry),signature);
  const badEntries=[
    {...row,formats:{avif:[{...mk(1024,70000),src:'/blog-assets/responsive/other-image.avif'}]}},
    {...row,formats:{avif:[{...mk(1024,70000),height:20}]}},
    {...row,formats:{avif:[mk(1024,480000)]}},
    {...row,formats:{avif:[mk(320,30000)]}},
  ];
  for(const x of badEntries)assert.equal(responsiveArticleHtml(body,{[key]:x}),body);
  for(const x of ['<picture>'+body+'</picture>','<pre>'+body+'</pre>','<!-- '+body+' -->',
    body.replace('<img','<img srcset="/authors-own.gif 1x"')])assert.equal(responsiveArticleHtml(x,registry),x);
  const alreadyLinked=responsiveArticleHtml('<a href="/authors-link/">'+body+'</a>',registry);
  assert.match(alreadyLinked,/^<a href="\/authors-link\/">/);
  assert.equal((alreadyLinked.match(/<a\b/g)||[]).length,1);
  assert.match(alreadyLinked,/article-responsive-picture/);
});
test('existing Tokenmaxxing AVIF saves bytes while original stays public',()=>{
  const src=Object.keys(manifest).find(s=>s.includes('May%2031')&&s.includes('08_15_56'));
  assert.ok(src);
  const entry=manifest[src];
  assert.ok(entry.bytes>=2_000_000);
  {
    const v=entry.formats.avif.find(x=>x.width===1024);
    assert.ok(v?.bytes>0&&v.bytes<entry.bytes*.1);
  }
  const out=responsiveArticleHtml('<img src="'+src+'" alt="AI Token">',manifest);
  assert.match(out,/picture.+1024w\.avif 1024w/);
  assert.match(out,/href="https:\/\/assets\.christorng\.idv\.tw\/images\/2026\//);
});

test('live notes fetch the public index only for a missing owned original',async()=>{
  let requests=0;
  const fetcher=async(url)=>{requests++;assert.equal(url,ASSET_ORIGIN+'/responsive-images.json');return new Response(JSON.stringify(registry));};
  assert.equal(await responsiveManifestForHtml(registry,[body],fetcher),registry);
  assert.equal(requests,0);
  const fetched=await responsiveManifestForHtml({},[body],fetcher);
  assert.equal(requests,1);
  assert.match(responsiveArticleHtml(body,fetched),/image\/avif/);
});
