import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {bookmarkArticleHtml} from '../src/vendor/bookmarks/src/public-content.js';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const deps=process.env.BETACATS_BROWSER_DEPS;
assert.ok(deps?.startsWith('/'));
const require=createRequire(pathToFileURL(path.join(deps,'package.json')));
const {chromium}=require('playwright-core');
const packed=require('@sparticuz/chromium');
const browser=await chromium.launch({executablePath:await packed.executablePath(),args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-quic'],headless:true});
const origin='http://127.0.0.1:4328';
try {
  for(const spec of [{width:1366,dark:false},{width:390,dark:true},{width:320,dark:false}]){
    const context=await browser.newContext({javaScriptEnabled:false,colorScheme:spec.dark?'dark':'light',viewport:{width:spec.width,height:900}});
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await context.newPage();
    const articleDetail='/blogs/20260516-tokenmaxxing/';
    const noteDetail='/notes/imagining-a-completely-different-self/';
    let articleHeadingStyle;
    const routes=['/','/blogs/','/notes/','/bookmarks/','/tags/ai/','/projects/','/about/',articleDetail,noteDetail,'/about/public-piano/'];
    for(const route of routes){
      const response=await page.goto(origin+route,{waitUntil:'load'});
      assert.equal(response.status(),200,route);
      assert.equal(await page.locator('#site-shell-css').count(),1,route);
      const style=await page.evaluate(()=>{
        const css=s=>getComputedStyle(document.querySelector(s));
        const h=document.querySelector('.page-title')||document.querySelector('h1.entry-title')||document.querySelector('main .note-detail > article > h1')||document.querySelector('.piano-page h1');
        const nav=document.querySelector('.primary-nav');
        const logo=document.querySelector('.site img');
        return {
          viewport:document.documentElement.clientWidth,width:document.documentElement.scrollWidth,
          bg:getComputedStyle(document.documentElement).backgroundColor,
          header:css('.site-header').display,nav:css('.primary-nav').display,
          navChildren:nav.querySelectorAll('a').length,title:h?parseFloat(getComputedStyle(h).fontSize):null,
          logo:logo.naturalWidth,columns:document.querySelector('.story-grid')?css('.story-grid').gridTemplateColumns:null,
        };
      });
      assert.equal(style.header,'flex',route);
      assert.equal(style.nav,'flex',route);
      assert.equal(style.navChildren,5,route);
      if(route===articleDetail||route===noteDetail){
        const selector=route===articleDetail?'main h1.entry-title':'main .note-detail > article > h1, main .note-detail h1.entry-title';
        const h=page.locator(selector);
        assert.equal(await h.count(),1,route);
        assert.equal(await page.locator('main h1.page-title').count(),0,route);
        const expected=Math.min(39.2,Math.max(26.4,spec.width*.042));
        assert.ok(Math.abs(style.title-expected)<.05,route+' must use the shared reading title scale');
        const headingStyle=await h.evaluate(node=>{
          const box=node.closest('.reading').getBoundingClientRect();
          const c=getComputedStyle(node.querySelector('a')||node);
          return [c.fontSize,c.fontWeight,c.fontFamily,c.lineHeight,c.color,box.width];
        });
        if(route===articleDetail){
          articleHeadingStyle=headingStyle;
          const list=page.getByRole('link',{name:'文章列表',exact:true});
          assert.equal(await list.getAttribute('href'),'/blogs/');
          const top=page.getByRole('navigation',{name:'頁首上下一篇'});
          const bottom=page.getByRole('navigation',{name:'上下一篇',exact:true});
          const hrefs=locator=>locator.locator('a').evaluateAll(nodes=>nodes.map(n=>[n.rel,n.getAttribute('href')]));
          const topLinks=await hrefs(top);
          assert.ok(topLinks.length>0 && topLinks.every(([,href])=>href.startsWith('/blogs/')));
          assert.deepEqual(await hrefs(bottom),topLinks);
          for(const section of [top,bottom]){
            const geometry=await section.evaluate(nav=>{
              const p=nav.querySelector('[rel=prev]')?.getBoundingClientRect(),n=nav.querySelector('[rel=next]')?.getBoundingClientRect();
              return {p:p&&[p.left,p.right,p.top,p.bottom],n:n&&[n.left,n.right,n.top,n.bottom],edge:nav.getBoundingClientRect().right};
            });
            if(geometry.n)assert.ok(Math.abs(geometry.edge-geometry.n[1])<1);
            if(geometry.p&&geometry.n){
              if(spec.width<768)assert.ok(geometry.p[3]<=geometry.n[2]);
              else assert.ok(geometry.p[3]<=geometry.n[2]||geometry.p[1]<geometry.n[0]);
            }
          }
        }else {
          assert.deepEqual(headingStyle,articleHeadingStyle,'Article and note detail titles share typography and reading width');
          assert.ok((await page.locator('main time').allTextContents()).includes('2026/11/27'));
        }
      }else assert.ok(style.title>=28,route+' title not styled');
      assert.equal(style.logo,96,route);
      const titleParts=await page.locator('.site-title').evaluate(node=>{
        const [name,subtitle]=[...node.children];
        const a=name.getBoundingClientRect(),b=subtitle.getBoundingClientRect();
        const tools=document.querySelector('.header-tools').getBoundingClientRect();
        return {name:name.textContent,subtitle:subtitle.textContent,a:{x:a.x,y:a.y,right:a.right,bottom:a.bottom,height:a.height},b:{x:b.x,y:b.y,right:b.right,height:b.height},toolsX:tools.x,lineHeight:parseFloat(getComputedStyle(name).lineHeight)};
      });
      assert.equal(titleParts.name,'ChrisTorng');
      assert.equal(titleParts.subtitle,'學習天地');
      assert.ok(titleParts.a.height<=titleParts.lineHeight+1 && titleParts.b.height<=titleParts.lineHeight+1,route+' title part split');
      if(spec.width<=690){
        assert.ok(titleParts.b.y>=titleParts.a.bottom-1 && Math.abs(titleParts.b.x-titleParts.a.x)<1,route+' mobile title line break');
        assert.ok(Math.max(titleParts.a.right,titleParts.b.right)<=titleParts.toolsX,route+' title overlaps controls');
      } else assert.ok(Math.abs(titleParts.a.y-titleParts.b.y)<1,route+' desktop title should fit on one line');
      assert.equal(style.width,style.viewport,route+' horizontal overflow at '+spec.width);
      assert.equal(style.bg,spec.dark?'rgb(17, 24, 39)':'rgb(249, 250, 251)');
      if(route==='/'){
        const columns=style.columns?.trim().split(/\s+/).length;
        assert.equal(columns,spec.width>690?2:1);
        assert.match(await page.locator('h1').textContent(),/文章與隨筆/);
        assert.ok(await page.locator('.story-list>li').count()>0);
        const ss=process.env.UI_SCREENSHOTS;
        if(ss)await page.screenshot({path:path.join(ss,'home-'+spec.width+'.png'),fullPage:false});
      }
      if(route==='/'||route==='/blogs/'||route==='/notes/'||route==='/bookmarks/'){
        assert.equal(await page.locator('.category-panel .topics').count(),1,route);
        assert.equal(await page.locator('.primary-nav a[href="/tags/"]').count(),0,route);
      }
      if(route==='/notes/'){
        assert.ok(await page.locator('.legacy-list .legacy-card .prose').count()>=4);
        assert.ok(await page.locator('.legacy-list aside[aria-label="引用書籤"]').count()>0);
      }
      if(route==='/bookmarks/'){
        assert.equal(await page.locator('.legacy-list .legacy-item').count(),20);
        assert.ok(await page.locator('.legacy-list a[aria-label="開啟原始文章"]').count()>0);
        assert.ok(await page.locator('.category-panel small').count()>10);
        assert.ok(await page.locator('.legacy-list h2 a[href^="/bookmarks/"]').count()>=20);
      }
      const dates=await page.locator('main time').allTextContents();
      assert.ok(dates.every(date=>/^\d{4}\/[1-9]\d?\/[1-9]\d?$/.test(date)),route+' date format');
      if(['/','/blogs/','/notes/','/bookmarks/'].includes(route)){
        const desktop=page.locator('.desktop-topics');
        const mobile=page.locator('.mobile-topics');
        assert.equal(await desktop.isVisible(),spec.width>690);
        assert.equal(await mobile.isVisible(),spec.width<=690);
        const counts=(await desktop.locator('a:not(:first-child) small').allTextContents()).map(Number);
        assert.deepEqual(counts,[...counts].sort((a,b)=>b-a));
      }
      if(route==='/notes/'||route==='/bookmarks/'){
        const image=page.locator('.legacy-list a[aria-label="開啟原始文章"] img').first();
        const dimensions=await image.evaluate(img=>{
          const link=img.parentElement, card=link.parentElement;
          return {image:img.getBoundingClientRect().width,card:card.getBoundingClientRect().width,grid:card.classList.contains('bookmark-layout'),
            area:getComputedStyle(link).gridArea,float:getComputedStyle(link).cssFloat,maxHeight:getComputedStyle(img).maxHeight};
        });
        assert.equal(dimensions.maxHeight,'none');
        if(spec.width<=690) {
          assert.equal(dimensions.image,dimensions.card);
          assert.equal(dimensions.float,'none');
        } else {
          assert.ok(dimensions.image>176);
          if(dimensions.grid)assert.match(dimensions.area,/^image/);
          else assert.equal(dimensions.float,'right');
        }
      }
      const feedScope={'/':['所有文章與隨筆 RSS','/feed.xml'],'/blogs/':['所有文章 RSS','/blogs/feed.xml'],'/notes/':['所有隨筆 RSS','/notes/feed.xml'],'/bookmarks/':['所有書籤 RSS','/bookmarks/feed.xml'],'/tags/ai/':['AI · 文章與隨筆 RSS','/tags/ai/feed.xml']}[route];
      if(feedScope){
        assert.equal(await page.locator('.list-summary').count(),0);
        const expected=[feedScope,...(route==='/bookmarks/'?[['推薦書籤 RSS','/bookmarks/recommended/feed.xml']]:[])];
        assert.equal(await page.locator('.rss-link').count(),expected.length);
        assert.equal(await page.locator('head link[rel="alternate"]').count(),expected.length);
        for(const [label,href] of expected){
          const feed=page.getByRole('link',{name:label,exact:true});
          assert.ok(await feed.isVisible());
          assert.equal((await feed.textContent()).trim(),label);
          assert.equal(await feed.getAttribute('href'),href);
          assert.equal(await page.locator('head link[rel="alternate"][href="'+href+'"]').getAttribute('title'),label);
        }
      }
      if(route==='/'){
        const counts=await page.locator('.topics a small').allTextContents();
        assert.ok(counts.length>4&&counts.every(n=>/^\d+$/.test(n)));
        assert.ok(await page.locator('.story-list > [data-kind="notes"]').first().isVisible());
        const css=locator=>locator.evaluate(node=>{
          const c=getComputedStyle(node);
          return [c.fontSize,c.fontWeight,c.fontFamily,c.color];
        });
        const article=page.locator('.story-list h2 a[href^="/blogs/"]').first();
        const note=page.locator('.story-list > [data-kind="notes"] .legacy-card > h2 a[href^="/notes/"]').first();
        assert.deepEqual(await css(article),await css(note));
      }
      if(route==='/about/'){
        assert.deepEqual(await page.locator('main h1').allTextContents(),['關於我']);
        const profile=page.locator('.author-profile');
        const portrait=profile.locator('img');
        const bio=profile.locator('.author-biography');
        const [a,b]=await Promise.all([portrait.boundingBox(),bio.boundingBox()]);
        assert.ok(a&&b);
        if(spec.width>=704) assert.ok(b.x>=a.x+a.width);
        else assert.ok(b.y>=a.y+a.height);
        assert.equal(await portrait.evaluate(p=>getComputedStyle(p).borderRadius),'50%');
        const link=bio.locator('a.subtle-link').first();
        assert.equal(await link.getAttribute('target'),'_blank');
        assert.equal(await link.evaluate(a=>getComputedStyle(a).textDecorationStyle),'dashed');
        assert.equal(await link.locator('[data-external-link-icon]').count(),1);
      }
      if(route==='/about/public-piano/'){
        const pieces=page.locator('.public-piano-piece');
        assert.equal(await pieces.count(),17);
        const ratings=page.locator('.public-piano-piece-copy span[aria-label$=" / 5"]');
        assert.equal(await ratings.count(),51);
        const data=await ratings.evaluateAll(nodes=>nodes.map(n=>({
          expected:Number(n.getAttribute('aria-label').split(' / ')[0]),
          full:n.querySelectorAll('svg[data-star="full"]').length,
          half:n.querySelectorAll('svg[data-star="half"]').length,
          text:n.textContent,
          halfPaths:[...n.querySelectorAll('svg[data-star="half"]')].map(s=>[...s.querySelectorAll('path')].map(p=>[p.getAttribute('fill'),p.getAttribute('stroke')])),
          visible:[...n.querySelectorAll('svg')].every(s=>s.getBoundingClientRect().width>0&&s.getBoundingClientRect().height>0)
        })));
        for(const rating of data){
          assert.equal(rating.full+rating.half/2,rating.expected);
          assert.equal(rating.text,'');
          assert.ok(rating.visible);
          for(const paths of rating.halfPaths)assert.deepEqual(paths,[['currentColor',null],['none','currentColor']]);
        }
        assert.ok(data.some(r=>r.half===1));
        const columns=await pieces.first().evaluate(node=>getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length);
        assert.equal(columns,spec.width>690?2:1);
        assert.equal(await page.locator('.piano-page audio[controls][preload="none"]').count(),10);
        assert.equal(await page.locator('.piano-page video[controls][preload="none"]').count(),1);
        assert.equal(await page.locator('.piano-page iframe[src^="https://www.youtube.com/embed/"]').count(),6);
        assert.equal(await page.locator('.piano-page a[href^="mailto:piano@christorng.idv.tw?"]').count(),1);
        assert.equal(await page.locator('.piano-page a[href*="/cdn-cgi/l/email-protection"]').count(),0);
        assert.equal(await page.locator('.original-kit-frame').count(),1);
        assert.equal(await page.locator('#comments-container').count(),1);
        assert.equal(await page.locator('.original-footer [data-social]').count(),5);
        const ss=process.env.UI_SCREENSHOTS;
        if(ss)await page.screenshot({path:path.join(ss,'piano-'+spec.width+'.png'),fullPage:false});
      }
      if(route.includes('20260516'))assert.equal(await page.locator('article[data-render="static"]').count(),1);
    }
    await page.goto(origin+'/');
    await page.locator('.search-query input').fill('Linux');
    await page.locator('.search-panel button').click();
    await page.waitForURL(u=>u.searchParams.get('q')==='Linux');
    assert.equal(await page.locator('.search-query input').inputValue(),'Linux');
    if(spec.width<=690){
      await page.goto(origin+'/bookmarks/?from=2026-12-2');
      assert.equal(await page.locator('#from').inputValue(),'2026/12/2');
      const mobile=page.locator('.mobile-topics'), options=mobile.locator('.mobile-topic-options');
      assert.equal(await options.isVisible(),false);
      await mobile.locator('summary').click();
      assert.equal(await options.isVisible(),true);
      const selection=options.locator('a').first();
      const href=await selection.getAttribute('href');
      await selection.click();
      assert.equal(new URL(page.url()).pathname,new URL(href,origin).pathname);
      assert.equal(new URL(page.url()).searchParams.get('from'),'2026-12-02');
      assert.equal(await mobile.locator('.mobile-topic-links a').count(),2);
      assert.equal(await mobile.locator('.mobile-topic-links a[aria-current]').getAttribute('href'),href);
      assert.equal(await options.isVisible(),false);
    }
    await context.close();
  }
  // Test the shell interactions separately without submitting to Kit or Giscus.
  // A sealed reading fixture exercises actual shipped CSS independently of the
  // public snapshot, which need not contain long reading text.
  const bookmarkCss=await readFile(new URL('../src/styles/site.css',import.meta.url),'utf8');
  const bm={id:'example',slug:'reading-layout-fixture',title:'標題',title_original:'Original title',
    status:4,url:'https://example.invalid/post/stable',image_url:'https://example.invalid/thumb.svg',
    tags:['AI'],summary:'短摘要。',reading_summary:{summary:'只在內容頁看見的完整精讀。',
      original:{chars:9230},summary_metrics:{chars:724},reduction_percent:92}};
  const categories=[{id:'ai',name:'AI',name_zh:'人工智慧'}];
  for(const width of [1366,390,320]){
    const context=await browser.newContext({viewport:{width,height:900}});
    const page=await context.newPage();
    await page.route('**/*',r=>r.request().url()===bm.image_url
      ? r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="512" height="400"><rect width="512" height="400" fill="#6b7280"/></svg>'})
      : r.abort());
    const card=bookmarkArticleHtml({...bm,status_at:'2026-12-20'},categories,'','',false,{layout:'list',entryMeta:true});
    const detail=bookmarkArticleHtml({...bm,status_at:'2026-12-20'},categories,'','',false,{entryMeta:true});
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+bookmarkCss+'</style><main class="shell"><div class="legacy-card">'+card+'</div><div class="legacy-reading">'+detail+'</div></main>');
    const list=page.locator('.bookmark-layout-list');
    assert.equal(await list.getByRole('link',{name:'原文縮減至 8% 精讀摘要'}).getAttribute('href'),'/bookmarks/reading-layout-fixture/#reading-summary');
    assert.equal(await list.getByText('只在內容頁看見的完整精讀。').count(),0);
    const full=page.locator('#reading-summary');
    assert.match(await full.textContent(),/原文 9230 字.*剩餘 8%.*摘要 724 字/s);
    assert.equal(await full.locator('td[bgcolor="#22a06b"]').getAttribute('width'),'8%');
    assert.equal(await full.locator('td[bgcolor="#64748b"]').getAttribute('width'),'92%');
    assert.equal(await list.locator('.bookmark-recommended-star').getAttribute('aria-hidden'),'true');
    const bookmarkMeta=await page.locator('.entry-meta').evaluateAll(rows=>rows.map(el=>{
      const time=el.querySelector('time'),tag=el.querySelector('.entry-tags a');
      const a=time.getBoundingClientRect(),b=tag.getBoundingClientRect();
      return {date:time.textContent,href:tag.getAttribute('href'),tag:tag.textContent,sameRow:Math.abs(a.top-b.top)<8&&b.left>a.right};
    }));
    assert.deepEqual(bookmarkMeta,[0,1].map(()=>({date:'2026/12/20',href:'/bookmarks/tags/ai/',tag:'#人工智慧',sameRow:true})));
    assert.equal(await page.locator('.bookmark-layout .bookmark-tags').count(),0);
    for(const layout of ['list','detail']){
      const pos=await page.locator('.bookmark-layout-'+layout).evaluate(el=>Object.fromEntries(['heading','origin','summary','image'].map(name=>{
        const x=el.querySelector('.bookmark-'+name).getBoundingClientRect();
        return [name,{top:x.top,bottom:x.bottom,left:x.left,right:x.right}];
      })));
      if(width>=768){
        assert.ok(Math.abs(pos.image.top-pos.origin.top)<8,JSON.stringify(pos));
        assert.ok(pos.heading.right>=pos.image.right&&pos.heading.bottom<=pos.image.top);
        assert.ok(pos.image.left>pos.summary.right);
      }else {
        assert.ok(pos.heading.bottom<=pos.origin.top&&pos.origin.bottom<=pos.image.top&&pos.image.bottom<=pos.summary.top );
      }
    }
    await page.locator('.legacy-reading').evaluate(el=>{
      const nav=(id,prev,next)=>'<nav id="'+id+'" class="entry-pager bookmark-adjacent">'+(prev?'<a rel="prev">← '+prev+'</a>':'')+'<a rel="next">'+next+' →</a></nav>';
      el.insertAdjacentHTML('beforeend',nav('short-pair','上一篇','下一篇')+nav('long-pair','很長的上一篇書籤標題'.repeat(20),'很長的下一篇書籤標題'.repeat(20))+nav('only-next','', '下一篇'));
    });
    for(const name of ['short-pair','long-pair','only-next']){
      const metrics=await page.locator('#'+name).evaluate(el=>{
        const p=el.querySelector('[rel=prev]')?.getBoundingClientRect();
        const n=el.querySelector('[rel=next]').getBoundingClientRect();
        return {right:el.getBoundingClientRect().right,nextRight:n.right,prevTop:p?.top,prevBottom:p?.bottom,nextTop:n.top};
      });
      assert.ok(Math.abs(metrics.right-metrics.nextRight)<2,name);
      if(name==='short-pair'&&width>=768)assert.ok(Math.abs(metrics.prevTop-metrics.nextTop)<2,name);
      if(name==='long-pair'||name==='short-pair'&&width<768)assert.ok(metrics.prevBottom<=metrics.nextTop,name);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await context.close();
  }
  const ui=await browser.newContext({javaScriptEnabled:true,colorScheme:'light',viewport:{width:1366,height:900}});
  const requests=[];
  await ui.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===origin)return r.continue();
    requests.push([req.method(),u.origin,u.pathname]);
    if(u.href==='https://christorng.kit.com/de7a9c6339/index.js'){
      const form='<form class="formkit-form" data-uid="de7a9c6339"><div class="formkit-fields"><div class="formkit-field"><input name="email_address"></div><div class="formkit-field"><fieldset data-group="checkboxes"><legend style="color:black">依分類訂閱</legend><span data-group="checkbox"><input id="cat-ai" type="checkbox"><label for="cat-ai" style="color:black">AI</label></span><span data-group="checkbox"><input id="cat-all" type="checkbox"><label for="cat-all" style="color:black">全部文章</label></span><span data-group="checkbox"><input id="cat-future" type="checkbox"><label for="cat-future" style="color:black">未來趨勢</label></span><span data-group="checkbox"><input id="cat-music" type="checkbox"><label for="cat-music" style="color:black">音樂</label></span><span data-group="checkbox"><input id="cat-personal" type="checkbox"><label for="cat-personal" style="color:black">個人</label></span></fieldset></div><button class="formkit-submit" type="submit">訂閱</button></div></form>';
      return r.fulfill({contentType:'application/javascript',body:'document.currentScript.insertAdjacentHTML("afterend",'+JSON.stringify(form)+');'});
    }
    if(u.origin==='https://giscus.app')return r.fulfill({contentType:'text/html',body:'<p>Giscus fixture</p><script>window.parent.postMessage({giscus:{resizeHeight:320}}, "*")</script>'});
    if(u.origin==='https://www.youtube.com'&&u.pathname.startsWith('/embed/'))return r.fulfill({contentType:'text/html',body:'<p>Original YouTube player fixture</p>'});
    return r.abort();
  });
  const page=await ui.newPage();
  await page.goto(origin+'/');
  await page.getByRole('link',{name:'搜尋文章與隨筆',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#q');
  await page.locator('#q').fill('tokenmaxxing');
  await page.locator('.search-panel button').click();
  await page.waitForURL(u=>u.searchParams.get('q')==='tokenmaxxing');
  await page.locator('.story-list a[href="/blogs/20260516-tokenmaxxing/"]').first().waitFor();
  assert.equal(await page.locator('[title*="Ctrl"]').count(),0);
  await page.locator('[data-theme-menu] summary').click();
  await page.locator('[name="site-theme"][value="dark"]').check();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.goto(origin+'/about/public-piano/');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.match(await page.locator('.piano-page a[href^="mailto:piano@"]').getAttribute('href'),/Taipei|%E5%8F%B0%E5%8C%97/);
  const kit=page.locator('.original-kit-frame');
  await kit.scrollIntoViewIfNeeded();
  const frame=page.frameLocator('.original-kit-frame');
  await frame.locator('input[name="email_address"]').waitFor();
  assert.equal(await frame.locator('.newsletter-categories').evaluate(x=>x.inert),true);
  const collapsedHeight=await kit.evaluate(x=>x.clientHeight);
  await frame.locator('input[name="email_address"]').focus();
  await page.waitForFunction(h=>document.querySelector('.original-kit-frame').clientHeight>h,collapsedHeight);
  const expandedHeight=await kit.evaluate(x=>x.clientHeight);
  const contentHeight=await frame.locator('body').evaluate(x=>Math.ceil(x.getBoundingClientRect().height));
  assert.ok(expandedHeight>=contentHeight,'Kit frame grows to fit expanded options');
  assert.equal(await frame.locator('.newsletter-categories').evaluate(x=>x.inert),false);
  await frame.locator('html[data-theme=dark]').waitFor({state:'attached'});
  for(const line of await frame.locator('.newsletter-categories :is(legend,label)').all()){
    assert.equal(await line.evaluate(x=>getComputedStyle(x).color),'rgb(229, 231, 235)','Kit option text remains readable in dark mode');
  }
  const all=frame.locator('#cat-all'), ai=frame.locator('#cat-ai'), personal=frame.locator('#cat-personal');
  assert.equal(await all.isChecked(),true);
  assert.equal(await ai.isChecked(),false);
  await ai.check(); await personal.check();
  assert.equal(await all.isChecked(),false);
  assert.equal(await ai.isChecked(),true);
  await all.check();
  assert.equal(await ai.isChecked(),false);
  assert.equal(await personal.isChecked(),false);
  const comments=page.locator('#comments-container');
  const config=new URL(await comments.getAttribute('src'));
  assert.equal(config.searchParams.get('term'),'about/public-piano/');
  assert.equal(config.searchParams.get('repo'),'ChrisTorng/blog-comments');
  await comments.scrollIntoViewIfNeeded();
  await page.frameLocator('#comments-container').getByText('Giscus fixture').waitFor();
  assert.ok(requests.every(([method])=>method==='GET'));
  // The shipping script only runs on the HTTPS site. Adapt that origin for
  // this loopback browser test, without navigating to admin UI or probing.
  const installed=(await readFile(new URL('../public/blog-admin-links.user.js',import.meta.url),'utf8'))
    .replace("'https://blog-staging.christorng.idv.tw'",JSON.stringify(origin));
  let probes=0;
  page.on('request',req=>{if(/\/api\/session/.test(req.url()))probes++;});
  await page.goto(origin+'/notes/');
  assert.equal(await page.locator('main a[href*="/notes/editor/"], main a[href^="/staging-copy/"]').count(),0);
  await page.addScriptTag({content:installed});
  assert.equal(await page.locator('main [data-blog-admin-section-links] a[href="https://christorng.idv.tw/notes/editor/"]').count(),1);
  const editLinks=page.locator('main [data-blog-admin-entry-link] a');
  assert.equal(await editLinks.count(),4);
  for(const link of await editLinks.all()){
    const entry=await link.evaluate(a=>({id:a.closest('[data-blog-entry]').dataset.id,staged:a.closest('[data-blog-entry]').dataset.staged}));
    const host=entry.staged==='false'?'https://christorng.idv.tw':'';
    assert.equal(await link.getAttribute('href'),host+'/notes/editor/?'+new URLSearchParams({id:entry.id}));
    assert.equal(await link.getAttribute('target'),'ChrisTorngBlogAdmin');
  }
  const toggle=page.locator('[data-blog-admin-toggle]');
  await toggle.click();
  assert.equal(await editLinks.first().isVisible(),false);
  await toggle.click();
  assert.equal(await editLinks.first().isVisible(),true);
  assert.equal(probes,0);
  const timestamp=page.locator('.legacy-list time[data-date-tooltip]').first();
  await timestamp.hover();
  const tooltip=page.getByRole('tooltip');
  await tooltip.waitFor();
  assert.match(await tooltip.textContent(),/^\d{4}\/\d+\/\d+ \d{2}:\d{2}:\d{2}（台灣時間）$/);
  await page.keyboard.press('Escape');
  await tooltip.waitFor({state:'hidden'});
  await page.goto(origin+'/bookmarks/');
  const dateField=page.locator('#from');
  const datePicker=page.getByLabel('起日日曆',{exact:true});
  await datePicker.waitFor();
  await datePicker.evaluate(picker=>{
    picker.value='2026-12-02';
    picker.dispatchEvent(new Event('change',{bubbles:true}));
  });
  assert.equal(await dateField.inputValue(),'2026/12/2');
  await dateField.fill('2026/12/3');
  assert.equal(await datePicker.inputValue(),'2026-12-03');
  await page.locator('.search-panel button').click();
  await page.waitForURL(url=>url.searchParams.get('from')==='2026/12/3');
  assert.equal(await dateField.inputValue(),'2026/12/3');
  assert.equal(await page.locator('.legacy-list .legacy-card>div:first-child time[data-date-tooltip]').count(),0);

  const touch=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:900}});
  await touch.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const phone=await touch.newPage();
  await phone.goto(origin+'/notes/');
  const date=phone.locator('.legacy-list time[data-date-tooltip]').first();
  await date.scrollIntoViewIfNeeded();
  const box=await date.boundingBox();
  const cdp=await touch.newCDPSession(phone);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  const phoneTooltip=phone.getByRole('tooltip');
  await phoneTooltip.waitFor();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await phoneTooltip.isVisible(),true);
  await phone.locator('h1').tap();
  await phoneTooltip.waitFor({state:'hidden'});
  await touch.close();
  await ui.close();
  console.log('Astro visual shell: styled desktop/mobile layouts, inline CSS, logo, dark mode, no overflow and native search with JavaScript disabled passed.');
}finally{await browser.close();}
