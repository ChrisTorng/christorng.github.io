import { bookmarkFilters, bookmarkWindow } from './bookmark-filters.mjs';
import { publishedUpstream } from './production-upstream.mjs';
import { releaseTarget } from './release-target.mjs';
const origin=releaseTarget('production').origin;
const idPattern=/^[a-z0-9-]{1,150}$/;
const notePageLimit=5; // 100 public notes through the current 20-per-page API.
const jsonLimit=2_000_000;

async function publicJson(env,section,path,params={},cache=undefined){
 const qs=new URLSearchParams(Object.entries(params).sort()).toString();
 const key=new Request(origin+'/_astro-production-cache/v1'+path+(qs?'?'+qs:''));
 let cached;
 try{cached=await cache?.match(key);}catch{}
 if(cached)return cached.json();
 const res=await publishedUpstream(env,section,path,params);
 const data=await res.text();
 if(data.length>jsonLimit)throw Error('Oversized production public payload');
 const parsed=JSON.parse(data);
 try{
  await cache?.put(key,new Response(data,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=30'}}));
 }catch{}
 return parsed;
}

function approvedRow(row,kind){
 if(!idPattern.test(row?.id||'')||!idPattern.test(row?.slug||'')||!Array.isArray(row.tags)||
    row.tags.some(t=>typeof t!=='string'))throw Error('Invalid published record');
 const note=kind==='notes';
 if(note?row.status!=='published':row.status!==3&&row.status!==4)throw Error('Non-public record in production public endpoint');
 const date=(note?row.published_at:row.status_at)||row.created_at;
 if(!Number.isFinite(Date.parse(date)))throw Error('Invalid published date');
 const fallback=note?String(row.markdown??'').replace(/^\s*#+\s*/,'').split('\n')[0].trim().slice(0,100):'';
 return {kind,id:row.id,slug:row.slug,title:row.title||fallback||'隨筆',date,
  tags:row.tags,summary:note?String(row.markdown??'').slice(0,120):row.summary||'',
  cardSource:row,production:true};
}

function pageRecords(p,page){
 if(!Array.isArray(p?.items)||p.items.length>20||p.page!==page||
    !Number.isSafeInteger(p.total)||p.total<0||!Number.isSafeInteger(p.pages)||p.pages<1)
   throw Error('Invalid public pagination');
 return p;
}
async function allNotes(env,cache){
 const first=pageRecords(await publicJson(env,'notes','/notes/api/',{page:'1'},cache),1);
 if(first.pages>notePageLimit)throw Error('Production notes exceeded the bounded home catalog; cursor required');
 const rows=[...first.items];
 for(let page=2;page<=first.pages;page++)
   rows.push(...pageRecords(await publicJson(env,'notes','/notes/api/',{page:String(page)},cache),page).items);
 if(new Set(rows.map(x=>x.id)).size!==rows.length||rows.length!==first.total)throw Error('Published notes changed during pagination');
 return rows.map(x=>approvedRow(x,'notes'));
}

export async function productionList(env,request,state,{index},cache){
 const u=new URL(request.url);
 const kind=state.kind||'';
 const requested=state.page??1;
 if(!Number.isSafeInteger(requested)||requested<1||requested>200)return {status:404};
 if(kind==='bookmarks'){
  const defs=await publicJson(env,'bookmarks','/bookmarks/api/tags',{},cache);
  if(!Array.isArray(defs)||defs.length>500||
      defs.some(x=>!idPattern.test(x?.id||'')||!Number.isSafeInteger(x.count)||x.count<1||
        typeof x.name!=='string'||x.name_zh!=null&&typeof x.name_zh!=='string'))
    throw Error('Invalid bookmark tag catalog');
  if(state.tag&&!defs.some(t=>t.id===state.tag))return {status:404};
  const filter=bookmarkFilters(u.searchParams),q=(u.searchParams.get('q')||'').trim().slice(0,100);
  if(bookmarkWindow(u.searchParams.get('from'),u.searchParams.get('to')).invalid)
   return {rows:[],total:0,categoryDefs:defs,page:requested};
  const params={page:String(requested)};
  for(const [k,v] of Object.entries({tag:state.tag,q,...filter}))if(v&&!(k==='sort'&&v==='new'))params[k]=v;
  const p=pageRecords(await publicJson(env,'bookmarks','/bookmarks/api/',params,cache),requested);
  if(requested>p.pages)return {status:404};
  return {rows:p.items.map(x=>approvedRow(x,'bookmarks')),total:p.total,categoryDefs:defs,page:requested};
 }
 if(kind&&kind!=='notes'&&kind!=='blogs')return {status:404};
 // The static catalog is article-only; resume an edited or removed note only
 // if it is present in the current bounded production listing.
 const articles=kind==='notes'?[]:(await index()).filter(x=>x.kind==='blogs');
 const notes=kind==='blogs'?[]:await allNotes(env,cache);
 const rows=[...articles,...notes];
 const q=(u.searchParams.get('q')||'').trim().slice(0,100).toLocaleLowerCase();
 const matched=rows.filter(x=>(!state.tag||x.tags.includes(state.tag))&&
   (!q||[x.title,x.subtitle,x.summary,x.searchText,x.kind==='blogs'?x.slug:'',...x.tags].some(v=>String(v??'').toLocaleLowerCase().includes(q))))
   .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.slug.localeCompare(b.slug));
 const visible=matched.slice((requested-1)*20,requested*20);
 const ids=[...new Set(visible.filter(x=>x.kind==='notes').map(x=>x.cardSource.bookmark_id))]
   .filter(x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x));
 const byId=new Map();
 for(let n=0;n<ids.length;n+=4)await Promise.all(ids.slice(n,n+4).map(async id=>{
   const embed=await publicBookmarkEmbed(env,id,cache);
   if(embed)byId.set(id,embed);
 }));
 return {rows,page:requested,bookmarkEmbeds:byId};
}

async function publicBookmarkEmbed(env,id,cache){
 if(!env.BOOKMARKS_LIVE?.fetch)return '';
 const url=origin+'/bookmarks/api/embed/'+id+'?reading=0';
 const key=new Request(origin+'/_astro-production-cache/v1/bookmarks/notes-embed/'+id);
 try{
  const hit=await cache?.match(key);
  if(hit)return hit.text();
 }catch{}
 try {
  const r=await env.BOOKMARKS_LIVE.fetch(new Request(url,{redirect:'manual',headers:{accept:'text/html'}}));
  if(r.status!==200||!r.headers.get('Content-Type')?.startsWith('text/html'))return '';
  const html=await r.text();
  if(html.length>140_000)return '';
  try{await cache?.put(key,new Response(html,{headers:{'Cache-Control':'public, max-age=30','Content-Type':'text/html; charset=utf-8'}}));}
  catch{}
  return html;
 } catch {return '';}
}

function unavailable(code=503){return new Response(null,{status:code,headers:{'Cache-Control':'private, no-store'}});}
export async function productionLegacyPage(env,request,kind,options={}){
 const service=kind==='notes'?env.NOTES_LIVE:kind==='bookmarks'?env.BOOKMARKS_LIVE:null;
 if(!service?.fetch)return unavailable();
 const u=new URL(request.url), path=u.pathname;
 if(u.origin!==origin||!new RegExp('^/'+kind+'/(?:[a-z0-9-]{1,150}/?|sitemap\\.xml)$').test(path))return unavailable(404);
 // The old ID/slug handlers only need the id and not a browser cookie.
 const url=new URL(path,origin);
 if(path.replace(/\/$/,'')==='/'+kind+'/view'&&u.searchParams.has('id')){
   const id=u.searchParams.get('id');
   if(!idPattern.test(id))return unavailable(404);
   url.searchParams.set('id',id);
 }
 let r;
 try{r=await service.fetch(new Request(url,{method:request.method,redirect:'manual'}));}
 catch{return unavailable();}
 if(r.status===404)return unavailable(404);
 if([301,302,307,308].includes(r.status)){
   const location=r.headers.get('Location');
   if(!location)return unavailable();
   const t=new URL(location,origin);
   // A private or missing bookmark may only redirect to the protected preview
   // endpoint for the exact requested UUID. Never forward credentials or data.
   const id=url.searchParams.get('id');
   if(kind==='bookmarks'&&path.replace(/\/$/,'')==='/bookmarks/view'&&r.status===302&&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id||'')&&
      t.origin===origin&&t.pathname==='/bookmarks/api/admin/preview/'&&
      t.search==='?id='+encodeURIComponent(id)&&!t.hash){
     return new Response(null,{status:302,headers:{Location:t.pathname+t.search,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive'}});
   }
   if(t.origin!==origin||t.href===url.href||
      !new RegExp('^/'+kind+'/[a-z0-9-]{1,150}/$').test(t.pathname)||t.search||t.hash)return unavailable();
   return new Response(null,{status:r.status,headers:{Location:t.pathname}});
 }
 if(r.ok&&r.status===200){
   if(options.idAlias || path.replace(/\/$/,'')==='/'+kind+'/view')return unavailable(404);
   return r;
 }
 return unavailable();
}
