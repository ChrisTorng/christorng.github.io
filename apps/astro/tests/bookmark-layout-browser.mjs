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

 // Desktop quick-review geometry, with the exact production CSS and category markup.
 const quickBase=await readFile(new URL('../../../public/bookmarks/admin.css',import.meta.url),'utf8');
 const quickCss=await readFile(new URL('../../../public/bookmarks/admin-quick.css',import.meta.url),'utf8');
 const quickFixture="<div id=\"app\"><article class=\"quick-item pending\" data-id=\"test\" data-kind=\"pending\" tabindex=\"-1\"><div class=\"quick-main\"><div class=\"quick-content\"><img class=\"quick-thumb quick-thumb-mobile\" src=\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22700%22%20height%3D%22400%22%3E%3Crect%20width%3D%22700%22%20height%3D%22400%22%20fill%3D%22%238080bb%22%2F%3E%3C%2Fsvg%3E\"><a class=\"quick-title\" href=\"https://example.com/\" target=\"_blank\" rel=\"noopener noreferrer\" data-read>長標題測試：此標題應使用完整欄寬而不與右側圖片並排。此標題應使用完整欄寬而不與右側圖片並排。此標題應使用完整欄寬而不與右側圖片並排。此標題應使用完整欄寬而不與右側圖片並排。 ↗</a><div class=\"quick-original\" lang=\"en\">Long original title</div><div class=\"quick-source\"><span>openai.com/index</span> · 28839 words</div><div class=\"quick-date\"><a href=\"/bookmarks/view/?id=test\" target=\"_blank\" rel=\"noopener noreferrer\" title=\"預覽書籤單項頁\">2026/12/25</a> · <a href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">精讀摘要 ↗</a></div><img class=\"quick-thumb quick-thumb-desktop\" src=\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22700%22%20height%3D%22400%22%3E%3Crect%20width%3D%22700%22%20height%3D%22400%22%20fill%3D%22%238080bb%22%2F%3E%3C%2Fsvg%3E\"><div class=\"quick-summary\">測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。測試摘要。</div></div><div class=\"quick-actions\"><button type=\"button\" data-decision=\"3\" aria-pressed=\"true\">公開</button><button type=\"button\" data-decision=\"4\" aria-pressed=\"false\">推薦</button><button type=\"button\" data-edit>編輯</button><button type=\"button\" class=\"quick-delete\" data-delete>刪除</button><a class=\"quick-write-note\" href=\"#\">寫隨筆 ↗</a></div></div><aside class=\"quick-categories\" aria-label=\"分類\"><div class=\"quick-category-grid\" style=\"--category-rows-2:13;--category-rows-3:9;--category-rows-4:7\"><button type=\"button\" class=\"category\" data-tag-name=\"AI\" title=\"AI\" aria-pressed=\"true\">AI</button><button type=\"button\" class=\"category\" data-tag-name=\"Art\" title=\"Art\" aria-pressed=\"false\">Art</button><button type=\"button\" class=\"category\" data-tag-name=\"Music\" title=\"Music\" aria-pressed=\"false\">Music</button><button type=\"button\" class=\"category\" data-tag-name=\"Programming\" title=\"Programming\" aria-pressed=\"false\">Programming</button><button type=\"button\" class=\"category\" data-tag-name=\"Security\" title=\"Security\" aria-pressed=\"false\">Security</button><button type=\"button\" class=\"category\" data-tag-name=\"Science\" title=\"Science\" aria-pressed=\"false\">Science</button><button type=\"button\" class=\"category\" data-tag-name=\"World\" title=\"World\" aria-pressed=\"false\">World</button><button type=\"button\" class=\"category\" data-tag-name=\"Tech\" title=\"Tech\" aria-pressed=\"false\">Tech</button><button type=\"button\" class=\"category\" data-tag-name=\"Hardware\" title=\"Hardware\" aria-pressed=\"false\">Hardware</button><button type=\"button\" class=\"category\" data-tag-name=\"Thinking\" title=\"Thinking\" aria-pressed=\"false\">Thinking</button><button type=\"button\" class=\"category\" data-tag-name=\"Math\" title=\"Math\" aria-pressed=\"false\">Math</button><button type=\"button\" class=\"category\" data-tag-name=\"Past\" title=\"Past\" aria-pressed=\"false\">Past</button><button type=\"button\" class=\"category\" data-tag-name=\"Business\" title=\"Business\" aria-pressed=\"false\">Business</button><button type=\"button\" class=\"category\" data-tag-name=\"Law\" title=\"Law\" aria-pressed=\"false\">Law</button><button type=\"button\" class=\"category\" data-tag-name=\"Space\" title=\"Space\" aria-pressed=\"false\">Space</button><button type=\"button\" class=\"category\" data-tag-name=\"Future\" title=\"Future\" aria-pressed=\"false\">Future</button><button type=\"button\" class=\"category\" data-tag-name=\"Design\" title=\"Design\" aria-pressed=\"false\">Design</button><button type=\"button\" class=\"category\" data-tag-name=\"Nature\" title=\"Nature\" aria-pressed=\"false\">Nature</button><button type=\"button\" class=\"category\" data-tag-name=\"Software\" title=\"Software\" aria-pressed=\"false\">Software</button><button type=\"button\" class=\"category\" data-tag-name=\"Hacking\" title=\"Hacking\" aria-pressed=\"false\">Hacking</button><button type=\"button\" class=\"category\" data-tag-name=\"Gaming\" title=\"Gaming\" aria-pressed=\"false\">Gaming</button><button type=\"button\" class=\"category\" data-tag-name=\"Management\" title=\"Management\" aria-pressed=\"false\">Management</button><button type=\"button\" class=\"category\" data-tag-name=\"Environment\" title=\"Environment\" aria-pressed=\"false\">Environment</button><button type=\"button\" class=\"category\" data-tag-name=\"Believing\" title=\"Believing\" aria-pressed=\"false\">Believing</button><button type=\"button\" class=\"category\" data-tag-name=\"Service\" title=\"Service\" aria-pressed=\"false\">Service</button><button type=\"button\" class=\"category\" data-tag-name=\"未分類\" title=\"未分類\" aria-pressed=\"false\">未分類</button></div><div class=\"quick-add-category\"><button type=\"button\" data-show-add-category>＋新增分類</button></div></aside></article></div><dialog id=\"editDialog\"><form id=\"editForm\"><div class=\"edit-heading-row\"><h2>編輯書籤</h2></div><div id=\"editFields\"><label>中文標題<input value=\"中文標題\"></label><label>原始標題<input value=\"Original\"></label><label>原始網址<input type=\"url\" value=\"https://example.com\"></label><div class=\"redirect-group\"><label>替代網址<input></label></div><div class=\"edit-image-group\"><label>圖片網址<input id=\"editImageUrl\" value=\"https://example.com/image.png\"></label><img id=\"editImagePreview\" src=\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22700%22%20height%3D%22400%22%3E%3Crect%20width%3D%22700%22%20height%3D%22400%22%20fill%3D%22%238080bb%22%2F%3E%3C%2Fsvg%3E\"></div><label id=\"editSummaryGroup\">摘要<textarea id=\"editSummary\">Long summary</textarea></label><div class=\"reference-editor\">附加參考網址</div><section id=\"editDeepReading\">精讀摘要</section></div><div class=\"dialog-actions\"><button type=\"button\">儲存</button></div></form></dialog>";
 for(const width of [390,1024,1440,1600]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.setContent('<style>'+quickBase+'\n'+quickCss+'</style>'+quickFixture);
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
  const result=await page.evaluate(()=>{
   const r=e=>e.getBoundingClientRect(),get=s=>document.querySelector(s),cats=[...document.querySelectorAll('.category')],desktop=innerWidth>650,errors=[];
   const assert=(value,msg)=>{if(!value)errors.push(msg);};
   const img=get(desktop?'.quick-thumb-desktop':'.quick-thumb-mobile'),other=get(desktop?'.quick-thumb-mobile':'.quick-thumb-desktop');
   assert(getComputedStyle(other).display==='none','alternate image visible');
   assert(r(img).width>0,'image not visible');
   if(desktop){
    const first=r(cats[0]),second=r(cats[1]);
    assert(Math.abs(first.left-second.left)<2&&second.top>first.top,'category order not vertical');
    const cols=new Set(cats.map(c=>Math.round(r(c).left)));
    assert(cols.size===(innerWidth>=1150?4:innerWidth>=900?3:2),'wrong columns');
    assert(cats.every(c=>c.scrollWidth<=c.clientWidth+1),'category text clipped');
    assert(r(img).top>=r(get('.quick-date')).bottom-1,'image overlaps header');
    const buttons=[...document.querySelectorAll('.quick-actions>*')];
    if(innerWidth>=1150)assert(new Set(buttons.map(x=>Math.round(r(x).top))).size===1,'actions wrap');
    assert(buttons.every(x=>r(x).height>=36),'action too short');
   }else{
    assert(getComputedStyle(get('.quick-category-grid')).display==='contents','mobile category wrapper changed');
    assert(r(cats[1]).top>r(cats[0]).top,'mobile category order changed');
   }
   get('#editDialog').showModal();
   const preview=r(get('#editImagePreview')),input=r(get('#editImageUrl')),summary=r(get('#editSummary')),reference=r(get('.reference-editor'));
   assert(preview.top>=input.bottom-1,'preview overlaps URL input');
   if(desktop){
    assert(preview.right<=summary.left+1,'preview overlaps summary');
    assert(reference.top>=Math.max(preview.bottom,summary.bottom)-1,'following row overlaps');
   }
   return errors;
  });
  assert.deepEqual(result,[], 'Quick review '+width+'px');
  await page.close();
 }
 console.log('Quick bookmark category order, label visibility, image placement, actions and edit overlap checks passed');
}finally{await browser.close();}
