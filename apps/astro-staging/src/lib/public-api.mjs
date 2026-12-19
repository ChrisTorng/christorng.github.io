import { env } from 'cloudflare:workers';
import { asset, index } from './catalog.mjs';
import { adminIdentity } from '../vendor/notes/src/auth.js';
import { allTags, listNotes } from '../vendor/notes/src/data.js';
import { noteArticleHtml, noteBodyHtml } from '../vendor/notes/src/public-content.js';
import { noteTitle } from '../vendor/notes/src/markdown.js';
import { list as listBookmarks, tagsList } from '../vendor/bookmarks/src/data.js';
import { bookmarkArticleHtml } from '../vendor/bookmarks/src/public-content.js';

const site='blog-staging.christorng.idv.tw';
const notesId=/^(?:\d{8}-[a-z0-9]+|[a-f0-9-]{36})$/;
const bookmarkId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive',
  'X-Content-Type-Options':'nosniff'};
const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{...headers,...extra}});
const missing=()=>json({error:'資料不存在'},404);
const pageSize=20;
const date=(x)=>x.published_at||x.created_at||'';
const lower=(x)=>String(x??'').replace(/[A-Z]/g,c=>c.toLowerCase());
const paginate=(items,page)=>{
  return {items:items.slice((page-1)*pageSize,page*pageSize),page,
    pages:Math.max(1,Math.ceil(items.length/pageSize)),total:items.length};
};
const byNewest=(a,b)=>Date.parse(date(b))-Date.parse(date(a))||String(b.id).localeCompare(String(a.id));
const stringFields=(row,keys)=>Object.fromEntries(keys.map(k=>[k,typeof row[k]==='string'?row[k]:null]));
const dayFields=['created_at','updated_at','published_at','starred_at','status_at'];
const text=(x)=>typeof x==='string'?x:'';
const urlValue=(x)=>{
  try {
    if(typeof x!=='string'||/\s|\\/.test(x))return null;
    const u=new URL(x);
    return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?x:null;
  } catch {return null;}
};
const metric=(r)=>Object.fromEntries(['chars','words','cjk','english','minutes']
  .filter(k=>Number.isFinite(r?.[k])).map(k=>[k,r[k]]));
