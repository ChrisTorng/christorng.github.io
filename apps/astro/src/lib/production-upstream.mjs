import { cutoverRoute, releaseTarget } from './release-target.mjs';
const origin=releaseTarget('production').origin;
const drafts='https://christorng-blog-drafts.vercel.app/drafts/';
const noStore={'Cache-Control':'private, no-store'};
const requestError=(status)=>new Response(null,{status,headers:noStore});
const safeMethod=(req)=>req.method==='GET'||req.method==='HEAD';

// Production Worker binding facade. No public request can supply an upstream
// URL. An Access JWT is forwarded only to the existing authenticated owner.
export async function productionOwnedRoute(request, env){
 const url=new URL(request.url);
 if(url.origin!==origin)return requestError(421);
 switch(cutoverRoute(url.pathname)){
  case 'reject': return requestError(404);
  case 'private-drafts': return safeMethod(request)?new Response(null,{status:302,headers:{
    ...noStore,Location:drafts,'X-Robots-Tag':'noindex, nofollow, noarchive',
  }}):requestError(405);
  case 'notes-worker': return callOwner(request,env.NOTES_LIVE);
  case 'bookmarks-worker': return callOwner(request,env.BOOKMARKS_LIVE);
  case 'rss-math-worker': return publicFetch(request,env.RSS_MATH_LIVE);
  case 'existing-origin': return publicFetch(request,env.LEGACY_ASSETS??{fetch:r=>fetch(r)});
  case 'astro': return null;
  default: return requestError(503);
 }
}

function callOwner(request,service){
 // These callers authenticate on the original production URL, and must pass
 // existing request tokens (including Tampermonkey's ingest token) unchanged.
 return service?.fetch?service.fetch(request):requestError(503);
}
function publicFetch(request,service){
 if(!safeMethod(request))return requestError(405);
 if(!service?.fetch)return requestError(503);
 const headers=new Headers();
 for(const key of ['accept','range','if-none-match','if-modified-since']) {
   const v=request.headers.get(key);
   if(v)headers.set(key,v);
 }
 return service.fetch(new Request(request.url,{method:request.method,headers,redirect:'manual'}));
}

const allowedTypes={
 notes:/^\/notes\/(?:api(?:\/|\/categories)|feed\.xml)$/,
 bookmarks:/^\/bookmarks\/(?:api(?:\/|\/tags)|(?:recommended\/)?feed\.xml)$/,
};
const allowedQuery=new Set(['tag','page','q','sort','from','to','recommended']);

// For Astro SSR only: select a narrowly scoped anonymous production endpoint.
// Does not accept user headers, credentials, arbitrary URLs, or private routes.
export async function publishedUpstream(env,section,path,params={}){
 if(!Object.hasOwn(allowedTypes,section)||!allowedTypes[section].test(path))throw Error('Unsupported public upstream route');
 const service=section==='notes'?env.NOTES_LIVE:env.BOOKMARKS_LIVE;
 if(!service?.fetch)throw Error('Production public upstream not configured');
 const url=new URL(path,origin);
 for(const [key,value] of Object.entries(params)){
  if(!allowedQuery.has(key)||typeof value!=='string'||value.length>100)throw Error('Unsupported public query');
  if(key==='recommended'&&(section!=='bookmarks'||value!=='1'))throw Error('Unsupported recommendation filter');
  if(key==='page'&&(!/^[1-9][0-9]{0,3}$/.test(value)||Number(value)>200))throw Error('Page outside upstream budget');
  url.searchParams.append(key,value);
 }
 const r=await service.fetch(new Request(url,{headers:{accept:path.endsWith('.xml')?'application/rss+xml':'application/json'},redirect:'manual'}));
 if(!r.ok||r.redirected)throw Error('Production public upstream unavailable');
 const type=(r.headers.get('content-type')||'').toLowerCase();
 if(path.endsWith('.xml')?!type.startsWith('application/rss+xml'):!type.startsWith('application/json'))
   throw Error('Unexpected production public response');
 return r;
}
