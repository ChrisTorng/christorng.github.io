import { productionOwnedRoute, publishedUpstream } from './production-upstream.mjs';
import { productionRss } from './production-rss.mjs';
import { productionList, productionLegacyPage } from './production-public.mjs';
import { route } from './routes.mjs';
import { liveDetail } from './production-detail.mjs';

const error=(code)=>new Response(null,{status:code,headers:{'Cache-Control':'private, no-store',...(code===503?{'Retry-After':'60'}:{})}});
const scopeNames={'':'文章與隨筆',blogs:'文章',notes:'隨筆',bookmarks:'書籤'};

export async function productionDispatch(request,env,catalog,next,{setData=()=>{},cache=undefined}={}){
 const owned=await productionOwnedRoute(request,env);
 if(owned)return owned;
 if(request.method!=='HEAD'&&request.method!=='GET')return error(405);
 const url=new URL(request.url);
 if(/^\/projects\/?$/.test(url.pathname)||url.pathname==='/bookmarks/bookmark-preview-shell-v1/')return next();
 if(url.pathname==='/sitemap.xml'){
  const names=['articles','notes','bookmarks'];
  const xml='<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+names
    .map(name=>'<sitemap><loc>'+url.origin+(name==='articles'?'/articles-sitemap.xml':'/'+name+'/sitemap.xml')+'</loc></sitemap>').join('')+'</sitemapindex>';
  return new Response(request.method==='HEAD'?null:xml,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
 }
 if(url.pathname==='/articles-sitemap.xml'){
  setData({articleSitemap:true});
  return next();
 }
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
   const xml=await productionRss(env,{kind,topic,label,articles,recommended:state.recommended});
   return new Response(request.method==='HEAD'?null:xml,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-cache'}});
  }catch{return error(503);}
 }
 if(state.info||state.oldArticle||state.index||state.kind==='blogs')return next();
 if((state.kind==='notes'||state.kind==='bookmarks')&&(state.slug||state.oldId!==undefined||state.sitemap)){
  if(!state.slug||state.oldId!==undefined||state.sitemap)return productionLegacyPage(env,request,state.kind,{idAlias:state.oldId!==undefined});
  const upstream=await productionLegacyPage(env,new Request(request.url,{method:'GET'}),state.kind);
  if(upstream.status!==200)return upstream;
  try{
   const item=await liveDetail(upstream,state.kind);
   setData({liveDetail:item});
   return next();
  }catch{return error(503);}
 }
 try{
  const data=await productionList(env,request,state,await catalog(),cache);
  if(data.status)return error(data.status);
  setData(data);
  return next();
 }catch{return error(503);}
}
