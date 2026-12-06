/** No live BetaCats, bookmark API, publisher or AI requests. Do not install this script in your browser. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';

const file=process.argv[2];
assert.ok(file,'Pass the pinned userscript as the first argument');
const source=await readFile(file,'utf8');
assert.equal(createHash('sha256').update(source).digest('hex'),'6e21ac24c9226364348e8d0ed8efc3dc8540b1d210c1bbc5d018d2852c8ca9ff','Use only the reviewed userscript bytes');
const require=createRequire(join(resolve(process.env.BETACATS_BROWSER_DEPS||'.'),'package.json'));
const {chromium}=require('playwright-core');
const launch={headless:true,args:['--disable-background-networking','--disable-quic','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9']};
if(process.env.CHROMIUM_PATH)launch.executablePath=process.env.CHROMIUM_PATH;
else{
  const bin=require('@sparticuz/chromium');
  launch.executablePath=await bin.executablePath();
  launch.args.push('--no-sandbox','--disable-dev-shm-usage');
}
const origin='https://hackernews.betacat.io';
const fixturePath=origin+'/offline-test';
const base='https://christorng.idv.tw/bookmarks/api/ingest';
// Keep the production script untouched; try a one-line change only in browser memory.
const earlyStyle='    insertStyle();\n})();\n// END BETACAT_MOBILE_LAYOUT';
const guardedStyle="    if (document.head || document.documentElement) insertStyle();\n    else document.addEventListener('DOMContentLoaded', insertStyle, {once:true});\n})();\n// END BETACAT_MOBILE_LAYOUT";
assert.equal(source.split(earlyStyle).length,2,'Mobile fixture patch must have one reviewed target');
const patched=source.replace(earlyStyle,guardedStyle);
const fixture=await readFile(new URL('./fixtures/betacats.html',import.meta.url),'utf8');
const original=fixture.replace('離線文章範例','Original offline article');
const browser=await chromium.launch(launch);
const firstUrl='https://arxiv.org/abs/2601.12345';
const secondUrl='https://publisher.example.invalid/read';

try{
 for(const [width,rehearseFix] of [[390,false],[390,true],[1366,true]]){
  const context=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block'});
  const unexpected=[],errors=[];
  await context.route('**/*',async route=>{
    const r=route.request();
    if(r.url()===fixturePath&&r.method()==='GET'){
      return route.fulfill({contentType:'text/html; charset=utf-8',body:r.isNavigationRequest()?fixture:original});
    }
    if(r.url()===origin+'/image/test.png'&&r.method()==='GET')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'});
    unexpected.push([r.method(),r.url()]);
    return route.abort('blockedbyclient');
  });
  function mockTransport({base,firstUrl,secondUrl}) {
    const cells=new Map([['blog-bookmarks-ingest-token','fixture-only']]);
    const rows=new Map();
    const record=[];
    const violations=[];
    window.fixtureState={record,violations,failNext:null};
    globalThis.GM_getValue=(key,fallback)=>cells.get(key)??fallback;
    globalThis.GM_setValue=(key,val)=>cells.set(key,val);
    globalThis.GM_addValueChangeListener=()=>1;
    globalThis.GM_registerMenuCommand=()=>1;
    globalThis.GM_openInTab=()=>({close(){}});
    globalThis.GM_xmlhttpRequest=op=>{
      if(!op.url.startsWith(base)||op.method!=='POST'||op.headers?.Authorization!=='Bearer fixture-only'||!op.anonymous||op.redirect!=='error'){
        violations.push(op.url); queueMicrotask(()=>op.onerror());return {abort(){}};
      }
      const endpoint=op.url.slice(base.length);
      const body=JSON.parse(op.data);
      record.push({endpoint,body});
      let response,status=200,finalUrl=op.url;
      if(endpoint===''&&fixtureState.failNext){
        const fault=fixtureState.failNext;fixtureState.failNext=null;
        if(fault==='redirect')finalUrl='https://unexpected.example.invalid/forbidden';
        else status=503;
        response={error:'offline service unavailable'};
      }else if(endpoint==='/status'){
        response=body.urls.map(url=>rows.get(url)).filter(Boolean);
      }else if(endpoint==='/preview'){
        if(!['snapshot','lookup','viewed','selection'].includes(body.mode))violations.push(op.url+'?wrong-mode');
        response={predictions:body.items.map(({url})=>({url,publish:url===firstUrl?82:67,interest:75,recommend:65,basis:'rules',reason:'offline fixture',reading:{english:1200,cjk:350}}))};
      }else if(endpoint===''&&(body.url===firstUrl||body.url===secondUrl)){
        const item={id:'fixture-bookmark',url:body.url,status:0,tags:[]};
        rows.set(body.url,item);response={item};
      }else if(endpoint==='/remove'&&rows.has(body.url)){
        rows.delete(body.url);response={ok:true};
      }else{
        violations.push(op.url+'?unexpected');
        status=404;response={};
      }
      queueMicrotask(()=>op.onload({status,responseText:JSON.stringify(response),finalUrl}));
      return {abort(){}};
    };
  }
  const setup=';('+mockTransport.toString()+')('+JSON.stringify({base,firstUrl,secondUrl})+');';
  await context.addInitScript({content:setup+'\n'+(rehearseFix?patched:source)+'\n//# sourceURL=beta-pinned-fixture.user.js'});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.stack || String(error)));
  await page.goto(fixturePath,{waitUntil:'domcontentloaded'});
  const stars=page.locator('.tm-blog-bookmarks-save');
  await stars.first().waitFor();
  assert.equal(await stars.count(),2);
  await page.waitForFunction(()=>fixtureState.record.some(x=>x.body.mode==='snapshot'));
  await page.waitForFunction(()=>[...document.querySelectorAll('.tm-bookmarks-predict')].some(e=>e.textContent==='82'));
  assert.match(await page.locator('.tm-bookmarks-reading-length').first().textContent(),/350 字.*1,200 words/);
  const snap=await page.evaluate(()=>fixtureState.record.find(x=>x.body.mode==='snapshot').body);
  assert.match(snap.snapshot_id,/^[0-9a-f-]{36}$/);
  assert.equal(snap.page_url,fixturePath);
  assert.deepEqual(snap.items.find(x=>x.url===firstUrl),{
    url:firstUrl,title:'離線文章範例',title_original:'Original offline article',
    summary:'可測試的中文摘要。',hn_id:'999999991',points:1200,comments:42
  });
  const status=await page.evaluate(()=>fixtureState.record.find(x=>x.endpoint==='/status').body);
  assert.deepEqual(status.urls,[firstUrl,secondUrl]);
  assert.deepEqual(status.images,[{url:firstUrl,image_url:origin+'/image/test.png'}]);

  const action=async(index,pressed)=>{
    const score=index===0?'82':'67';
    await stars.filter({has:page.getByText(score,{exact:true})}).evaluate(el=>el.click());
    await page.waitForFunction(({score,pressed})=>{
      const e=[...document.querySelectorAll('.tm-bookmarks-predict')].find(n=>n.textContent===score)?.closest('button');
      return e?.getAttribute('aria-pressed')===pressed && e?.getAttribute('aria-busy')==='false';
    },{score,pressed});
  };
  await action(0,'true');
  const save=await page.evaluate(()=>fixtureState.record.find(x=>x.endpoint==='').body);
  assert.deepEqual(save,{
    url:firstUrl,redirect_url:'https://arxiv.org/html/2601.12345',
    title:'離線文章範例',title_zh:'離線文章範例',title_original:'Original offline article',
    summary:'可測試的中文摘要。',image_url:origin+'/image/test.png',tags:[]
  });
  await action(0,'false');
  let entries=await page.evaluate(()=>fixtureState.record);
  assert.deepEqual(entries.find(x=>x.endpoint==='/remove').body,{url:firstUrl});
  for(const selected of [true,false])assert.ok(entries.some(x=>x.body.mode==='selection'&&x.body.selected===selected));
  await page.evaluate(()=>fixtureState.failNext='redirect');
  await action(1,'false');
  assert.match(await page.locator('[role="alert"].tm-bookmarks-error-notice').textContent(),/非預期的 API 重導向/);
  await page.evaluate(()=>fixtureState.failNext='service');
  await action(1,'false');
  assert.match(await page.locator('[role="alert"].tm-bookmarks-error-notice').textContent(),/offline service unavailable/);
  await action(1,'true');
  assert.equal(await page.locator('.tm-bookmarks-error-notice').count(),0);
  await action(1,'false');
  await page.evaluate(()=>{
    const link=document.querySelector('#fixture-second .post-url');
    link.addEventListener('click',e=>e.preventDefault(),{once:true});
    link.click();
  });
  await page.waitForFunction(()=>[...document.querySelectorAll('.tm-bookmarks-predict')].find(n=>n.textContent==='67')?.closest('button')?.getAttribute('aria-pressed')==='true');
  await page.waitForFunction(()=>fixtureState.record.some(x=>x.body.mode==='viewed'&&x.body.items.some(y=>y.url.includes('arxiv.org'))),{},{timeout:6000});
  const violations=await page.evaluate(()=>fixtureState.violations);
  assert.deepEqual(violations,[]);
  assert.deepEqual(unexpected,[]);
  if(rehearseFix){
    assert.deepEqual(errors,[]);
    assert.equal(await page.locator('style#tm-better-mobile-view-style').count(),1);
    if(width===390)assert.equal(await page.locator('#fixture-first .post-summary').evaluate(n=>getComputedStyle(n).display),'block');
  }else{
    assert.equal(errors.length,1);
    assert.match(errors[0],/TypeError: Cannot read properties of null.*appendChild[\s\S]+at insertStyle/);
    assert.equal(await page.locator('style#tm-better-mobile-view-style').count(),0);
    console.log('Pinned upstream bug reproduced at document-start: mobile style is not installed before a DOM root exists.');
  }
  await context.close();
  console.log(`BetaCats offline Chromium ${width}px: status, titles, payload, score, reading badge, view event, star/title save, removal, redirect rejection, and retry passed.`);
 }
}finally{await browser.close();}
