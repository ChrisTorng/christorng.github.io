import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import manifest from '../../../data/responsive-images.json' with {type:'json'};
import {responsiveArticleHtml,ASSET_ORIGIN} from '../src/lib/article-images.mjs';
const require=createRequire(join(process.env.BETACATS_BROWSER_DEPS,'package.json'));
const {chromium}=require('playwright-core');
const bin=require('@sparticuz/chromium');
const browser=await chromium.launch({executablePath:await bin.executablePath(),args:['--no-sandbox','--disable-dev-shm-usage']});
const css=await readFile(new URL('../src/styles/site.css',import.meta.url),'utf8');
const key=Object.keys(manifest).find(s=>s.includes('May%2031')&&s.includes('08_15_56'));
assert.ok(key);
const original=ASSET_ORIGIN+key.slice('/blog-assets'.length);
const unlisted=ASSET_ORIGIN+'/images/2026/unlisted-original.png';
const markup='<style>'+css+'</style><main class="shell"><article class="reading">'
  +responsiveArticleHtml('<img id="responsive" src="'+original+'" alt="Existing image"><img id="unlisted" src="'+unlisted+'" alt="Original fallback">',manifest)
  +'</article></main>';
const fixture='<svg xmlns="http://www.w3.org/2000/svg" width="1672" height="941"><rect width="1672" height="941" fill="navy"/></svg>';
try{
  for(const [width,dpr,expected] of [[390,1,480],[390,2,768],[1366,1,1024]]){
    const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:dpr});
    const downloads=[];
    await page.route('**/*',async route=>{
      const url=route.request().url();
      // No external network: exercise browser selection and sizing against the actual generated URLs.
      if(route.request().resourceType()!=='image'||!url.startsWith(ASSET_ORIGIN+'/'))return route.abort();
      downloads.push(url);
      await route.fulfill({contentType:'image/svg+xml',body:fixture});
    });
    await page.setContent(markup,{waitUntil:'load'});
    const selected=await page.locator('#responsive').evaluate(async img=>{
      await img.decode();
      const rect=img.getBoundingClientRect();
      return {src:img.currentSrc,href:img.closest('a').href,width:rect.width,
        positive:rect.height>0&&img.naturalWidth>0,scroll:document.documentElement.scrollWidth};
    });
    const fallback=await page.locator('#unlisted').evaluate(async img=>{
      await img.decode();
      return {src:img.currentSrc,wrapped:!!img.closest('picture')};
    });
    assert.match(selected.src,new RegExp('-'+expected+'w\\.avif$'));
    assert.equal(selected.href,original);
    assert.ok(selected.positive&&selected.width<=784&&selected.width<=width);
    assert.equal(selected.scroll,width);
    assert.equal(fallback.src,unlisted);
    assert.equal(fallback.wrapped,false);
    assert.ok(downloads.includes(selected.src));
    assert.ok(downloads.includes(unlisted));
    assert.ok(!downloads.includes(original),'optimized image must not also load its original');
    console.log('responsive article '+width+'px ×'+dpr+' -> '+expected+'w AVIF, original link and fallback retained');
    await page.close();
  }
} finally {await browser.close();}
