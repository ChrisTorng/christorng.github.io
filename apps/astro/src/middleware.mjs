import {defineMiddleware} from 'astro:middleware';
export const onRequest=defineMiddleware(async (context,next)=>{
  if(import.meta.env.BLOG_RELEASE_TARGET!=='production'||context.isPrerendered)return next();
  const {env}=await import('cloudflare:workers');
  const {productionDispatch}=await import('./lib/production-dispatch.mjs');
  return productionDispatch(context.request,env,async()=>import('./lib/catalog.mjs'),next,{
    setData:data=>{context.locals.productionData=data;},cache:globalThis.caches?.default,
  });
});
