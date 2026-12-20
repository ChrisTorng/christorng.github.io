import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const require = createRequire(join(process.env.BETACATS_BROWSER_DEPS, 'package.json'));
const {chromium} = require('playwright-core');
const bin = require('@sparticuz/chromium');
const browser = await chromium.launch({executablePath: await bin.executablePath(), args: ['--no-sandbox','--disable-dev-shm-usage']});
const dir = new URL('../../../public/notes/', import.meta.url);
const initialId = '20261029-fc58ec9e3c';
const fixture = {id:initialId,title:'已有標題',markdown:'已有內文',tags:[],status:'draft',created_at:'2026-10-29T00:00:00Z'};
const waitForText = (page, id, value) =>
  page.waitForFunction(({id,value}) => document.getElementById(id).textContent.includes(value),{id,value});

try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:850}});
    let writes = 0;
    let failWithHtml = true;
    await page.route('**/*',async route => {
      const request = route.request();
      const u = new URL(request.url());
      if (u.origin !== 'http://127.0.0.1:9999') return route.abort();
      const json = (body,status=200) => route.fulfill({json:body,status});
      switch (u.pathname) {
        case '/notes/editor/':
          return route.fulfill({contentType:'text/html',body:await readFile(new URL('editor/index.html',dir))});
        case '/notes/editor.js':
        case '/notes/editor-state.js':
          return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(u.pathname.split('/').at(-1),dir))});
        case '/notes/editor.css':
          return route.fulfill({contentType:'text/css',body:await readFile(new URL('editor.css',dir))});
        case '/shared/math-v1/admin-math.mjs':
          return route.fulfill({contentType:'text/javascript',body:'export const renderMathTitle = x => x; export const truncateMathTitle = x => x;'});
        case '/notes/api/admin/preview':
          return json({html:'<p>測試預覽</p>',title:request.postDataJSON().title || '隨筆'});
        case '/notes/api/admin/':
          return json({pages:1,items:[fixture]});
        case '/notes/api/admin/'+initialId+'/':
          if (request.method() === 'GET') return json(fixture);
          assert.equal(request.method(),'PUT');
          writes++;
          assert.equal(request.postDataJSON().title,'測試標題');
          assert.equal(request.postDataJSON().markdown,writes === 2 ? '' : '測試內文');
          if (failWithHtml)
            return route.fulfill({status:502,contentType:'text/html',body:'<!DOCTYPE html><p>Upstream</p>'});
          return json({...fixture,title:'測試標題',markdown:request.postDataJSON().markdown});
        default:
          return route.abort();
      }
    });
    await page.goto('http://127.0.0.1:9999/notes/editor/?id='+initialId);
    await page.waitForFunction(() => document.querySelector('#title').value === '已有標題');
    assert.equal(await page.locator('#title').getAttribute('required'),'');
    await page.locator('#title').fill('');
    await page.locator('#markdown').fill('');
    await page.locator('#saveDraftBtn').click();
    await waitForText(page,'message','請填寫標題');
    assert.equal(await page.evaluate(() => document.activeElement.id),'title');
    await page.locator('#markdown').fill('不應自動成為標題');
    await waitForText(page,'previewTitle','隨筆');
    await page.locator('#publishBtn').click();
    await waitForText(page,'message','請填寫標題');
    await page.locator('#title').fill('測試標題');
    await page.locator('#markdown').fill('');
    await page.locator('#publishBtn').click();
    await waitForText(page,'message','請填寫內文');
    assert.equal(await page.evaluate(() => document.activeElement.id),'markdown');
    assert.equal(writes,0);
    await page.locator('#markdown').fill('測試內文');
    await page.locator('#saveDraftBtn').click();
    await waitForText(page,'message','伺服器未回傳可讀的資料（HTTP 502）');
    assert.equal(writes,1);
    failWithHtml = false;
    await page.locator('#markdown').fill('');
    await page.locator('#saveDraftBtn').click();
    await waitForText(page,'message','已儲存為草稿');
    assert.equal(writes,2);
    await page.close();
  }
  console.log('Notes editor on 390px and 1280px: required fields, no automatic title, HTML error, and draft retry passed without live calls.');

  const authorScript=await readFile(new URL('../public/blog-admin-links.user.js', import.meta.url),'utf8');
  for(const width of [320,1280]){
    const page=await browser.newPage({viewport:{width,height:850}});
    let requests=0;
    await page.route('**/*',async route=>{
      requests++;
      if(route.request().isNavigationRequest()){
        await route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><main><article data-blog-entry data-kind="notes" data-id="note-1" data-slug="test" data-staged="false">Read-only layout fixture</article></main>'});
      }else await route.abort();
    });
    await page.goto('https://christorng.idv.tw/');
    assert.equal(await page.locator('[data-blog-admin-section-links]').count(),0);
    await page.addScriptTag({content:authorScript});
    await page.evaluate(()=>document.dispatchEvent(new Event('astro:page-load')));
    assert.equal(await page.locator('[data-blog-admin-menu]').count(),1);
    const direct=page.locator('[data-blog-admin-section-links] > a');
    assert.equal(await direct.count(),3);
    assert.equal(await page.getByRole('link',{name:'編輯隨筆'}).getAttribute('href'),'/notes/editor/?id=note-1');
    const nav=page.locator('[data-blog-admin-menu-links]');
    assert.equal(await nav.isVisible(),false);
    await page.getByText('站務選單',{exact:true}).click();
    assert.equal(await nav.isVisible(),true);
    const actual=await page.locator('[data-blog-admin-section-links] a').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
    assert.equal(new Set(actual).size,8);
    assert.deepEqual(actual,[
      '/notes/editor/','/bookmarks/admin/','/bookmarks/admin/quick/','/bookmarks/admin/hub/',
      '/bookmarks/admin/repair/','/bookmarks/admin/triage/','/notes/editor/newsletter/','/drafts/'
    ]);
    const panel=await nav.boundingBox();
    assert.ok(panel.x>=0 && panel.x+panel.width<=width && panel.y>=0,'Menu must remain in viewport');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.getByRole('button',{name:'隱藏管理'}).click();
    assert.equal(await nav.isVisible(),false);
    assert.equal(await page.getByText('站務選單',{exact:true}).isVisible(),false);
    await page.getByRole('button',{name:'顯示管理'}).click();
    assert.equal(await nav.isVisible(),false);
    assert.equal(requests,1,'Installing or opening the menu must not probe permissions or send a request');
    await page.close();
  }
  console.log('Author userscript on 320px and 1280px: all eight Access destinations, no duplicates, visible inside viewport, no probes.');
} finally {
  await browser.close();
}
