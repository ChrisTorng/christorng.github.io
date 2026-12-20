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
const links=(prev,next)=>`<nav class="entry-pager" aria-label="上下一篇">${prev?'<a rel="prev" href="/previous/">← '+prev+'</a>':''}${next?'<a rel="next" href="/next/">'+next+' →</a>':''}</nav>`;
const long='這個標題很長，左右頁面空間不足就必須自動換到下一行。'.repeat(4);
const meta='<div class="entry-meta"><time datetime="2026-12-20">2026/12/20</time><span class="entry-tags"><a href="/notes/tags/personal/">#個人</a></span></div>';
const entry=(kind)=>`<article class="reading" data-kind="${kind}">${meta}<h1 class="entry-title"><a href="/${kind}/sample/">共同閱讀標題</a></h1></article>`;
const entryMarkup=`<style>${css}</style><main class="shell">${entry('blogs')}${entry('notes')}${entry('bookmarks')}
<section class="reading" id="navigation">${links('上一篇','下一篇')}${links('', '唯一的下一篇')}${links(long,long)}</section></main>`;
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
  await page.setContent(entryMarkup);
  const entryLayout=await page.evaluate(()=>{
   const props=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,size:s.fontSize,color:s.color,line:s.lineHeight,weight:s.fontWeight};};
   const entries=[...document.querySelectorAll('article.reading')].map(n=>({heading:props(n.querySelector('h1')),date:props(n.querySelector('time')),tag:props(n.querySelector('.entry-tags a'))}));
   const navs=[...document.querySelectorAll('.entry-pager')].map(n=>({nav:props(n),prev:n.querySelector('[rel=prev]')?props(n.querySelector('[rel=prev]')):null,next:props(n.querySelector('[rel=next]'))}));
   return {entries,navs,scroll:document.documentElement.scrollWidth};
  });
  const same=(a,b)=>assert.ok(Math.abs(a-b)<1,`${a} != ${b} at ${width}`);
  assert.equal(entryLayout.scroll,width);
  const {entries,navs:[short,only,wrapped]}=entryLayout;
  for(const n of entries){
   assert.equal(n.heading.size,entries[0].heading.size);
   assert.equal(n.heading.color,entries[0].heading.color);
   assert.equal(n.heading.line,entries[0].heading.line);
   assert.equal(n.heading.weight,entries[0].heading.weight);
   assert.ok(n.tag.left>n.date.right && Math.abs(n.tag.top-n.date.top)<8);
  }
  same(short.prev.left,short.nav.left);
  same(short.next.right,short.nav.right);
  assert.equal(only.prev,null);
  same(only.next.right,only.nav.right);
  same(wrapped.next.right,wrapped.nav.right);
  assert.ok(wrapped.next.top>=wrapped.prev.bottom);
  if(width>=768) same(short.prev.top, short.next.top);
  else assert.ok(short.next.top>=short.prev.bottom);
  await page.close();
 }
 console.log('Bookmark geometry, shared date/categories, detail typography and collision-aware pagination passed at 320/390/780/1440px');
}finally{await browser.close();}
