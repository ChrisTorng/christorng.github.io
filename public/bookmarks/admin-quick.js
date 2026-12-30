import { renderMathTitle, renderAdminMarkdown, editMathPreviewMarkup, bindBookmarkMathPreview, refreshBookmarkMathPreview, openBookmarkMathPreview } from '/shared/math-v1/admin-math.mjs';
import { captureTarget, redirectOptions, findRedirectOption } from './redirect-options.mjs?v=276d0f319fff';
import { sourceBadge, secondarySourceLinks } from './source-meta.mjs?v=d18237fdc66a';
import {createReferenceEditor,referenceEditorMarkup,createRedirectTitleEditor,redirectTitleMarkup,createSummaryEditor} from './reference-editor.mjs?v=0e1915da8781';
const $ = id => document.getElementById(id);
const local = ['localhost','127.0.0.1'].includes(location.hostname);
const tokenKey = 'blog-bookmarks-admin-token';
const choices = [3,6,10];
const initialSize = Number(new URLSearchParams(location.search).get('size'));
let requestedBookmark=new URLSearchParams(location.search).get('id');
let recaptureOnLoad=new URLSearchParams(location.search).get('recapture')==='1';
if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestedBookmark||''))requestedBookmark=null;
const state = {
 size:choices.includes(initialSize)?initialSize:3,
 recent:[], pending:[], deferred:[], tags:[], remaining:0, deferredRemaining:0,
 expanded:new Set(),
 loading:false, inflight:0, generation:0, changeVersion:0,
 writes:new Map(), busy:new Set(), summaryActivity:new Map(), summarySource:new Map(), tagOrders:new Map(), refreshTagOrder:false,
 categoryTarget:null, categoryScrollY:0, captureAttempts:new Map(), failedCaptures:new Map()
};
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const imageUrl = value => { try { const u=new URL(String(value||''));return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=4096?u.href:''; } catch { return ''; } };
const thumb = (url,cls) => imageUrl(url)?'<img class="'+cls+'" loading="lazy" decoding="async" alt="書籤圖片" src="'+esc(imageUrl(url))+'">':'';
function imagePreview(){ const node=$('editImagePreview'); const url=imageUrl($('editImageUrl').value.trim());node.hidden=!url;if(url)node.src=url;else node.removeAttribute('src'); }
const dateText = value => value ? new Intl.DateTimeFormat('zh-TW',{
 timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(new Date(value)) : '';
const generatedSummaryKey='quick-review-recent-summaries:v1';
function recentSummaryOrigins(){
 try{
  const data=JSON.parse(sessionStorage.getItem(generatedSummaryKey)||'{}');
  const values=Object.entries(data).filter(([,v])=>v&&Date.now()-v.at<6*3600000);
  return new Map(values.map(([id,v])=>[id,v.source]));
 }catch{return new Map();}
}
function noteSummaryOrigin(id,source){
 if(source)state.summarySource.set(id,source);else state.summarySource.delete(id);
 try{
  const data=Object.fromEntries([...state.summarySource].map(([key,value])=>[key,{source:value,at:Date.now()}]));
  sessionStorage.setItem(generatedSummaryKey,JSON.stringify(data));
 }catch{}
}
const levels = ['未讀','已讀','不公開','公開','推薦','稍後再決定'];
// Keep the stored default tag unchanged; display it as 未分類.
const tagLabel = (tag,fallback='') =>
 tag?.id==='default'||String(tag?.name||fallback).toLowerCase()==='default'
  ?'未分類':(tag?.name||fallback);
function focusMessage(){
 const notice=$('message');
 if(!notice?.textContent||document.querySelector('dialog[open]'))return;
 notice.focus({preventScroll:true});
 notice.scrollIntoView({block:'start',behavior:'instant'});
}
function clearMessageError(){
 const notice=$('message');
 if(notice.classList.contains('error')){
  notice.textContent='';
  notice.classList.remove('error');
  notice.setAttribute('role','status');
  notice.setAttribute('aria-live','polite');
 }
}
function message(text='',error=false){
 const notice=$('message');
 // A background reconciliation or another in-flight success must never hide an
 // error before the reader has seen it. A new explicit action clears it.
 if(!error&&notice.classList.contains('error'))return;
 notice.textContent=text;
 notice.classList.toggle('error',error);
 notice.setAttribute('role',error?'alert':'status');
 notice.setAttribute('aria-live',error?'assertive':'polite');
 if(error)focusMessage();
}
function savedWithCacheWarning(error){
 return error?.saved===true&&error.code==='PUBLIC_CACHE_PURGE_FAILED';
}
function headers(){
 const token=local&&sessionStorage.getItem(tokenKey);
 return token?{Authorization:'Bearer '+token}:{};
}
async function request(path,method='GET',body,signal){
 const response=await fetch('/bookmarks/api/admin'+path,{
  method,signal,credentials:'same-origin',cache:'no-store',
  headers:{...headers(),...(body===undefined?{}:{'Content-Type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)
 });
 const data=await response.json().catch(()=>({error:'伺服器回應格式錯誤'}));
 if(!response.ok)throw Object.assign(Error(data.error||'HTTP '+response.status),{code:data.code,saved:data.saved===true});
 return data;
}
// Older Workers returned only the newest pending window. Until the updated Worker
// is deployed, use the existing paged admin API to obtain the oldest 20 items.
async function quickWindow(size){
 const data=await request('/quick?size='+size);
 let result=data;
 if(data.pending_order!=='oldest'){
  const oldest=await request('/?filter=pending&sort=old&page=1');
  result={...data,deferred:data.deferred||[],deferredRemaining:data.deferredRemaining||0,pending:oldest.items,remaining:oldest.total};
 }
 if(requestedBookmark){
  const target=await request('/'+encodeURIComponent(requestedBookmark));
  if(target){
   for(const key of ['recent','pending','deferred'])result[key]=(result[key]||[]).filter(x=>x.id!==target.id);
   if(target.status===5)result.deferred.unshift(target);
   else if(target.status>=2)result.recent.push(target);
   else result.pending.unshift(target);
  }
 }
 return result;
}
function queueWrite(id,action){
 const earlier=state.writes.get(id)||Promise.resolve();
 const task=earlier.catch(()=>{}).then(action);
 state.writes.set(id,task);
 task.then(()=>{if(state.writes.get(id)===task)state.writes.delete(id)},
   ()=>{if(state.writes.get(id)===task)state.writes.delete(id)});
 return task;
}
function orderedTags(b) {
 let order=state.tagOrders.get(b.id);
 if(!order){
  const selected=new Set((b.tags||[]).map(x=>x.toLowerCase()));
  order=[...state.tags].sort((a,z)=>{
   if((a.id==='default')!==(z.id==='default'))return a.id==='default'?1:-1;
   const as=selected.has(a.name.toLowerCase()),zs=selected.has(z.name.toLowerCase());
   if(as!==zs)return as?-1:1;
   return Number(z.count||0)-Number(a.count||0)||a.name.localeCompare(z.name);
  }).map(t=>t.id);
  state.tagOrders.set(b.id,order);
 }
 const byId=new Map(state.tags.map(t=>[t.id,t]));
 return [...order.map(id=>byId.get(id)).filter(Boolean),
  ...state.tags.filter(t=>!order.includes(t.id))];
}
function decisionDisabled(b,level){
 return state.busy.has(b.id) ||
  ([3,4].includes(b.status)&&![3,4].includes(level)) ||
  ([2,3,4].includes(b.status)&&level===5) ||
  ([3,4].includes(level)&&!String(b.summary||'').trim()) ||
  ([3,4].includes(level)&&!b.tags.some(tag=>tag.toLowerCase()!=='default'));
}
const readingRepairAttempted=new Set();
async function repairFromReading(b,force=false){
 if(state.busy.has(b.id)||[3,4].includes(b.status)||String(b.summary||'').trim()||(!force&&!b.reading?.has_body)||(!force&&readingRepairAttempted.has(b.id)))return false;
 readingRepairAttempted.add(b.id);
 state.busy.add(b.id);state.inflight++;state.changeVersion++;
 state.summaryActivity.set(b.id,'正在使用已取得的正文產生摘要…');updateCard(b);
 try{
  const result=await queueWrite(b.id,()=>request('/summary-repair/from-reading','POST',{id:b.id},AbortSignal.timeout(105000)));
  if(result.summary){b.summary=result.summary;if(result.title_zh){b.title=result.title;b.title_zh=result.title_zh;}noteSummaryOrigin(b.id,'article');return true;}
  return false;
 }catch(e){message('重用正文失敗：'+e.message,true);return false;}
 finally{state.busy.delete(b.id);state.inflight--;state.summaryActivity.delete(b.id);updateCard(b);}
}
async function repairVisibleReading(){
 for(const b of state.pending.slice(0,state.size))await repairFromReading(b);
}
async function clearSummary(b){
 const id=b.id;
 if(state.loading||state.busy.has(id)||[3,4].includes(b.status)||!String(b.summary||'').trim())return;
 if(!confirm('清空這筆摘要並重新擷取原文？'))return;
 state.busy.add(id);state.inflight++;state.changeVersion++;
 updateCard(b);
 let cleared=false;
 try{
  const result=await queueWrite(id,()=>request('/summary-repair/clear','POST',{id,summary:b.summary}));
  b.summary=result.summary;
  state.summaryActivity.delete(id);
  state.captureAttempts.delete(id);
  state.failedCaptures.delete(id);
  noteSummaryOrigin(id,null);
  cleared=true;
  message('已清空摘要，重新開啟原文即可自動擷取');
 }catch(error){message('清空摘要失敗：'+error.message,true);}
 finally{
  state.busy.delete(id);state.inflight--;
  updateCard(b);
  if(cleared)await recaptureSummary(b);
 }
}
async function recaptureSummary(b){
 if([3,4].includes(b.status))return;
 state.captureAttempts.delete(b.id);
 state.failedCaptures.delete(b.id);
 readingRepairAttempted.add(b.id);
 if(!(await repairFromReading(b,true)))captureNow(b);
}
function summaryMarkup(b){
 if(String(b.summary||'').trim()){
  const origin=state.summarySource.get(b.id);
  const clear=[3,4].includes(b.status)?'':'<button type="button" data-clear-summary'+(state.busy.has(b.id)?' disabled':'')+'>清空摘要並重抓</button>';
  return (origin?'<section class="quick-summary-generated" aria-label="新產生摘要，請檢查"><div class="quick-summary-origin">'+
   (origin==='clipboard'?'剛從剪貼簿產生的摘要':'剛從原文自動產生的摘要')+' · 請確認內容</div>'+
   '<div class="quick-summary admin-math-body">'+renderAdminMarkdown(b.summary)+'</div></section>'
   :'<div class="quick-summary admin-math-body">'+renderAdminMarkdown(b.summary)+'</div>')+clear;
 }
 if([3,4].includes(b.status))return '<p class="quick-summary missing-summary">尚無摘要；請至完整管理退回未公開後重抓</p>';
 const activity=state.summaryActivity.get(b.id);
 return '<div class="quick-summary-repair">'+
  '<p class="quick-summary missing-summary'+(activity?.startsWith('摘要失敗')?' error':'')+'" role="status">'+esc(activity||'尚無摘要')+'</p>'+
  '<button type="button" data-capture-now'+(state.busy.has(b.id)?' disabled':'')+'>'+(state.failedCaptures.has(b.id)?'使用已擷取原文重試摘要':'立即擷取已開啟原文')+'</button> '+
  '<button type="button" data-summarize-clipboard'+(state.busy.has(b.id)?' disabled':'')+'>從剪貼簿產生摘要</button></div>';
}
function writeNoteLink(b){
 return '<a class="quick-write-note" href="/notes/editor/?bookmark='+encodeURIComponent(b.id)+
  '" target="_blank" rel="noopener noreferrer" title="另開隨筆編輯器並引用這筆書籤；正式發佈隨筆時才公開並推薦書籤">寫隨筆 ↗</a>';
}
function readingLabel(b){const r=b.reading;if(!r||r.minutes==null)return '長度未知';return (r.cjk>0?r.cjk+' 字'+(r.english?' / '+r.english+' words':''):r.english+' words')+' · 約 '+r.minutes+' 分鐘';}
const readingUrl=b=>'/bookmarks/admin/reading/?id='+encodeURIComponent(b.id);
function deepReadingMarkup(summary){return summary?'<section class="quick-deep-reading"><strong>精讀摘要</strong><div class="admin-math-body">'+renderAdminMarkdown(summary)+'</div></section>':'';}
function card(b,kind,first=false){
 // Human navigation starts at the publisher; the userscript preserves Back history.
 const target=b.url;
 const expanded=state.expanded.has(b.id);
 if(kind==='deferred'&&!expanded) return '<article class="quick-item deferred collapsed" data-id="'+esc(b.id)+'" data-kind="deferred"><button type="button" class="quick-expand" data-toggle-deferred aria-expanded="false">▸ '+renderMathTitle(b.title_zh||b.title)+'</button>'+writeNoteLink(b)+'</article>';
 const original=b.title_original&&b.title_original!==(b.title_zh||b.title)
  ?'<div class="quick-original" lang="en">'+renderMathTitle(b.title_original)+'</div>':'';
 const tags=new Set(b.tags.map(t=>t.toLowerCase()));
 const orderedCategories=orderedTags(b);
 const categoryRows=n=>Math.max(1,Math.ceil(orderedCategories.length/n));
 const categoryButtons=orderedCategories.map(t=>{
  const selected=tags.has(t.name.toLowerCase());
  return '<button type="button" class="category" data-tag-name="'+esc(t.name)+'" title="'+esc(tagLabel(t))+'" aria-pressed="'+selected+'">'+esc(tagLabel(t))+'</button>';
 }).join('');
 const actions=[3,4,2,5].filter(level=>!([3,4].includes(b.status)&&![3,4].includes(level))&&!([2,3,4].includes(b.status)&&level===5)).map(level=>{
  const disabled=decisionDisabled(b,level);
  const selected=b.status===level;
  return '<button type="button" data-decision="'+level+'" aria-pressed="'+selected+'"'+(disabled?' disabled':'')+'>'+levels[level]+'</button>';
 }).join('');
 return '<article class="quick-item '+kind+(first?' first-pending':'')+(kind==='deferred'?' expanded':'')+'" data-id="'+esc(b.id)+'" data-kind="'+kind+'" tabindex="-1">'+
  (kind==='deferred'?'<button type="button" class="quick-collapse" data-toggle-deferred aria-expanded="true">▾ 收合</button>':'')+
  '<div class="quick-main"><div class="quick-content">'+thumb(b.image_url,'quick-thumb quick-thumb-mobile')+'<a class="quick-title" href="'+esc(target)+'" target="_blank" rel="noopener noreferrer" data-read>'+renderMathTitle(b.title_zh||b.title)+' ↗</a>'+
  original+'<div class="quick-source">'+sourceBadge(b.url)+' · '+esc(readingLabel(b))+'</div>'+secondarySourceLinks(b)+'<div class="quick-date"><a href="/bookmarks/view/?id='+encodeURIComponent(b.id)+'" target="_blank" rel="noopener noreferrer" title="預覽書籤單項頁">'+esc(dateText(b.created_at))+'</a> · <a href="'+readingUrl(b)+'" target="_blank" rel="noopener noreferrer">精讀摘要 ↗</a></div>'+
  thumb(b.image_url,'quick-thumb quick-thumb-desktop')+summaryMarkup(b)+deepReadingMarkup(b.reading?.summary)+
  '</div><div class="quick-actions">'+actions+
  '<button type="button" data-edit>編輯</button>'+
  '<button type="button" class="quick-delete" data-delete>刪除</button>'+writeNoteLink(b)+'</div></div>'+
  '<aside class="quick-categories" aria-label="分類"><div class="quick-category-grid" style="--category-rows-2:'+categoryRows(2)+';--category-rows-3:'+categoryRows(3)+';--category-rows-4:'+categoryRows(4)+'">'+categoryButtons+'</div>'+
  '<div class="quick-add-category"><button type="button" data-show-add-category>＋新增分類</button></div></aside></article>';
}

function findCard(id){
 return [...$('items').querySelectorAll('.quick-item')].find(x=>x.dataset.id===id);
}
function firstPending(){
 return $('items').querySelector('.quick-item[data-kind="pending"]');
}
function focusNext(){
 const next=firstPending();
 if(!next)return;
 next.focus({preventScroll:true});
 ($('items').querySelector('.pending-label')||next).scrollIntoView({block:'start',behavior:'instant'});
}
function render({focus=false,preserveId=null}={}){
 const notice=$('message');
 const noticeTop=notice.getBoundingClientRect().top;
 const keepNotice=notice.classList.contains('error')&&noticeTop>=-10&&noticeTop<window.innerHeight;
 const anchor=preserveId?findCard(preserveId):null;
 const top=anchor?.getBoundingClientRect().top;
 const anchorFocused=anchor===document.activeElement;
 const deferred=state.deferred.slice(0,state.size);
 const recent=state.recent.slice(-state.size);
 const pending=state.pending.slice(0,state.size);
 const last=state.recent.at(-1);
 const lastLabel=last
  ?last.status>=3&&!state.busy.has(last.id)
   ?'<a class="quick-latest" href="/bookmarks/view/?id='+encodeURIComponent(last.id)+
    '" target="_blank" rel="noopener noreferrer" title="另開上一筆公開書籤的正式頁面">'+
    esc(last.status===4?'已推薦':'已公開')+' ↗</a>'
   :'<span class="quick-latest quick-latest-inactive">'+
    esc(last.status===4?'已推薦':last.status===3?'已公開':'不公開')+'</span>'
  :'';
 notice.remove();
 $('items').innerHTML=
  (deferred.length?'<div class="quick-section-label">稍後再決定 · '+state.deferredRemaining+' 筆（點標題展開）</div>':'')+
  deferred.map(b=>card(b,'deferred')).join('')+
  (recent.length?'<div class="quick-section-label">最近已處理 · '+recent.length+' 筆</div>':'')+
  recent.map(b=>card(b,'recent')).join('')+
  '<div class="quick-section-label pending-label"><span>待處理 '+state.remaining.toLocaleString('zh-TW')+' 筆</span>'+lastLabel+'</div>'+
  (pending.length?pending.map((b,i)=>card(b,'pending',i===0)).join(''):
   '<p class="empty">'+(state.remaining?'正在載入待處理書籤…':'目前已全部處理完成。')+'</p>');
 // Keep the message adjacent to the pending section, not above the long
 // deferred/recent history. Retain the node/state across server reconciliation.
 $('items').insertBefore(notice,$('items').querySelector('.pending-label'));
 if(keepNotice){focusMessage();return;}
 if(focus){
  const target=requestedBookmark&&findCard(requestedBookmark);
  if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:'instant'});}
  else focusNext();
  return;
 }
 if(top!==undefined){
  const next=findCard(preserveId);
  if(next){
   if(anchorFocused)next.focus({preventScroll:true});
   window.scrollBy({top:next.getBoundingClientRect().top-top,behavior:'instant'});
  }
 }
}

function updateCard(b){
 const item=findCard(b.id);
 if(!item)return;
 const wasFocused=item===document.activeElement;
 const kind=item.dataset.kind;
 const contentScroll=item.querySelector('.quick-content')?.scrollTop||0;
 const categoryScroll=item.querySelector('.quick-categories')?.scrollTop||0;
 item.outerHTML=card(b,kind,item.classList.contains('first-pending'));
 const replacement=findCard(b.id);
 const content=replacement?.querySelector('.quick-content');
 if(content)content.scrollTop=contentScroll;
 const categories=replacement?.querySelector('.quick-categories');
 if(categories)categories.scrollTop=categoryScroll;
 if(wasFocused)replacement?.focus({preventScroll:true});
}
async function load(size=state.size,{focus=true}={}){
 const generation=++state.generation;
 state.loading=true;
 clearMessageError();
 message('載入中…');
 try{
  const [data,tags]=await Promise.all([quickWindow(size),request('/tags')]);
  if(generation!==state.generation)return;
  state.size=size;
  state.recent=data.recent;
  state.deferred=data.deferred||[];
  state.deferredRemaining=data.deferredRemaining||0;
  state.pending=data.pending;
  state.remaining=data.remaining;
  state.tags=tags;
  state.tagOrders.clear();
  state.loading=false;
  $('size').value=String(size);
  if(requestedBookmark)state.expanded.add(requestedBookmark);
  render({focus});
  if(recaptureOnLoad&&requestedBookmark){
   recaptureOnLoad=false;
   const url=new URL(location.href);url.searchParams.delete('recapture');history.replaceState(history.state,'',url.href);
   const target=capturedBookmark(requestedBookmark);
   if(target&&!String(target.summary||'').trim())void recaptureSummary(target);
  }
  window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-deliver'));
  void repairVisibleReading();
  message('');
 }catch(error){
  if(generation===state.generation){state.loading=false;message(error.message,true);}
 }
}
// Reconcile only once all decisions have finished. Ignore responses overtaken by
// new user actions; this prevents a stale fetch from bringing back processed cards.
async function reconcile(){
 if(state.inflight||state.loading)return;
 const version=state.changeVersion;
 const generation=state.generation;
 const anchor=firstPending()?.dataset.id;
 try{
  const [data,tags]=await Promise.all([
   quickWindow(state.size),request('/tags')
  ]);
  if(generation!==state.generation||version!==state.changeVersion||state.inflight)return;
  state.recent=data.recent;
  state.deferred=data.deferred||[];
  state.deferredRemaining=data.deferredRemaining||0;
  state.pending=data.pending;
  state.remaining=data.remaining;
  state.tags=tags;
  if(state.refreshTagOrder){state.tagOrders.clear();state.refreshTagOrder=false;}
  render({preserveId:anchor});
  window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-deliver'));
  void repairVisibleReading();
 }catch(error){message('已儲存，但同步清單失敗：'+error.message,true);}
}
async function summarizeClipboard(b){
 const id=b.id;
 if(state.loading||state.busy.has(id)||String(b.summary||'').trim())return;
 state.busy.add(id);
 state.inflight++;
 state.changeVersion++;
 state.summaryActivity.set(id,'正在讀取剪貼簿…');
 updateCard(b);
 try{
  if(!navigator.clipboard?.readText)throw Error('瀏覽器無法讀取剪貼簿，可在編輯視窗貼上原文。');
  let content;
  try{
   content=(await navigator.clipboard.readText()).trim();
  }catch{
   throw Error('無法讀取剪貼簿，請允許存取後重試，或在編輯視窗貼上原文。');
  }
  if(!content)throw Error('剪貼簿沒有文字，請先複製文章。');
  if(content.length>150000)throw Error('剪貼簿文字超過 15 萬字元，請縮短後重試。');
  state.summaryActivity.set(id,'正在產生摘要…');
  updateCard(b);
  const result=await queueWrite(id,()=>request('/summary-repair','POST',{id,content},AbortSignal.timeout(105000)));
  b.summary=result.summary;
  if(result.title_zh){b.title=result.title;b.title_zh=result.title_zh;}
  noteSummaryOrigin(id,'clipboard');
  state.summaryActivity.delete(id);
 }catch(error){
  const reason=error.name==='TimeoutError'?'等待摘要逾時，請重試。':error.message;
  state.summaryActivity.set(id,'摘要失敗：'+reason);
 }finally{
  state.busy.delete(id);
  state.inflight--;
  const current=[...state.recent,...state.deferred,...state.pending].find(item=>item.id===id);
  if(current){
   if(!state.summaryActivity.has(id))current.summary=b.summary;
   updateCard(current);
  }
  if(!state.inflight)void reconcile();
 }
}

// The userscript returns text only for links opened here; the source page
// never receives the administrator's authentication or API credentials.
const capturedBookmark=id=>[...state.recent,...state.deferred,...state.pending].find(x=>x.id===id);
function capturedAck(id,nonce){
 window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-ack',{detail:{id,nonce}}));
}
// Source tabs can save directly to D1 without a capture-result DOM event.
const summarySyncs=new Map();
async function syncMissingSummary(id){
 if(summarySyncs.has(id))return summarySyncs.get(id);
 const b=capturedBookmark(id);
 if(!b||String(b.summary||'').trim()||state.loading||state.busy.has(id)||state.writes.has(id))return false;
 const version=state.changeVersion;
 const task=(async()=>{
  const fresh=await request('/'+encodeURIComponent(id));
  if(!fresh||fresh.id!==id||capturedBookmark(id)!==b||state.changeVersion!==version||state.busy.has(id)||state.writes.has(id)||String(b.summary||'').trim())return false;
  b.reading=fresh.reading;
  if(String(fresh.summary||'').trim()){
   for(const key of ['summary','title','title_zh','title_original','image_url','updated_at'])if(key in fresh)b[key]=fresh[key];
   state.summaryActivity.delete(id);
   state.captureAttempts.delete(id);
   state.failedCaptures.delete(id);
   noteSummaryOrigin(id,'article');
   updateCard(b);
   return true;
  }
  updateCard(b);
  return false;
 })();
 summarySyncs.set(id,task);
 try{return await task;}finally{if(summarySyncs.get(id)===task)summarySyncs.delete(id);}
}
function scheduleCaptureCheck(id,attempt,index=0){
 const delays=[12000,18000,30000];
 setTimeout(async()=>{
  if(state.captureAttempts.get(id)!==attempt)return;
  const b=capturedBookmark(id);
  if(!b||String(b.summary||'').trim()){state.captureAttempts.delete(id);return;}
  if(!document.hidden&&!state.loading&&!state.busy.has(id)){
   try{
    if(await syncMissingSummary(id))return;
    if(state.captureAttempts.get(id)!==attempt||state.busy.has(id)||capturedBookmark(id)!==b||String(b.summary||'').trim())return;
    state.summaryActivity.set(id,b.reading?.has_body?'已收到原文，等待摘要儲存…':index===delays.length-1?'尚未確認收到原文，可再次立即擷取。':'等待原文或摘要回傳…');
    updateCard(b);
   }catch{ /* A failed check is not evidence of failed capture. */ }
  }
  if(index+1<delays.length&&state.captureAttempts.get(id)===attempt)scheduleCaptureCheck(id,attempt,index+1);
  else if(state.captureAttempts.get(id)===attempt)state.captureAttempts.delete(id);
 },delays[index]);
}
function beginCaptureCheck(id){
 if(state.captureAttempts.has(id))return;
 const attempt={};state.captureAttempts.set(id,attempt);
 scheduleCaptureCheck(id,attempt);
}
async function syncVisibleMissingSummaries(){
 if(document.hidden||state.loading)return;
 const items=[...state.pending.slice(0,state.size),...state.deferred.filter(b=>state.expanded.has(b.id))];
 for(const b of items){
  if(String(b.summary||'').trim()||state.busy.has(b.id))continue;
  try{await syncMissingSummary(b.id);}catch{ /* Retry on the next foreground visit. */ }
 }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncVisibleMissingSummaries();});
window.addEventListener('pageshow',event=>{if(event.persisted)void syncVisibleMissingSummaries();});
function captureNow(b){
 if(state.busy.has(b.id)||String(b.summary||'').trim())return;
 const saved=state.failedCaptures.get(b.id);
 if(saved){state.failedCaptures.delete(b.id);window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-result',{detail:saved}));return;}
 state.summaryActivity.set(b.id,'正在要求已開啟的原文頁面立即擷取…');
 updateCard(b);
 const attempt={};state.captureAttempts.set(b.id,attempt);
 window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-request',{detail:{id:b.id,url:captureTarget(b),source:b.url,manual:true}}));
 scheduleCaptureCheck(b.id,attempt);
}
window.addEventListener('blog-bookmarks:capture-queued',event=>{
 const b=capturedBookmark(event.detail?.id);
 if(!b||String(b.summary||'').trim())return;
 if(!state.captureAttempts.has(b.id))state.summaryActivity.set(b.id,'已發出原文擷取要求，等待原文頁面回傳；若有驗證請先完成。');
 beginCaptureCheck(b.id);
 updateCard(b);
});
window.addEventListener('blog-bookmarks:capture-result',event=>{
 const {id,nonce,content}=event.detail||{};
 if(!/^[a-f0-9-]{36}$/i.test(String(id||''))||!nonce||typeof content!=='string')return;
 const b=capturedBookmark(id);
 if(!b)return; // Retain the result across page refresh until its card is visible.
 if(String(b.summary||'').trim()){capturedAck(id,nonce);return;}
 if(state.busy.has(id)||state.loading||state.failedCaptures.get(id)?.nonce===nonce)return;
 state.captureAttempts.delete(id);
 if(content.length<60||content.length>150000){
  state.summaryActivity.set(id,'摘要失敗：正文不完整，請改從剪貼簿產生摘要');
  updateCard(b);capturedAck(id,nonce);return;
 }
 state.busy.add(id);state.inflight++;state.changeVersion++;
 state.summaryActivity.set(id,'已取得正文，正在自動產生摘要…');
 updateCard(b);
 void queueWrite(id,()=>request('/summary-repair','POST',{id,content},AbortSignal.timeout(105000)))
  .then(result=>{
   b.summary=result.summary;
   if(result.title_zh){b.title=result.title;b.title_zh=result.title_zh;}
   noteSummaryOrigin(id,'article');
   state.summaryActivity.delete(id);
   state.failedCaptures.delete(id);
   capturedAck(id,nonce);
   message('已從原文產生摘要，請核對醒目框內的內容');
  },error=>{
   state.failedCaptures.set(id,{id,nonce,content});
   state.summaryActivity.set(id,'摘要失敗：'+(error.name==='TimeoutError'?'等待摘要逾時':error.message)+'。可直接重試已擷取原文。');
  }).finally(()=>{
   state.busy.delete(id);state.inflight--;
   updateCard(b);
   if(!state.inflight)void reconcile();
  });
});

function takeDecision(b,level){
 if(state.loading||decisionDisabled(b,level))return;
 const oldStatus=b.status;
 if(oldStatus===level)return;
 clearMessageError();
 const previousRecent=[...state.recent];
 const wasPending=oldStatus<2;
 const wasDeferred=oldStatus===5;
 state.busy.add(b.id);
 state.inflight++;
 state.changeVersion++;
 const next={...b,status:level};
 if(requestedBookmark===b.id){requestedBookmark=null;const url=new URL(location.href);url.searchParams.delete('id');history.replaceState(history.state,'',url.href);}
 state.pending=state.pending.filter(x=>x.id!==b.id);
 state.deferred=state.deferred.filter(x=>x.id!==b.id);
 state.recent=state.recent.filter(x=>x.id!==b.id);
 if(level===5){
  state.deferred=[...state.deferred,next]
   .sort((a,z)=>a.created_at.localeCompare(z.created_at)||a.id.localeCompare(z.id));
  state.expanded.delete(b.id);
  state.deferredRemaining++;
 }else{
  state.recent=[...state.recent,next].slice(-state.size);
 }
  state.tagOrders.clear();
  state.refreshTagOrder=true;
 if(wasPending)state.remaining--;
 if(wasDeferred)state.deferredRemaining--;
 render({focus:wasPending,preserveId:wasPending?null:b.id});
 message('已選擇「'+levels[level]+'」，正在儲存…');
 queueWrite(b.id,()=>request('/'+b.id,'PATCH',{status:level,tags:[...b.tags],quick:true}))
 .then(item=>{
  next.status=item.status;
  message('已儲存：'+levels[item.status]);
 },error=>{
  if(savedWithCacheWarning(error)){
   // The committed D1 write is authoritative. Moving it back to pending on
   // a cache-only error invites the user to apply the same decision again.
   message('「'+(b.title_zh||b.title)+'」：'+error.message,true);
   return;
  }
  // Roll back only the failed record, preserving other concurrent decisions.
  state.pending=state.pending.filter(x=>x.id!==b.id);
  state.deferred=state.deferred.filter(x=>x.id!==b.id);
  state.recent=state.recent.filter(x=>x.id!==b.id);
  if(level===5)state.deferredRemaining--;
  if(wasPending){
   state.pending=[...state.pending,b]
    .sort((a,z)=>a.created_at.localeCompare(z.created_at)||a.id.localeCompare(z.id));
   state.remaining++;
  }else if(wasDeferred){
   state.deferred=[...state.deferred,b]
    .sort((a,z)=>a.created_at.localeCompare(z.created_at)||a.id.localeCompare(z.id));
   state.deferredRemaining++;
  }else{
   const original=previousRecent.find(x=>x.id===b.id)||b;
   const position=previousRecent.findIndex(x=>x.id===b.id);
   state.recent.splice(Math.min(Math.max(0,position),state.recent.length),0,original);
   state.recent=state.recent.slice(-state.size);
  }
  state.changeVersion++;
  render({preserveId:wasPending?null:b.id});
  message('儲存失敗：「'+(b.title_zh||b.title)+'」：'+error.message,true);
 }).finally(()=>{
  state.busy.delete(b.id);
  state.inflight--;
  if(!state.inflight)void reconcile();
 });
}
function changeTag(b,name){
 if(state.busy.has(b.id)||state.loading)return;
 clearMessageError();
 const old=[...b.tags];
 const selected=old.some(t=>t.toLowerCase()===name.toLowerCase());
 if(selected&&[3,4].includes(b.status)&&old.length===1){
  message('公開或推薦的書籤必須保留至少一個分類；請先至完整書籤管理退回未公開',true);
  return;
 }
 const next=selected?old.filter(t=>t.toLowerCase()!==name.toLowerCase()):[...old,name];
 b.tags=next;
 state.changeVersion++;
 updateCard(b);
 const version=state.changeVersion;
 queueWrite(b.id,()=>request('/'+b.id,'PATCH',{tags:next}))
 .then(()=>{
  if(version===state.changeVersion)message('分類已儲存');
 },error=>{
  if(savedWithCacheWarning(error)){
   message('分類：'+error.message,true);
   return;
  }
  if(b.tags===next || b.tags.join('\0')===next.join('\0')){
   b.tags=old;updateCard(b);
  }
  message('分類儲存失敗：'+error.message,true);
 });
}
async function addCategory(b,rawName,rawZh){
 if(state.busy.has(b.id)||state.loading)return false;
 const name=String(rawName||'').trim(),name_zh=String(rawZh||'').trim();
 if(!name||!name_zh||name.length>80||name_zh.length>80){
  $('categoryError').textContent='請輸入 1～80 字的英文與繁體中文分類名稱';
  return false;
 }
 if(state.tags.some(t=>t.name.toLowerCase()===name.toLowerCase())){
  $('categoryError').textContent='英文分類已存在，請直接選取現有分類';
  return false;
 }
 state.busy.add(b.id);state.inflight++;
 $('saveCategory').disabled=true;
 const previous=[...b.tags];
 try{
  const result=await queueWrite(b.id,()=>request('/tags','POST',{name,name_zh,bookmark_id:b.id}));
  Object.assign(b,result.item);
  state.tags=await request('/tags');
  state.changeVersion++;
  [...state.recent,...state.deferred,...state.pending].forEach(updateCard);
  message('已新增並選取分類：'+name);
  return true;
 }catch(error){
  b.tags=previous;
  $('categoryError').textContent='新增分類失敗：'+error.message;
  return false;
 }finally{
  state.busy.delete(b.id);state.inflight--;
  $('saveCategory').disabled=false;
  if(!state.inflight)void reconcile();
 }
}
function openCategoryDialog(b){
 state.categoryTarget=b.id;
 state.categoryScrollY=window.scrollY;
 $('categoryEnglish').value='';
 $('categoryChinese').value='';
 $('categoryError').textContent='';
 document.documentElement.style.scrollSnapType='none';
 $('categoryDialog').showModal();
 $('categoryHeading').focus({preventScroll:true});
}
let manualRedirectValue='',automaticSource='',automaticTarget='';
function renderRedirectModes(mode='manual'){
 const options=redirectOptions($('editUrl').value,$('editUrl').value===automaticSource?automaticTarget:'');
 if(!options.some(x=>x.id===mode))mode='manual';
 const group=$('redirectModes');
 group.innerHTML=options.map(x=>
  '<label class="redirect-choice" title="'+esc(x.title)+'"><input type="radio" name="redirectMode" value="'+esc(x.id)+'"'+
  (mode===x.id?' checked':'')+'><span>'+esc(x.label)+'</span></label>'
 ).join('');
 const field=$('editRedirectUrl');
 field.readOnly=mode!=='manual';
 if(mode==='manual')field.value=manualRedirectValue;
 else field.value=options.find(x=>x.id===mode)?.url||'';
 field.title=field.readOnly?'依所選規則產生；切換至「手動」即可編輯':'可自行輸入固定替代網址，或留空依目前規則';
 field.placeholder=mode==='auto'?'儲存時依目前規則解析':'';
}
function activeRedirectMode(){
 return $('redirectModes').querySelector('input[name="redirectMode"]:checked')?.value||'manual';
}

let editReadingJob=0,editReadingBusy=false;
function showEditReading(value){
 $('editReadingResult').innerHTML=deepReadingMarkup(value.summary);
 $('editReadingGenerate').textContent=value.generating?'產生中…':value.summary?'重新產生精讀摘要':'產生精讀摘要';
 $('editReadingGenerate').disabled=editReadingBusy||!!value.generating;
 $('editReadingStatus').textContent=value.error||(value.generating?'正在產生精讀摘要…':'');
}
function syncEditReading(id,value){
 const b=[...state.recent,...state.pending,...state.deferred].find(x=>x.id===id);
 if(b){b.reading={...b.reading,summary:value.summary,chars:value.chars,words:value.words,minutes:value.minutes,cjk:value.cjk,english:value.english,has_body:!!value.has_body&&value.source==='browser'};updateCard(b);}
 if($('editId').value===id&&$('editDialog').open)showEditReading(value);
}
async function loadEditReading(id){
 const job=++editReadingJob;
 try{
  const value=await request('/reading','POST',{id,mode:'lookup'});
  if(job!==editReadingJob||$('editId').value!==id)return;
  syncEditReading(id,value);
  if(value.generating)setTimeout(()=>{if(job===editReadingJob&&$('editDialog').open)void loadEditReading(id);},4000);
 }catch(e){if(job===editReadingJob)$('editReadingStatus').textContent=e.message;}
}
async function generateEditReading(){
 if(editReadingBusy)return;
 const id=$('editId').value,b=[...state.recent,...state.pending,...state.deferred].find(x=>x.id===id);
 if(!b)return;
 const regenerate=!!b.reading?.summary;
 if(regenerate&&!confirm('重新產生精讀摘要？'))return;
 editReadingBusy=true;++editReadingJob;
 $('editReadingGenerate').disabled=true;
 $('editReadingStatus').textContent='正在擷取正文並產生精讀摘要…';
 try{
  const response=await fetch('/bookmarks/api/admin/reading',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({id,mode:'manual',regenerate,stream:true,...($('editArticleText').value.trim()?{content:$('editArticleText').value.trim(),complete:true}:{})})});
  if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'HTTP '+response.status);
  if(!response.headers.get('Content-Type')?.includes('text/event-stream'))syncEditReading(id,await response.json());
  else{
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',result;
   function frame(raw){if(!raw.startsWith('data:'))return;const e=JSON.parse(raw.slice(5));if(e.type==='stage'&&$('editId').value===id)$('editReadingStatus').textContent=e.text;if(e.type==='result')result=e.result;if(e.type==='error')throw Error(e.error);}
   try{while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const frames=buffer.split('\n\n');buffer=frames.pop();frames.forEach(frame);}buffer+=decoder.decode();if(buffer.trim())frame(buffer);}finally{await reader.cancel().catch(()=>{});}
   if(!result)throw Error('精讀摘要串流中斷，請重新查詢。');syncEditReading(id,result);
  }
 }catch(e){if($('editId').value===id)$('editReadingStatus').textContent=e.message;}
 finally{editReadingBusy=false;if($('editId').value===id){$('editReadingGenerate').disabled=false;}}
}
let editHistoryOpen=false;
let editClosing=false;
function closeEdit(){
 if($('editDialog').open)$('editDialog').close();
 if(editHistoryOpen&&!editClosing){
  editClosing=true;
  history.back();
 }
}
window.addEventListener('popstate',()=>{
 if(!editHistoryOpen)return;
 editHistoryOpen=false;
 editClosing=false;
 if($('editDialog').open)$('editDialog').close();
});
let initialEditTitle;
function edit(b){
 if(state.busy.has(b.id)||editClosing||$('editDialog').open)return;
 $('editId').value=b.id;
 $('editReading').href=readingUrl(b);
 $('editFullManagement').href='/bookmarks/admin/?edit='+encodeURIComponent(b.id);
 showEditReading(b.reading||{});
 void loadEditReading(b.id);
 $('editTitle').value=b.title_zh||b.title||'';
 initialEditTitle=$('editTitle').value;
 $('editOriginalTitle').value=b.title_original||'';
 $('editUrl').value=b.url||'';
 const storedRedirect=b.redirect_url||'';
 automaticSource=b.url||'';automaticTarget=b.automatic_url===b.url?'':b.automatic_url||((b.redirect_is_automatic&&b.preferred_url!==b.url)?b.preferred_url:'');
 const mode=b.redirect_is_automatic?'auto':findRedirectOption(b.url||'',storedRedirect);
 manualRedirectValue=mode==='manual'?storedRedirect:'';
 renderRedirectModes(mode);
 redirectTitleEditor.reset(b.redirect_title);
 $('editImageUrl').value=b.image_url||'';
 imagePreview();
 $('editSummary').value=b.summary||'';
 $('editError').textContent='';
 $('clearEditSummary').hidden=[3,4].includes(b.status);
 $('editArticleText').value='';
 $('editFullTextPanel').open=false;
 summaryEditor.reset();
 referenceEditor.reset(b.references||[]);
 openBookmarkMathPreview();
 $('editDialog').showModal();
 // A same-URL history entry makes the Android browser Back key close editing.
 // Keep focus on a non-input element so opening the dialog never raises the IME.
 history.pushState({...((history.state&&typeof history.state==='object')?history.state:{}),quickReviewEditing:true},'',location.href);
 editHistoryOpen=true;
 $('editHeading').focus({preventScroll:true});
}
function deleteBookmark(b){
 if(state.busy.has(b.id)||state.loading)return;
 if(!confirm('確定永久刪除這筆書籤？'))return;
 clearMessageError();
 const wasPending=b.status<2,wasDeferred=b.status===5;
 state.busy.add(b.id);
 state.inflight++;
 state.changeVersion++;
 state.recent=state.recent.filter(item=>item.id!==b.id);
 state.deferred=state.deferred.filter(item=>item.id!==b.id);
 state.pending=state.pending.filter(item=>item.id!==b.id);
 if(wasPending)state.remaining--;
 if(wasDeferred)state.deferredRemaining--;
 render({focus:wasPending});
 message('正在刪除…');
 queueWrite(b.id,()=>request('/'+b.id,'DELETE')).then(result=>{
  if(!result.deleted)throw Error('找不到書籤');
  message('已刪除');
 },error=>{
  if(savedWithCacheWarning(error)){
   message('已刪除書籤，但公開快取尚未全部更新；請稍後重新整理。',true);
   return;
  }
  if(wasPending){
   state.pending.push(b);
   state.pending.sort((a,z)=>a.created_at.localeCompare(z.created_at)||a.id.localeCompare(z.id));
   state.remaining++;
  }else if(wasDeferred){
   state.deferred.push(b);
   state.deferred.sort((a,z)=>a.created_at.localeCompare(z.created_at)||a.id.localeCompare(z.id));
   state.deferredRemaining++;
  }else state.recent=[...state.recent,b].slice(-state.size);
  state.changeVersion++;
  render();
  message('刪除失敗：'+error.message,true);
 }).finally(()=>{
  state.busy.delete(b.id);
  state.inflight--;
  if(!state.inflight)void reconcile();
 });
}
$('app').innerHTML=
 '<header class="quick-header"><h1>書籤快速處理</h1><nav><a href="/bookmarks/admin/">完整管理</a> · <a href="/bookmarks/admin/triage/">閱讀預篩</a> · <a href="/bookmarks/" target="_blank" rel="noopener">公開列表 ↗</a></nav></header>'+
 '<div class="quick-toolbar"><select id="size" aria-label="顯示數量">'+
 '<option value="3">3＋3＋3</option><option value="6">6＋6＋6</option>'+
 '<option value="10">10＋10＋10</option></select></div>'+
 '<div class="auth" id="auth"></div>'+
 '<div id="message" role="status" aria-live="polite" tabindex="-1"></div>'+
 '<main id="items" aria-label="快速處理清單"></main>'+
 '<dialog id="editDialog" aria-labelledby="editHeading"><form id="editForm">'+
 '<div class="edit-heading-row"><h2 id="editHeading" tabindex="-1" autofocus>編輯書籤</h2><a id="editFullManagement" href="/bookmarks/admin/">完整管理 ↗</a> · <a id="editReading" href="/bookmarks/admin/reading/" target="_blank" rel="noopener noreferrer">精讀摘要 ↗</a></div><input id="editId" type="hidden"><div id="editFields">'+
 '<label>繁體中文標題<input id="editTitle" required maxlength="500" autocomplete="off"></label><div><button type="button" id="translateTitle">翻譯標題</button> <span id="titleProgress" role="status" aria-live="polite"></span></div>'+
 '<label>原文標題<input id="editOriginalTitle" maxlength="500" autocomplete="off"></label>'+
 '<label>原始網址<input id="editUrl" type="url" required></label>'+
 '<div class="redirect-group"><div class="redirect-header"><span>重導向網址</span><div id="redirectModes" role="radiogroup" aria-label="重導向方式"></div></div><input id="editRedirectUrl" type="url" aria-label="重導向網址" autocomplete="off">'+redirectTitleMarkup+'</div>'+
 referenceEditorMarkup+'<div class="edit-image-group"><label>圖片網址（選填，清空即可移除）<input id="editImageUrl" type="url" autocomplete="off" placeholder="https://..."></label><img id="editImagePreview" alt="圖片預覽" hidden></div>'+
 '<label id="editSummaryGroup">摘要（Markdown）<textarea id="editSummary" maxlength="5000" placeholder="支援 Markdown；儲存後點日期預覽"></textarea></label>'+editMathPreviewMarkup+
 '<details id="editFullTextPanel"><summary>貼文章全文，重新產生摘要</summary>'+
 '<label>文章全文（僅用於此次 AI 處理，不儲存於資料庫）<textarea id="editArticleText" placeholder="貼入文章全文，最多 15 萬字元" spellcheck="false"></textarea></label>'+
 '<button type="button" id="regenerateSummary">重新摘要並填入上方欄位</button><span id="summaryProgress" role="status"></span></details>'+
 '<section id="editDeepReading"><button id="editReadingGenerate" type="button">產生精讀摘要</button><span id="editReadingStatus" role="status"></span><div id="editReadingResult"></div></section></div>'+
 '<div id="editError" role="alert" class="error"></div><div class="dialog-actions"><button id="saveEdit" type="submit">儲存</button><button id="clearEditSummary" type="submit">清空摘要並重抓</button><button id="cancelEdit" type="button">取消</button></div>'+
 '</form></dialog>'+
 '<dialog id="categoryDialog" aria-labelledby="categoryHeading"><form id="categoryForm">'+
 '<h2 id="categoryHeading" tabindex="-1">新增分類</h2>'+
 '<label>英文名稱<input id="categoryEnglish" maxlength="80" required autocomplete="off"></label>'+
 '<label>繁體中文名稱<input id="categoryChinese" maxlength="80" required autocomplete="off"></label>'+
 '<p id="categoryError" role="alert"></p>'+
 '<div class="dialog-actions"><button id="saveCategory" type="submit">儲存並選取</button><button id="cancelCategory" type="button">取消</button></div>'+
 '</form></dialog>';
