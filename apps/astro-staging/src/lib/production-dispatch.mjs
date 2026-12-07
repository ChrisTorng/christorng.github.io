import { productionOwnedRoute, publishedUpstream } from './production-upstream.mjs';
import { productionRss } from './production-rss.mjs';
import { route } from './routes.mjs';

const error=(code)=>new Response(null,{status:code,headers:{'Cache-Control':'private, no-store',...(code===503?{'Retry-After':'60'}:{})}});
const scopeNames={'':'文章與隨筆',blogs:'文章',notes:'隨筆',bookmarks:'書籤'};

export async function productionDispatch(request,env,catalog,next){
 const owned=await productionOwnedRoute(request,env);
 if(owned)return owned;
 if(request.method!=='HEAD'&&request.method!=='GET')return error(405);
 const url=new URL(request.url);
 if(/^\/projects\/?$/.test(url.pathname))return next();
 const state=route(url);
 if(state.redirect)return new Response(null,{status:301,headers:{Location:state.redirect}});
 if(state.status)return error(state.status);
 if(state.feed){
  try{
   const kind=state.kind||'', topic=state.tag||'';
   const {asset,index,topicNames}=await catalog();
   let topicName=topicNames[topic];
   if(kind==='bookmarks'&&topic){
     const res=await publishedUpstream(env,'bookmarks','/bookmarks/api/tags');
     const definitions=await res.json();
     const d=definitions.find(tag=>tag.id===topic);
     if(!d)return error(404);
     topicName=d.name_zh||d.name;
   }else if(topic&&!topicName)return error(404);
   let articles=[];
   if(!kind||kind==='blogs'){
    const bodies=await asset('feed-bodies.json');
    articles=(await index()).filter(a=>a.kind==='blogs').map(a=>({...a,body:a.body||bodies?.['blogs/'+a.slug]}));
   }
   const label=topic?topicName+' · '+scopeNames[kind]:'所有'+scopeNames[kind];
   const xml=await productionRss(env,{kind,topic,label,articles});
   return new Response(request.method==='HEAD'?null:xml,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-cache'}});
  }catch{return error(503);}
 }
 // Purely authored pages can use the Astro renderer. Everything that would
 // consult a staging snapshot or revision must fail closed until separately
 // connected to the production public catalog. This candidate is not routable.
 if(state.info||state.oldArticle||state.index||state.kind==='blogs')return next();
 return error(503);
}
