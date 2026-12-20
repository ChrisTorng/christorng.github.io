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
} finally {
  await browser.close();
}