const notePayload=(r,publicIds)=>({
  ...stringFields(r,['id','slug','rss_guid','title','markdown','created_at','updated_at','published_at']),
  status:'published',bookmark_id:publicIds.has(r.bookmark_id)?r.bookmark_id:null,
  bookmark_title:null,bookmark_url:null,tags:r.tags.filter(t=>allTags.some(a=>a.id===t))
});
const bookmarkPayload=(r)=>({
  ...stringFields(r,['id','slug','rss_guid','title','title_original','title_zh','summary','source','redirect_title']),
  ...Object.fromEntries(['url','normalized_url','redirect_url','image_url','preferred_url'].map(k=>[k,urlValue(r[k])])),
  ...Object.fromEntries(dayFields.map(k=>[k,/^\d{4}-\d{2}-\d{2}$/.test(r[k])?r[k]:null])),
  status:r.status,read_at:null,tags:r.tags.filter(t=>typeof t==='string'),
  references:(Array.isArray(r.references)?r.references:[]).filter(x=>urlValue(x?.url))
    .map(x=>({url:x.url,title:text(x.title),kind:x.kind==='hacker-news'?'hacker-news':'link'})),
  reading_summary:r.reading_summary&&typeof r.reading_summary.summary==='string'?{
    summary:r.reading_summary.summary,original:metric(r.reading_summary.original),
    summary_metrics:metric(r.reading_summary.summary_metrics),
    reduction_percent:Number.isFinite(r.reading_summary.reduction_percent)?r.reading_summary.reduction_percent:null,
    stats_lines:Array.isArray(r.reading_summary.stats_lines)?r.reading_summary.stats_lines.filter(x=>typeof x==='string').slice(0,3):[],
  }:null,
});
async function allPages(select){
  const first=await select(1);
  if(first.pages>100)throw new Error('Staging query budget exceeded');
  const rows=[...first.items];
  for(let page=2;page<=first.pages;page++) rows.push(...(await select(page)).items);
  return rows;
}
function merged(snapshot,staging,accept){
  if(!Array.isArray(snapshot))throw new Error('Public API snapshot unavailable');
  return [...new Map([...snapshot,...staging].filter(accept).map(x=>[x.id,x])).values()];
}
function tagData(defs,bookmarks){
  const byName=new Map();
  const counts=new Map();
  for(const t of defs)for(const name of [t.id,t.name,t.name_zh])if(name)byName.set(lower(name),t.id);
  const forRow=b=>new Set(b.tags.map(t=>byName.get(lower(t))).filter(Boolean));
  for(const row of bookmarks){
    for(const id of forRow(row))counts.set(id,(counts.get(id)||0)+1);
  }
  const visible=[...new Map(defs.map(t=>[t.id,t])).values()]
    .flatMap(t=>counts.has(t.id)?[{id:t.id,name:t.name,name_zh:t.name_zh??null,count:counts.get(t.id)}]:[])
    .sort((a,b)=>b.count-a.count||(a.name>b.name?1:a.name===b.name?0:-1));
  return {visible,forRow};
}
function bookmarkOrder(rows,params,tags){
  const tag=lower(params.get('tag')), needle=lower(params.get('q')).slice(0,100);
  const limit=k=>/^\d{4}-\d{2}-\d{2}$/.test(params.get(k))?params.get(k):'';
  const from=limit('from'),to=limit('to');
  const sort=params.get('sort');
  return rows.filter(x=>(!tag||tags.forRow(x).has(tag))&&
    (!from||x.status_at>=from)&&(!to||x.status_at&&x.status_at<=to)&&
    (!needle||['title','title_original','title_zh','url','redirect_url','summary'].some(k=>lower(x[k]).includes(needle))))
    .sort((a,b)=>{
      const byId=String(b.id).localeCompare(String(a.id));
      const byDay=String(b.status_at??'').localeCompare(String(a.status_at??''));
      const byTitle=lower(a.title)>lower(b.title)?1:lower(a.title)===lower(b.title)?0:-1;
      if(sort==='title')return byTitle||byId;
      if(sort==='old')return -byDay;
      if(sort==='recommended'&&a.status!==b.status)return b.status-a.status;
      return byDay;
    });
}

