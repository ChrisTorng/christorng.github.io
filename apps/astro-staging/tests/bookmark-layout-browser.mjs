import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require=createRequire(join(process.env.BETACATS_BROWSER_DEPS,'package.json'));
const {chromium}=require('playwright-core');
const bin=require('@sparticuz/chromium');
const browser=await chromium.launch({executablePath:await bin.executablePath(),args:['--no-sandbox','--disable-dev-shm-usage']});
const css=await readFile(new URL('../src/styles/site.css',import.meta.url),'utf8');
const card=(image)=>`<article class="bookmark-layout bookmark-layout-list ${image?'bookmark-layout-with-image':''}">
<h2 class="bookmark-heading">全寬中文標題</h2><div class="bookmark-origin">開啟原文</div>
${image?'<div class="bookmark-image"><img width="320" height="160" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 320 160%22/%3E"></div>':''}
<div class="bookmark-summary">摘要</div><div class="bookmark-tags">分類</div></article>`;
const date=n=>`<div class="date-filter"><label>${n}</label><input value="2026/12/20 08:00"></div>`;
const markup=`<style>${css}</style><main class="shell"><div class="story-grid"><aside></aside><div class="story-column"><form class="search-panel legacy-bookmark-search"><div class="search-fields"><label class="search-query">搜尋<input type="search"></label>${date('起日')}${date('迄日')}<label>排序<select><option>最新</option></select></label><button>搜尋</button></div></form>
<ul class="legacy-bookmark-list" style="padding:0">${card(true)}${card(false)}</ul></div></div></main>`;
try{
 for(const width of [320,390,780,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.setContent(markup);
  const sizes=await page.evaluate(()=>{
   const get=s=>[...document.querySelectorAll(s)].map(n=>{const r=n.getBoundingClientRect();return {width:r.width,top:r.top,left:r.left,right:r.right};});
   return {summary:get('.bookmark-summary'),heading:get('.bookmark-heading'),dates:get('.date-filter'),image:get('.bookmark-image'),scroll:document.documentElement.scrollWidth};
  });
  assert.equal(sizes.scroll,width);
  assert.equal(sizes.summary[0].width,sizes.summary[1].width);
  assert.equal(sizes.heading[0].width,sizes.heading[1].width);
  if(width>=768){
   assert.ok(sizes.summary[0].right<sizes.image[0].left);
   assert.ok(sizes.summary[0].width<sizes.heading[0].width);
   assert.ok(sizes.image[0].width<=320);
  }else{
   assert.equal(sizes.summary[0].width,sizes.heading[0].width);
   assert.equal(sizes.image[0].width,sizes.heading[0].width);
   assert.ok(sizes.image[0].top<sizes.summary[0].top);
  }
  if(width===1440)assert.equal(sizes.dates[0].top,sizes.dates[1].top);
  else assert.ok(sizes.dates[1].top>sizes.dates[0].top);
  await page.close();
 }
 console.log('Bookshelf grid, image slot and date form matched 320/390/780/1440px');
}finally{await browser.close();}
