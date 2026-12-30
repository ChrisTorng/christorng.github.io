import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const js=readFileSync(new URL('../public/bookmarks/admin-quick.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/bookmarks/admin-quick.css',import.meta.url),'utf8');

test('only opening an article with a missing summary registers a capture',()=>{
 assert.match(js,/if\(!String\(b\.summary\|\|''\)\.trim\(\)\)/);
 assert.match(js,/event\.target\.closest\('a\[data-read\]'\)/);
 assert.match(js,/blog-bookmarks:capture-request/);
 assert.match(js,/detail:\{id:b\.id,url:captureTarget\(b\),source:b\.url\}/);
});
test('captured text passes through existing authenticated summary repair endpoint',()=>{
 assert.match(js,/blog-bookmarks:capture-result/);
 assert.match(js,/request\('\/summary-repair','POST',\{id,content\}/);
 assert.match(js,/capturedAck\(id,nonce\)/);
 assert.match(js,/blog-bookmarks:capture-deliver/);
});
test('fresh AI result is clearly labeled and does not auto-publish',()=>{
 assert.match(js,/剛從原文自動產生的摘要/);
 assert.match(js,/剛從剪貼簿產生的摘要/);
 assert.match(js,/noteSummaryOrigin\(id,'article'\)/);
 assert.match(js,/quick-review-recent-summaries:v1/);
 assert.match(css,/\.quick-summary-generated\{/);
 assert.match(css,/border:2px solid var\(--accent\)/);

});

test('private and deferred decisions do not require a summary or category',()=>{
 const source=js.match(/function decisionDisabled\(b,level\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(source);
 const state={busy:new Set(),summaryActivity:new Map()};
 const decisionDisabled=new Function('state',source+';return decisionDisabled;')(state);
 const b={id:'bookmark',summary:'',tags:[]};
 for(const summary of ['',null,'   ','A summary']){
  b.summary=summary;
  for(const tags of [[],['default'],['AI']]){
   b.tags=tags;
   state.summaryActivity.set(b.id,'Waiting for article verification');
   assert.equal(decisionDisabled(b,2),false);
   assert.equal(decisionDisabled(b,5),false);
   for(const level of [3,4]){
    assert.equal(decisionDisabled(b,level),!String(summary||'').trim()||!tags.includes('AI'));
   }
  }
 }
 state.busy.add(b.id);
 assert.equal(decisionDisabled(b,2),true);
});

test('quick-review entry point invalidates cached JavaScript when its contents change',()=>{
 const html=readFileSync(new URL('../public/bookmarks/admin/quick/index.html',import.meta.url),'utf8');
 const bytes=Buffer.from(js,'utf8');
 const version=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex').slice(0,12);
 assert.ok(html.includes('/bookmarks/admin-quick.js?v='+version),
  'Update the script version to the first 12 characters of git hash-object public/bookmarks/admin-quick.js');
});

test('missing summaries offer direct capture without clipboard or reopening the article',()=>{
 assert.match(js,/data-capture-now/);
 assert.match(js,/立即擷取已開啟原文/);
 assert.match(js,/manual:true/);
 assert.match(js,/captureAttempts\.delete\(id\)/);
 assert.doesNotMatch(js,/驗證完成後將自動擷取全文/);
});


test('manual clear persists before requesting capture only for non-public summaries',()=>{
 const body=js.match(/async function clearSummary\(b\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(body);
 assert.match(body,/\|\|\[3,4\]\.includes\(b\.status\)/);
 assert.doesNotMatch(body,/公開狀態不變/);
 assert.match(body,/request\('\/summary-repair\/clear','POST',\{id,summary:b\.summary\}\)/);
 assert.ok(body.indexOf('b.summary=result.summary')<body.indexOf('await recaptureSummary(b)'));
 assert.match(js,/data-clear-summary/);
});

test('short summary uses existing browser body before reopening the article',()=>{
 assert.match(js,/summary-repair\/from-reading/);
 assert.match(js,/await repairFromReading\(b,true\)/);
 assert.match(js,/void repairVisibleReading\(\)/);
});

test('both editors load summary preview from the deployed shared reference module', async () => {
 const shared=new URL('../public/bookmarks/reference-editor.mjs', import.meta.url);
 const bytes=readFileSync(shared);
 const version=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex').slice(0,12);
 const admin=readFileSync(new URL('../public/bookmarks/admin.js', import.meta.url),'utf8');
 const {createSummaryEditor}=await import(shared);
 assert.equal(typeof createSummaryEditor,'function');
 for(const script of [js,admin]){
  assert.ok(script.includes("createSummaryEditor} from './reference-editor.mjs?v="+version+"'"));
  assert.doesNotMatch(script,/from ['"]\.\/summary-editor\.mjs/);
 }
});

test('directly saved source summary reconciles the existing card without another AI call',async()=>{
 const helper=js.slice(js.indexOf('const summarySyncs=new Map();'),js.indexOf('function scheduleCaptureCheck'));
 const b={id:'bookmark',summary:'',tags:['Security']};
 const state={changeVersion:0,loading:false,busy:new Set(),writes:new Map(),summaryActivity:new Map([[b.id,'waiting']]),captureAttempts:new Map([[b.id,{}]]),failedCaptures:new Map()};
 let calls=0,updated=0,origin;
 const sync=new Function('state','capturedBookmark','request','noteSummaryOrigin','updateCard',helper+';return syncMissingSummary;')(
  state,()=>b,async(path)=>{calls++;assert.equal(path,'/bookmark');return {id:b.id,summary:'中文摘要',title_zh:'完整標題',reading:{has_body:true,minutes:5}};},
  (id,source)=>{origin=source;},()=>{updated++;});
 assert.equal(await sync(b.id),true);
 assert.equal(b.summary,'中文摘要');
 assert.equal(b.title_zh,'完整標題');
 assert.equal(b.reading.minutes,5);
 assert.equal(origin,'article');
 assert.equal(updated,1);
 assert.equal(state.summaryActivity.has(b.id),false);
 assert.equal(state.captureAttempts.has(b.id),false);
 assert.equal(await sync(b.id),false);
 assert.equal(calls,1);
});
test('foreground and bounded capture checks consult the server before reporting timeout',()=>{
 assert.match(js,/visibilitychange/);
 assert.match(js,/await syncMissingSummary\(id\)/);
 assert.match(js,/const delays=\[12000,18000,30000\]/);
 assert.match(js,/state\.changeVersion!==version/);
});

 test('clear and recapture only works for non-public cards, and failure does not recapture', async()=>{
 const source=js.match(/async function clearSummary\(b\)\{[\s\S]*?\n\}/)[0];
 for(const status of [0,1,2,3,4,5]){
  for(const fail of [false,true]){
   const b={id:'bookmark',summary:'old',status};
   const state={busy:new Set(),inflight:0,changeVersion:0,summaryActivity:new Map(),captureAttempts:new Map(),failedCaptures:new Map()};
   const calls=[];
   const clear=new Function('state','confirm','updateCard','queueWrite','request','noteSummaryOrigin','message','recaptureSummary',source+';return clearSummary;')(state,()=>true,()=>{},(id,action)=>action(),async(path,method,body)=>{assert.equal(path,'/summary-repair/clear');assert.deepEqual(body,{id:b.id,summary:'old'});calls.push('save');if(fail)throw Error('failed');return {summary:null};},()=>{},()=>{},async item=>{assert.equal(item.summary,null);assert.equal(item.status,status);calls.push('capture');});
   await clear(b);
   assert.deepEqual(calls,[3,4].includes(status)?[]:fail?['save']:['save','capture']);
   assert.equal(b.summary,fail||[3,4].includes(status)?'old':null);assert.equal(state.busy.size,0);
  }
 }
});
 test('both edit forms offer a clear-and-recapture submit action and show errors inside the dialog',()=>{
 const admin=readFileSync(new URL('../public/bookmarks/admin.js',import.meta.url),'utf8');
 for(const script of [js,admin]){
  assert.match(script,/id="clearEditSummary"/);
  assert.match(script,/summary:recapture\?'':/);
  assert.match(script,/id="editError" role="alert"/);
 }
 assert.match(admin,/&recapture=1/);
 assert.match(js,/recaptureOnLoad/);
});

const quick=readFileSync(new URL('../public/bookmarks/admin-quick.js',import.meta.url),'utf8');
const admin=readFileSync(new URL('../public/bookmarks/admin.js',import.meta.url),'utf8');
const extract=(source,name)=>source.match(new RegExp('(?:async )?function '+name+'\\([^\\n]*\\n[\\s\\S]*?\\n\\}'))?.[0];

test('quick decisions cannot return published or processed items to the queue',()=>{
 const decision=new Function('state',extract(quick,'decisionDisabled')+';return decisionDisabled;')({busy:new Set()});
 for(const status of [3,4]){
  const b={id:'x',status,summary:'valid summary',tags:['AI']};
  assert.equal(decision(b,2),true);
  assert.equal(decision(b,5),true);
  assert.equal(decision(b,3),false);
  assert.equal(decision(b,4),false);
 }
 for(const status of [0,1,5]){
  const b={id:'x',status,summary:'',tags:[]};
  assert.equal(decision(b,2),false);
  assert.equal(decision(b,5),false);
 }
 assert.equal(decision({id:'x',status:2,summary:'',tags:[]},5),true);
});

test('quick clear never calls API or capture for public items; private clear still works',async()=>{
 for(const status of [0,1,2,3,4,5]){
  const state={loading:false,busy:new Set(),inflight:0,changeVersion:0,summaryActivity:new Map(),captureAttempts:new Map(),failedCaptures:new Map()};
  const b={id:'x',status,summary:'old'};
  const calls=[];
  const clear=new Function('state','confirm','updateCard','queueWrite','request','noteSummaryOrigin','message','recaptureSummary',
    extract(quick,'clearSummary')+';return clearSummary;')(
    state,()=>true,()=>{},(id,fn)=>fn(),async()=>{calls.push('clear');return {summary:null};},()=>{},()=>{},async()=>{calls.push('capture');});
  await clear(b);
  assert.deepEqual(calls,[3,4].includes(status)?[]:['clear','capture']);
  assert.equal(b.summary,[3,4].includes(status)?'old':null);
 }
});

test('quick summary markup hides clear action only for published or recommended cards',()=>{
 const state={summarySource:new Map(),busy:new Set()};
 const markup=new Function('state','renderAdminMarkdown',extract(quick,'summaryMarkup')+';return summaryMarkup;')(state,x=>x);
 for(const status of [0,1,2,3,4,5]){
  const html=markup({id:'x',status,summary:'old'});
  assert.equal(html.includes('data-clear-summary'),![3,4].includes(status));
 }
});

test('both editors retain editing, while only complete management offers unpublish',()=>{
 assert.match(quick,/data-edit>編輯/);
 assert.match(quick,/admin\/\?edit=/);
 assert.match(quick,/clearEditSummary'\)\.hidden=\[3,4\]\.includes\(b.status\)/);
 assert.doesNotMatch(quick,/id="unpublishEdit"/);
 assert.match(quick,/quick:true/);
 assert.match(admin,/id="unpublishEdit" hidden>退回未公開/);
 assert.match(admin,/request\('\/'\+id,'PATCH',\{status:2\}\)/);
 assert.match(admin,/clearEditSummary'\)\.hidden=false/);
 assert.match(admin,/showPrivateBookmark\(updated\)/);
});

test('quick-review preserves committed cache-warning writes, but restores truly failed pending decisions', async()=>{
 const source=extract(quick,'takeDecision');
 const warning=Object.assign(new Error('書籤已儲存，但公開快取尚未全部更新'),{saved:true,code:'PUBLIC_CACHE_PURGE_FAILED'});
 for(const result of ['success','saved','failed']){
  const b={id:'one',title:'書籤一',created_at:'2026-12-30T07:15:00Z',status:1,tags:['AI']};
  const next={id:'two',created_at:'2026-12-30T07:16:00Z',status:1};
  const state={size:3,recent:[],pending:[b,next],deferred:[],remaining:2,deferredRemaining:0,
    busy:new Set(),inflight:0,changeVersion:0,tagOrders:new Map(),expanded:new Set()};
  const messages=[],renders=[];
  const decide=new Function('state','decisionDisabled','clearMessageError','requestedBookmark','render','message','queueWrite','request','levels','savedWithCacheWarning','reconcile',source+';return takeDecision;')(
   state,()=>false,()=>{},null,options=>renders.push(options),
   (text,error)=>messages.push({text,error}),
   (_id,fn)=>fn(),async()=>{if(result==='saved')throw warning;if(result==='failed')throw Error('failure');return {status:3}},
   ['未讀','已讀','不公開','公開','推薦','稍後再決定'],
   new Function(extract(quick,'savedWithCacheWarning')+';return savedWithCacheWarning;')(),()=>{});
  decide(b,3);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state.pending[0].id,result==='failed'?'one':'two');
  assert.equal(state.recent.some(i=>i.id==='one'),result!=='failed');
  assert.equal(state.remaining,result==='failed'?2:1);
  assert.equal(state.inflight,0);
  assert.equal(messages.at(-1).error===true,result!=='success');
  assert.equal(messages.at(-1).text.startsWith('儲存失敗：'),result==='failed');
  assert.equal(renders[0].focus,true);
  if(result==='failed')assert.equal(renders.at(-1).focus,undefined);
 }
});

test('an error remains above the pending section and can only be cleared by an explicit action',()=>{
 const classes=new Set(),attrs={},notice={textContent:'',classList:{
  contains:key=>classes.has(key),toggle:(key,value)=>value?classes.add(key):classes.delete(key),remove:key=>classes.delete(key)},
  setAttribute:(name,value)=>attrs[name]=value};
 let focus=0;
 const {message,clearMessageError}=new Function('$','focusMessage',extract(quick,'message')+'\n'+extract(quick,'clearMessageError')+';return {message,clearMessageError};')(()=>notice,()=>focus++);
 message('cache warning',true);
 assert.equal(notice.textContent,'cache warning');
 assert.equal(attrs.role,'alert');
 assert.equal(focus,1);
 message('another request succeeded');
 assert.equal(notice.textContent,'cache warning');
 clearMessageError();
 message('new explicit action succeeded');
 assert.equal(notice.textContent,'new explicit action succeeded');
 assert.equal(attrs.role,'status');
 assert.match(quick,/insertBefore\(notice,\$\('items'\)\.querySelector\('\.pending-label'\)\)/);
 assert.match(css,/#message\.error\{scroll-snap-align:start/);
});

test('quick title opens the original source and preserves the explicit alternate',async()=>{
 const {secondarySourceLinks,sourceBadge}=await import('../public/bookmarks/source-meta.mjs');
 const cardSource=js.slice(js.indexOf('function card(b,kind'),js.indexOf('\nfunction findCard(id)'));
 const render=new Function('state','orderedTags','tagLabel','decisionDisabled','levels','esc','thumb','renderMathTitle','sourceBadge','secondarySourceLinks','readingLabel','dateText','readingUrl','summaryMarkup','deepReadingMarkup','writeNoteLink',cardSource+';return card;')(
  {expanded:new Set()},()=>[],x=>x,()=>false,[],x=>String(x),()=>'',x=>x,sourceBadge,secondarySourceLinks,()=>'',()=>'',()=>'',()=>'',()=>'',()=>'');
 const url='https://www.nytimes.com/interactive/2026/12/30/example.html';
 const alternate='https://unwall.app/www.nytimes.com/interactive/2026/12/30/example.html';
 for(const summary of ['','摘要']){
  const html=render({id:'x',url,preferred_url:alternate,redirect_url:alternate,title:'原文',summary,tags:[],status:1},'pending');
  assert.ok(html.includes('<a class="quick-title" href="'+url+'" target="_blank"'));
  assert.ok(html.includes('<a href="'+alternate+'" target="_blank"'));
 }
});
