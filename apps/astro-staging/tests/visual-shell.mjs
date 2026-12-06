import assert from 'node:assert/strict';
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
    const routes=['/','/blogs/','/notes/','/bookmarks/','/tags/ai/','/projects/','/about/','/blogs/20260516-tokenmaxxing/','/about/public-piano/'];
    for(const route of routes){
      const response=await page.goto(origin+route,{waitUntil:'load'});
      assert.equal(response.status(),200,route);
      assert.equal(await page.locator('#site-shell-css').count(),1,route);
      const style=await page.evaluate(()=>{
        const css=s=>getComputedStyle(document.querySelector(s));
        const h=document.querySelector('.page-title')||document.querySelector('.piano-page h1');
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
      assert.ok(style.title>=28,route+' title not styled');
      assert.equal(style.logo,96,route);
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
      if(route==='/about/public-piano/'){
        const pieces=page.locator('.public-piano-piece');
        assert.equal(await pieces.count(),17);
        const columns=await pieces.first().evaluate(node=>getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length);
        assert.equal(columns,spec.width>690?2:1);
        assert.equal(await page.locator('.piano-page audio[controls][preload="none"]').count(),10);
        assert.equal(await page.locator('.piano-page video[controls][preload="none"]').count(),1);
        assert.equal(await page.locator('.piano-page .piano-play-link').count(),6);
        assert.equal(await page.locator('.piano-page iframe').count(),0);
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
    await context.close();
  }
  console.log('Astro visual shell: styled desktop/mobile layouts, inline CSS, logo, dark mode, no overflow and native search with JavaScript disabled passed.');
}finally{await browser.close();}