$('editReadingGenerate').onclick=()=>void generateEditReading();
const summaryEditor=createSummaryEditor(request,refreshBookmarkMathPreview);
const redirectTitleEditor=createRedirectTitleEditor(request,()=>activeRedirectMode()==='manual'?$('editRedirectUrl').value:'');
const referenceEditor=createReferenceEditor(request,()=>({url:$('editUrl').value.trim(),redirect_url:$('editRedirectUrl').value.trim()}),summaryEditor.fromReference);
$('editImageUrl').addEventListener('input',imagePreview);
bindBookmarkMathPreview();
document.addEventListener('error',event=>{if(event.target.matches?.('img.quick-thumb, #editImagePreview'))event.target.hidden=true;},true);
$('size').value=String(state.size);
$('redirectModes').addEventListener('change',event=>{
 if(!event.target.matches('input[name="redirectMode"]'))return;
 if(activeRedirectMode()==='manual')renderRedirectModes('manual');
 else renderRedirectModes(activeRedirectMode());
 redirectTitleEditor.changed();
});
$('editRedirectUrl').addEventListener('input',()=>{
 if(activeRedirectMode()==='manual')manualRedirectValue=$('editRedirectUrl').value;
 redirectTitleEditor.changed();
});
$('editRedirectUrl').addEventListener('change',()=>redirectTitleEditor.lookup());
$('editUrl').addEventListener('input',()=>{
 renderRedirectModes(activeRedirectMode());
 redirectTitleEditor.changed();
});

