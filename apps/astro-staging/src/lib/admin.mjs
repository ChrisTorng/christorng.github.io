import { env } from 'cloudflare:workers';
import notes from '../vendor/notes/src/index.js';
import { adminIdentity, allowedOrigin } from '../vendor/notes/src/auth.js';
import { allTags, createNote, listNotes, hasBookmarkReference, publishedNotesByBookmark } from '../vendor/notes/src/data.js';
import { noteArticleHtml } from '../vendor/notes/src/public-content.js';
import { noteTitle } from '../vendor/notes/src/markdown.js';
import { api as bookmarksApi } from '../vendor/bookmarks/src/api.js';
import { create as createBookmark, get as getBookmark, list as listBookmarks, tagsList } from '../vendor/bookmarks/src/data.js';
import { bookmarkArticleHtml, bookmarkPermalink } from '../vendor/bookmarks/src/public-content.js';
import { recommendBookmarkForPublishedNote } from '../vendor/bookmarks/src/note-publish.js';

import { detail } from './catalog.mjs';
import { snapshotPayload, snapshotSelection } from './snapshot-copy.mjs';

const stageHost='blog-staging.christorng.idv.tw';
const noStore={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive'};
const json=(value,status=200)=>Response.json(value,{status,headers:noStore});
const uncached = res => {
  const headers=new Headers(res.headers);
  for(const [k,v] of Object.entries(noStore)) headers.set(k,v);
  return new Response(res.body,{status:res.status,statusText:res.statusText,headers});
};
const noCache={async purgePublic(){return true}};
const safeCtx={exports:{PublicCache:noCache}}; // no background crawls or AI side effects
const stagingOrigin=url=>url.hostname===stageHost||['127.0.0.1','localhost'].includes(url.hostname);
const enabled=(url)=>stagingOrigin(url)&&env.NOTES_STAGE&&env.BOOKMARKS_STAGE;
function environments(url){
  // Explicit allowlist. Do not spread the Worker environment into legacy code.
  const base={SITE_URL:url.origin,AUTH_MODE:env.LOCAL_ADMIN_TOKEN&&url.hostname!==stageHost?'local':'staging',
    ACCESS_TEAM_DOMAIN:env.ACCESS_TEAM_DOMAIN,ACCESS_AUD:env.ACCESS_AUD,ACCESS_ALLOWED_EMAIL:env.ACCESS_ALLOWED_EMAIL,
    LOCAL_ADMIN_TOKEN:url.hostname===stageHost?undefined:env.LOCAL_ADMIN_TOKEN};
  const noteEnv={...base,DB:env.NOTES_STAGE};
  const bookmarkEnv={...base,DB:env.BOOKMARKS_STAGE};
  const renderBookmark=async(id,includePrivate=false,mathMode='web')=>{
    const row=await getBookmark(env.BOOKMARKS_STAGE,id,includePrivate);
    if(!row)return null;
    return bookmarkArticleHtml(row,await tagsList(env.BOOKMARKS_STAGE,includePrivate),'',url.origin+bookmarkPermalink(row),false,{showReading:false,mathMode});
  };
  const publishedHtml=async(ids,mathMode='web')=>{
    const out={};
    for(const row of await publishedNotesByBookmark(env.NOTES_STAGE,ids)){
      out[row.bookmark_id]=(out[row.bookmark_id]||'')+noteArticleHtml(row,url.origin,'',{asReference:true,mathMode});
    }
    return out;
  };
  bookmarkEnv.NOTE_REFERENCES={hasReference:id=>hasBookmarkReference(env.NOTES_STAGE,id),publishedHtml,invalidatePublic:noCache.purgePublic};
  noteEnv.BOOKMARK_EDITOR={
    recommendForPublishedNote:id=>recommendBookmarkForPublishedNote(bookmarkEnv,id),
    invalidatePublic:noCache.purgePublic,
    previewBookmark:id=>renderBookmark(id,true),
  };
  noteEnv.BOOKMARKS={fetch:async req=>{
    const pathname=new URL(typeof req==='string'?req:req.url).pathname;
    const id=pathname.match(/^\/bookmarks\/api\/embed\/([a-f0-9-]{36})\/?$/i)?.[1];
    if(!id)return json({error:'Staging bookmark not found'},404);
    const response=await bookmarksApi(new Request(url.origin+pathname),bookmarkEnv,new URL(url.origin+pathname),safeCtx);
    return response;
  }};
  return {noteEnv,bookmarkEnv,renderBookmark,publishedHtml};
}
const assets=/^\/(?:notes\/(?:editor\/?|editor(?:-state)?\.(?:js|css))|bookmarks\/(?:admin(?:\/(?:quick|repair|triage))?\/?|admin(?:-quick|-triage)?\.(?:js|css)|(?:redirect-options|reference-editor|source-meta)\.mjs)|shared\/math-v1\/[a-z0-9_./-]+)$/i;
const apiPaths=/^\/(notes|bookmarks)\/api\/admin(?:\/|$)/;
const blockedBookmark=/^\/(?:triage\/(?:score|inspect|paste)|image|summary-repair\/(?:from-reading|preview)|reference|enrich|ingest-token)(?:\/|$)/;
export async function adminResponse(request) {
  const url=new URL(request.url);
  const path=url.pathname;
  if(!assets.test(path)&&!apiPaths.test(path)&&!path.startsWith('/_staging-admin/'))return null;
  if(path.startsWith('/_staging-admin/')||!enabled(url))return json({error:'測試管理區未開放'},403);
  const {noteEnv,bookmarkEnv}=environments(url);
  if(!await adminIdentity(request,noteEnv))return json({error:'尚未通過測試站管理驗證'},401);
  if(!allowedOrigin(request,noteEnv))return json({error:'不允許跨來源修改'},403);
  if(apiPaths.test(path)){
    if(path.startsWith('/notes/'))return uncached(await notes.fetch(request,noteEnv,safeCtx,true));
    const suffix=path.slice('/bookmarks/api/admin'.length);
    if(!['GET','HEAD'].includes(request.method)
       && (blockedBookmark.test(suffix)||suffix==='/'&&request.method==='POST'&&request.headers.get('Content-Type')?.includes('multipart')))
      return json({error:'此測試環境未啟用外部擷取、公開快取清除或 Workers AI'},501);
    return uncached(await bookmarksApi(request,bookmarkEnv,url,safeCtx));
  }
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  const file=path.split('/').at(-1)?.includes('.')?path:path.replace(/\/$/,'')+'/';
  const res=await env.ASSETS.fetch(new Request('https://stage-catalog.invalid/_staging-admin'+file,{method:request.method}));
  if(!res.ok)return json({error:'測試前端資源不存在'},res.status===404?404:502);
  return uncached(res);
}
export async function editedContent(url, withBodies=false, mathMode='web', withCards=false) {
  if(!enabled(url))return [];
  const {bookmarkEnv,renderBookmark,publishedHtml}=environments(url);
  const [n,b]=await Promise.all([listNotes(env.NOTES_STAGE,{pageSize:100}),listBookmarks(env.BOOKMARKS_STAGE,{filter:'published'})]);
  const noteRows=await Promise.all(n.items.map(async w=>({
    kind:'notes',slug:w.slug,id:w.id,title:noteTitle(w),date:w.published_at||w.created_at,
    tags:w.tags||[],summary:w.markdown?.slice(0,120)||'',guid:'urn:stage:note:'+w.id,permalink:false,edited:true,
    ...(withCards?{cardSource:w}:{}),
    body:withBodies?noteArticleHtml(w,url.origin,w.bookmark_id?await renderBookmark(w.bookmark_id,false,mathMode):'',{mathMode}):undefined,
  })));
  const bmRows=await Promise.all(b.items.map(async w=>({
    kind:'bookmarks',slug:w.slug,id:w.id,title:w.title,date:w.published_at||w.created_at,publicDay:w.status_at,recommended:w.status===4,
    searchText:[w.title_original,w.url,w.redirect_url,w.summary].filter(Boolean).join(' '),
    tags:(w.tags||[]).map(t=>String(t).toLowerCase()),summary:w.summary||'',guid:'urn:stage:bookmark:'+w.id,permalink:false,edited:true,
    ...(withCards?{cardSource:w}:{}),
    body:withBodies?bookmarkArticleHtml(w,await tagsList(bookmarkEnv.DB), (await publishedHtml([w.id],mathMode))[w.id]||'',url.origin+bookmarkPermalink(w),false,{showReading:false,mathMode}):undefined,
  })));
  return [...noteRows,...bmRows].filter(r=>r.slug);
}

export async function draftIndex(request) {
  const url=new URL(request.url);
  if(!enabled(url))return {status:403,items:[]};
  const {noteEnv}=environments(url);
  if(!await adminIdentity(request,noteEnv))return {status:401,items:[]};
  const items=[];
  for(let page=1;page<=100;page++){
    const data=await listNotes(env.NOTES_STAGE,{includeDraft:true,pageSize:100,page});
    for(const row of data.items.filter(r=>r.status==='draft'))
      items.push({id:row.id,title:noteTitle(row),updatedAt:row.updated_at});
    if(page>=data.pages)break;
  }
  items.sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  return {status:200,items};
}


// This convenience flow selects only prebuilt anonymous snapshots; it never requests
// live data or lets the browser choose a write binding, primary key, or status.
export async function copyPublicSnapshot(request) {
  const url=new URL(request.url);
  if(!enabled(url))return {status:403};
  const {noteEnv}=environments(url);
  if(!await adminIdentity(request,noteEnv))return {status:401};
  if(!['GET','HEAD','POST'].includes(request.method))return {status:405};
  const mutating=request.method==='POST';
  if(mutating && (request.headers.get('origin')!==url.origin || !allowedOrigin(request,noteEnv)))return {status:403};
  let params=url.searchParams;
  if(mutating){
    if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return {status:415};
    // This native form contains only kind and slug, not arbitrary record fields.
    const reader=request.body?.getReader();
    let body='', size=0;
    if(!reader)return {status:400};
    const decoder=new TextDecoder();
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>2048){await reader.cancel();return {status:413};}
      body+=decoder.decode(value,{stream:true});
    }
    params=new URLSearchParams(body+decoder.decode());
  }
  const selection=snapshotSelection(params);
  if(!selection)return {status:params.size||mutating?404:200};
  const source=await detail(selection.kind,selection.slug);
  const input=snapshotPayload(source,selection);
  if(!input)return {status:404};
  if(!mutating)return {status:200,selection,title:source.title};
  // Reserve the clone's own slug even before publication. Vendor public reads
  // still filter by status; a new UUID prevents collisions with original URLs.
  const slug='stage-copy-'+crypto.randomUUID();
  if(await detail(selection.kind,slug))throw new Error('Staging clone slug collision');
  if(selection.kind==='notes'){
    const note=await createNote(env.NOTES_STAGE,{...input,tags:input.tags.filter(t=>allTags.some(row=>row.id===t))});
    await env.NOTES_STAGE.prepare("UPDATE notes SET slug=? WHERE id=? AND status='draft'").bind(slug,note.id).run();
    return {status:303,location:'/notes/editor/?id='+encodeURIComponent(note.id)};
  }
  // Direct local create avoids the production API's classification and enrichment.
  let created;
  try { created=await createBookmark(env.BOOKMARKS_STAGE,input); }
  catch(error){
    // Some equivalent public alternate URLs normalize to the original. Don't
    // invent a replacement URL or change a pre-existing staging row.
    if(error.message==='重導向網址無效')return {status:422};
    throw error;
  }
  const {item,alreadyExists}=created;
  if(alreadyExists)return {status:409,location:'/bookmarks/admin/?edit='+encodeURIComponent(item.id)};
  await env.BOOKMARKS_STAGE.prepare('UPDATE bookmarks SET slug=? WHERE id=? AND stage=0').bind(slug,item.id).run();
  return {status:303,location:'/bookmarks/admin/?edit='+encodeURIComponent(item.id)};
}