async function publicRead(request,u,kind,key){
  if(kind==='notes'&&key==='session'){
    const local=u.hostname!==site;
    const admin=await adminIdentity(request,{
      AUTH_MODE:local?'local':'staging',LOCAL_ADMIN_TOKEN:local?env.LOCAL_ADMIN_TOKEN:undefined,
      ACCESS_TEAM_DOMAIN:env.ACCESS_TEAM_DOMAIN,ACCESS_ALLOWED_EMAIL:env.ACCESS_ALLOWED_EMAIL,ACCESS_AUD:env.ACCESS_AUD,
    });
    return json({admin:Boolean(admin)});
  }
  if(kind==='notes'&&key==='tags')return json(allTags);
  const combined=kind==='notes'&&key==='all';
  const withBookmarkBodies=combined||kind==='bookmarks'&&key.startsWith('embed/');
  const [archivedBms,newBms,archivedNotes,newNotes,tagDefs,stageTags]=await Promise.all([
    asset('api-bookmarks.json'),
    allPages(page=>listBookmarks(env.BOOKMARKS_STAGE,{filter:'published',page})),
    asset('api-notes.json'),
    allPages(page=>listNotes(env.NOTES_STAGE,{pageSize:100,page})),
    withBookmarkBodies||kind==='bookmarks'?asset('api-bookmark-tags.json'):[],
    withBookmarkBodies||kind==='bookmarks'?tagsList(env.BOOKMARKS_STAGE):[],
  ]);
  const bookmarks=merged(archivedBms,newBms,x=>(x.status===3||x.status===4)&&bookmarkId.test(x.id)&&Array.isArray(x.tags)).map(bookmarkPayload);
  const publicIds=new Set(bookmarks.map(x=>x.id));
  const notes=merged(archivedNotes,newNotes,x=>x.status==='published'&&notesId.test(x.id)&&Array.isArray(x.tags)).map(x=>notePayload(x,publicIds));
  const tags=tagData([...(tagDefs||[]),...stageTags],bookmarks);
  const relatedNotes=id=>notes.filter(x=>x.bookmark_id===id).map(x=>noteArticleHtml(x,u.origin,'',{asReference:true})).join('')||undefined;
  const bmHtml=(b,showReading=true,mathMode='web')=>bookmarkArticleHtml(b,tags.visible,'','/bookmarks/'+b.slug+'/',false,{showReading,mathMode});
  const params=u.searchParams;
  const page=Math.min(100000,Math.max(1,Math.trunc(Number(params.get('page'))||1)));
  if(kind==='bookmarks'){
    if(key==='tags')return json(tags.visible);
    if(!key){
      const data=paginate(bookmarkOrder(bookmarks,params,tags),page);
      return json({...data,items:data.items.map(x=>({...x,related_notes_html:relatedNotes(x.id)}))});
    }
    const item=bookmarks.find(x=>x.id===key.replace(/^embed\//,''));
    if(!item)return missing();
    if(!key.startsWith('embed/'))return json({...item,related_notes_html:relatedNotes(item.id)});
    const body=bmHtml(item,params.get('reading')!=='0',params.get('math')==='rss'?'rss':'web');
    return new Response(body,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"}});
  }

  if(key==='categories')return json(allTags.map(t=>({...t,noteCount:notes.filter(x=>x.tags.includes(t.id)).length})));
  if(key&&!combined){
    const item=notes.find(x=>x.id===key);
    return item?json(item):missing();
  }
  const tag=params.get('tag');
  if(tag&&!allTags.some(t=>t.id===tag))return json({error:'未知的 Tag'},400);
  const visible=notes.filter(x=>!tag||x.tags.includes(tag)).sort(byNewest);
  if(!combined)return json({...paginate(visible,page),pageSize});
  const entries=(await index()).filter(r=>r.kind==='blogs'&&(!tag||r.tags.includes(tag)));
  const items=[
    ...visible.map(x=>({kind:'note',...x,date:date(x),displayTitle:noteTitle(x)})),
    ...entries.map(x=>({kind:'blog',slug:x.slug,title:x.title,date:new Date(x.date).toISOString(),
      url:u.origin+'/blogs/'+x.slug+'/',summary:x.summary||'',tags:x.tags,guid:x.guid})),
  ].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const out=paginate(items,page);
  return json({...out,items:out.items.map(x=>{
    if(x.kind==='blog')return x;
    const associated=bookmarks.find(b=>b.id===x.bookmark_id);
    return {...x,html:noteBodyHtml(x,u.origin,associated?bmHtml(associated,false):'')};
  }),warning:null});
}

export async function publicApiResponse(request){
  const u=new URL(request.url);
  const route=u.pathname.match(/^\/(notes|bookmarks)\/api(?:\/(.*?))?\/?$/);
  if(!route)return null;
  const [,kind,raw]=route;
  const key=raw||'';
  // Never delegate an unknown public API request to a live vendor handler.
  if(kind==='bookmarks'&&/^ingest(?:\/|$)/.test(key))return json({error:'測試站未啟用外部匯入'},['GET','HEAD'].includes(request.method)?403:405);
  const known=kind==='notes'
    ? ['', 'session','categories','tags','all'].includes(key)||notesId.test(key)
    : !key||key==='tags'||bookmarkId.test(key.replace(/^embed\//,''));
  if(!known)return missing();
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405,{Allow:'GET, HEAD'});
  if(![site,'localhost','127.0.0.1'].includes(u.hostname)||!env.NOTES_STAGE||!env.BOOKMARKS_STAGE)
    return json({error:'測試站讀取介面未開放'},403);
  try {
    const result=await publicRead(request,u,kind,key);
    if(request.method!=='HEAD')return result;
    await result.body?.cancel();
    return new Response(null,{status:result.status,headers:result.headers});
  } catch(error) {
    console.warn('Staging public API unavailable',kind,error?.name);
    return json({error:'測試資料暫時無法讀取'},503);
  }
}