$('cancelCategory').onclick=()=>$('categoryDialog').close();
$('categoryDialog').addEventListener('cancel',event=>{event.preventDefault();$('categoryDialog').close();});
$('categoryDialog').addEventListener('close',()=>{
 const y=state.categoryScrollY;
 document.documentElement.style.scrollSnapType='';
 requestAnimationFrame(()=>window.scrollTo({top:y,behavior:'instant'}));
});
$('categoryForm').addEventListener('submit',async event=>{
 event.preventDefault();
 const b=[...state.recent,...state.deferred,...state.pending].find(x=>x.id===state.categoryTarget);
 if(b&&await addCategory(b,$('categoryEnglish').value,$('categoryChinese').value))$('categoryDialog').close();
});
$('cancelEdit').onclick=closeEdit;
$('editDialog').addEventListener('cancel',event=>{
 event.preventDefault();
 closeEdit();
});
$('editForm').addEventListener('submit',async event=>{
 event.preventDefault();
 const id=$('editId').value;
 const b=[...state.recent,...state.deferred,...state.pending].find(x=>x.id===id);
 if(!b||state.busy.has(id)||$('saveEdit').disabled)return;
 const recapture=event.submitter?.id==='clearEditSummary';
 if([3,4].includes(b.status)&&(recapture||!$('editSummary').value.trim())){
  $('editError').textContent='公開或推薦的摘要不可清空，請先至完整書籤管理退回未公開';return;
 }
 if(recapture&&!confirm('儲存其他編輯、清空摘要並重新擷取？'))return;
 $('editError').textContent='';
 const references=await referenceEditor.collect();
 const redirect_title=await redirectTitleEditor.collect();
 if((!recapture&&!await summaryEditor.prepareSave())||!$('editDialog').open||$('editId').value!==id||state.busy.has(id))return;
 const raw={
  title_zh:$('editTitle').value.trim(),
  title_original:$('editOriginalTitle').value.trim(),
  url:$('editUrl').value.trim(),
  redirect_url:activeRedirectMode()==='auto'?'':$('editRedirectUrl').value.trim(),
  image_url:$('editImageUrl').value.trim(),
  summary:recapture?'':$('editSummary').value.trim(),
  references, ...(redirect_title?{redirect_title}:{})
 };
 if(!raw.title_zh||!raw.url)return;
 if(raw.title_zh===initialEditTitle)delete raw.title_zh;
 state.busy.add(id);
 state.inflight++;
 state.changeVersion++;
 $('saveEdit').disabled=true;
 $('cancelEdit').disabled=true;
 $('clearEditSummary').disabled=true;
 let saved=false;
 try{
  const updated=await queueWrite(id,()=>request('/'+id,'PATCH',raw));
  Object.assign(b,updated);
  saved=true;
  state.summaryActivity.delete(id);
  noteSummaryOrigin(id,null);
  updateCard(b);
  closeEdit();
  message('已儲存');
 }catch(error){$('editError').textContent='編輯失敗：'+error.message;message('編輯失敗：'+error.message,true);}
 finally{
  state.busy.delete(id);
  state.inflight--;
  $('saveEdit').disabled=false;
  $('cancelEdit').disabled=false;
  $('clearEditSummary').disabled=false;
  if(saved&&recapture)void recaptureSummary(b);
  else if(!state.inflight)void reconcile();
 }
});
$('size').addEventListener('change',()=>{
 const size=Number($('size').value);
 if(!choices.includes(size))return;
 const url=new URL(location.href);
 if(size===3)url.searchParams.delete('size');else url.searchParams.set('size',String(size));
 history.replaceState(history.state,'',url.href);
 void load(size);
});
if(local){
 $('auth').innerHTML='<input id="token" type="password" autocomplete="off" placeholder="本機管理 Token"><button type="button" id="login">登入</button>';
 $('token').value=sessionStorage.getItem(tokenKey)||'';
 $('login').addEventListener('click',()=>{
  sessionStorage.setItem(tokenKey,$('token').value);
  state.summarySource=recentSummaryOrigins();
void load();
 });
}
$('items').addEventListener('click',event=>{
 const element=event.target.closest('.quick-item');
 if(!element)return;
 const b=[...state.recent,...state.deferred,...state.pending].find(x=>x.id===element.dataset.id);
 if(!b)return;
 if(event.target.closest('[data-toggle-deferred]')){
  if(state.expanded.has(b.id))state.expanded.delete(b.id);
  else state.expanded.add(b.id);
  updateCard(b);
  return;
 }
 if(event.target.closest('[data-clear-summary]')){void clearSummary(b);return;}
 if(event.target.closest('[data-capture-now]')){captureNow(b);return;}
 if(event.target.closest('[data-summarize-clipboard]')){void summarizeClipboard(b);return;}
 if(event.target.closest('[data-show-add-category]')){openCategoryDialog(b);return;}
 if(event.target.closest('[data-edit]')){edit(b);return;}
 if(event.target.closest('[data-delete]')){deleteBookmark(b);return;}
 const tag=event.target.closest('[data-tag-name]');
 if(tag){changeTag(b,tag.dataset.tagName);return;}
 const decision=event.target.closest('[data-decision]');
 if(decision){takeDecision(b,Number(decision.dataset.decision));return;}
 if(event.target.closest('[data-read]')){
  const readingLink=event.target.closest('a[data-read]');
  if(readingLink)window.dispatchEvent(new CustomEvent('blog-bookmarks:reading-open',{detail:{source:b.url,target:readingLink.href}}));
  if(!String(b.summary||'').trim()){
   const link=event.target.closest('a[data-read]');
   if(link)window.dispatchEvent(new CustomEvent('blog-bookmarks:capture-request',
    {detail:{id:b.id,url:captureTarget(b),source:b.url}}));
    if(link)beginCaptureCheck(b.id);
  }
  if(b.status!==0)return;
  // Opening the source does not advance the queue; it only marks it read.
  b.status=1;
  queueWrite(b.id,()=>request('/'+b.id,'PATCH',{status:1}))
   .catch(error=>message('已開啟原文，但標記已讀失敗：'+error.message,true));
 }
});
void load();
