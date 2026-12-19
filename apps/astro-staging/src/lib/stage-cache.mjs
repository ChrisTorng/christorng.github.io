// Worker-internal cache only. Requests must still pass the site's owner-only
// Access gate. Browser/intermediary responses remain no-store.
const host='blog-staging.christorng.idv.tw';
const privateNamespace='/_astro-stage-cache';
const tagPath='tags/[a-z0-9-]{1,50}';
const pager='page/[1-9][0-9]{0,4}';
const listing=new RegExp('^/(?:'+pager+'/|'+tagPath+'/(?:'+pager+'/)?|(?:notes|bookmarks)/(?:'+pager+'/|'+tagPath+'/(?:'+pager+'/)?|[a-z0-9-]{1,150}/)?)?$');
const feed=new RegExp('^/(?:'+tagPath+'/|(?:notes|bookmarks)/(?:'+tagPath+'/)?)?feed\\.xml$');
const reserved=/^\/(?:notes|bookmarks)\/(?:api|admin|editor|view|preview|drafts?|tags)(?:\/|$)/;
const skipHeaders=['range','if-none-match','if-modified-since','if-match','if-unmodified-since','if-range'];
const noStore='private, no-store';
const response=(orig,cacheState)=>{
  const headers=new Headers(orig.headers);
  headers.set('Cache-Control',noStore);
  headers.set('X-Stage-Cache',cacheState);
  return new Response(orig.body,{status:orig.status,statusText:orig.statusText,headers});
};
function safeRequest(req,u){
  if(req.method!=='GET'||u.search||skipHeaders.some(h=>req.headers.has(h)))return false;
  if(![host,'127.0.0.1','localhost'].includes(u.hostname))return false;
  if(reserved.test(u.pathname)&&!/^\/(?:notes|bookmarks)\/tags\/[a-z0-9-]+\//.test(u.pathname))return false;
  return listing.test(u.pathname)||feed.test(u.pathname);
}
export function mightCache(request){
  const u=new URL(request.url);
  return u.pathname===privateNamespace||u.pathname.startsWith(privateNamespace+'/')||safeRequest(request,u);
}
const typeMatches=(res,path)=>res.headers.get('content-type')?.toLowerCase()
  .startsWith(path.endsWith('feed.xml')?'application/rss+xml':'text/html');
async function epoch(db){
  // first-primary avoids reading a stale epoch if D1 replication is enabled.
  const session=typeof db.withSession==='function'?db.withSession('first-primary'):db;
  const row=await session.prepare('SELECT revision FROM astro_cache_epoch WHERE singleton=1').first();
  if(!Number.isSafeInteger(row?.revision)||row.revision<0)throw Error('Missing staging cache epoch');
  return row.revision;
}
export async function stageCached(req,next,env,edgeCache){
  const u=new URL(req.url);
  if(u.pathname===privateNamespace||u.pathname.startsWith(privateNamespace+'/'))
    return new Response(null,{status:404,headers:{'cache-control':noStore,'x-robots-tag':'noindex, nofollow, noarchive'}});
  if(!safeRequest(req,u)||!edgeCache||!env.NOTES_STAGE||!env.BOOKMARKS_STAGE||!(/^[0-9a-f]{40}$/).test(env.STAGE_CACHE_VERSION||''))return next();
  let key;
  try{
    const versions=await Promise.all([epoch(env.NOTES_STAGE),epoch(env.BOOKMARKS_STAGE)]);
    key=new Request(u.origin+privateNamespace+'/'+env.STAGE_CACHE_VERSION+'/'+versions.join('-')+u.pathname);
    const hit=await edgeCache.match(key);
    if(hit)return response(hit,'HIT');
  } catch {
    // Deployed before the additive migration, or a transient cache/DB error.
    const fresh=await next();
    return fresh.status===200?response(fresh,'BYPASS'):fresh;
  }
  const fresh=await next();
  if(fresh.status!==200||!typeMatches(fresh,u.pathname)||fresh.headers.has('set-cookie')||fresh.headers.get('vary')&&fresh.headers.get('vary')!=='Accept-Encoding')return fresh;
  try {
    const body=fresh.clone();
    const headers=new Headers(body.headers);
    headers.delete('vary');
    headers.set('Cache-Control','public, max-age=120');
    await edgeCache.put(key,new Response(body.body,{status:200,headers}));
    return response(fresh,'MISS');
  } catch {
    return response(fresh,'BYPASS');
  }
}
