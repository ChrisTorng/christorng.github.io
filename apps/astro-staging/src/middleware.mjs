import {defineMiddleware} from 'astro:middleware';
import { mightCache, stageCached } from './lib/stage-cache.mjs';
export const onRequest=defineMiddleware(async (context,next)=>{
  const p=context.url.pathname;
  if(import.meta.env.BLOG_RELEASE_TARGET==='production'){
    if(context.isPrerendered)return next();
    const {env}=await import('cloudflare:workers');
    const {productionDispatch}=await import('./lib/production-dispatch.mjs');
    return productionDispatch(context.request,env,async()=>import('./lib/catalog.mjs'),next,{
      setData:data=>{context.locals.productionData=data;},cache:globalThis.caches?.default,
    });
  }
  // Prerendered articles do not load D1 or authenticated editor code.
  if(/^\/(?:notes\/(?:api\/admin|editor)|bookmarks\/admin|bookmarks\/api\/admin|shared\/math-v1|_staging-admin)/.test(p)){
    const {adminResponse}=await import('./lib/admin.mjs');
    const r=await adminResponse(context.request);
    if(r)return r;
  }
  if(/^\/(notes|bookmarks)\/api(?:\/|$)/.test(p)){
    const {publicApiResponse}=await import('./lib/public-api.mjs');
    const r=await publicApiResponse(context.request);
    if(r)return r;
  }
  if(!mightCache(context.request))return next();
  const {env}=await import('cloudflare:workers');
  return stageCached(context.request,next,env,globalThis.caches?.default);
});
