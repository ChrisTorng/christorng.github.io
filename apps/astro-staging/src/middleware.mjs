import {defineMiddleware} from 'astro:middleware';
export const onRequest=defineMiddleware(async (context,next)=>{
  const p=context.url.pathname;
  // Prerendered articles do not load D1 or authenticated editor code.
  if(/^\/(?:notes\/(?:api\/admin|editor)|bookmarks\/admin|bookmarks\/api\/admin|shared\/math-v1|_staging-admin)/.test(p)){
    const {adminResponse}=await import('./lib/admin.mjs');
    const r=await adminResponse(context.request);
    if(r)return r;
  }
  return next();
});
