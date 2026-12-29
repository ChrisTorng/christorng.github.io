// Use already published first-party responsive assets without changing article source/data.
export const ASSET_ORIGIN='https://assets.christorng.idv.tw';
const SITE_ORIGIN='https://christorng.idv.tw';
const READING_SIZES='(max-width: 53rem) calc(100vw - 2rem), 49rem';
const TYPES={avif:'image/avif',jpeg:'image/jpeg'};
const extensions={avif:'avif',jpeg:'jpg'};
const own=(o,k)=>Object.hasOwn(o??{},k);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const html=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const entities=s=>String(s).replace(/&(?:amp|quot|apos|#39|lt|gt);/g,x=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>'}[x]));

function encodePath(pathname){
  try {
    return pathname.split('/').map(p=>{
      const decoded=decodeURIComponent(p);
      if (/[/\\\u0000-\u001f\u007f]/.test(decoded)||decoded==='.'||decoded==='..') throw Error('path');
      return encodeURIComponent(decoded);
    }).join('/');
  }catch{return null;}
}
function original(src){
  if(typeof src!=='string'||src.length>4096||/[\\\u0000-\u001f\u007f]/.test(src))return null;
  let u;try{u=new URL(src,SITE_ORIGIN);}catch{return null;}
  if(u.search||u.hash||u.username||u.password)return null;
  let p;
  if(u.origin===ASSET_ORIGIN&&u.pathname.startsWith('/images/'))p='/blog-assets'+u.pathname;
  if(u.origin===SITE_ORIGIN&&u.pathname.startsWith('/blog-assets/images/'))p=u.pathname;
  if(!p||!/\.(?:png|jpe?g|webp)$/i.test(p))return null;
  const key=encodePath(p);
  return key?{key,url:ASSET_ORIGIN+key.slice('/blog-assets'.length)}:null;
}
function measuredVariants(format,info,entry){
  const path=info.key.slice(('/blog-assets/images/').length).replace(/\.[^./]+$/,'');
  const suffix=info.key.split('.').at(-1).toLowerCase();
  const allowed=(src,width)=>[path,path+'-'+suffix].some(stem=>src==='/blog-assets/responsive/'+stem+'-'+width+'w.'+extensions[format]);
  const values=entry.formats?.[format];
  if(!Array.isArray(values))return [];
  const items=new Map();
  for(const v of values){
    if(!v||!positive(v.width)||!positive(v.height)||!positive(v.bytes)||v.width>entry.width||
       v.width>2400||Math.abs(v.height-(entry.height*v.width/entry.width))>1.1||
       v.bytes > Math.min(entry.bytes-4096,0.75*entry.bytes)||
       !allowed(encodePath(v.src??''),v.width))continue;
    items.set(v.width,{width:v.width,height:v.height,bytes:v.bytes,src:ASSET_ORIGIN+encodePath(v.src).slice('/blog-assets'.length)});
  }
  return [...items.values()].sort((a,b)=>a.width-b.width);
}
function variants(src,manifest){
  const info=original(src);
  if(!info||!own(manifest,info.key))return null;
  const entry=manifest[info.key];
  if(!entry||!positive(entry.width)||!positive(entry.height)||!positive(entry.bytes)||
     entry.animated!==false||typeof entry.hasAlpha!=='boolean')return null;
  return {info,entry,avif:measuredVariants('avif',info,entry),jpeg:entry.hasAlpha?[]:measuredVariants('jpeg',info,entry)};
}
export function compatibilityImageUrl(src,manifest,displayWidth){
  const found=variants(src,manifest);
  if(!found)return null;
  const {entry,jpeg}=found;
  if(Number.isSafeInteger(displayWidth)&&displayWidth>0){
    const target=Math.min(entry.width,displayWidth*2);
    const smaller=jpeg.find(v=>v.width>=target&&v.width<=Math.max(320,displayWidth*3));
    if(smaller)return smaller.src;
  }
  const floor=Math.min(768,entry.width*.7);
  return jpeg.filter(v=>v.width>=floor&&v.width<=1024).at(-1)?.src??null;
}
function srcset(items){return items.map(v=>v.src+' '+v.width+'w').join(', ');}
function attrs(raw){
  const a=new Map();
  for(const m of raw.matchAll(/\s([a-z_:][\w.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/gi)){
    const key=m[1].toLowerCase();
    if(!a.has(key))a.set(key,m[2]??m[3]??m[4]??'');
  }
  return a;
}
function addDimensions(raw,a,entry){
  // Both dimensions or neither: respect an author's own size.
  if(a.has('width')||a.has('height'))return raw;
  return raw.replace(/\s*\/?>$/,end=>' width="'+entry.width+'" height="'+entry.height+'"'+end);
}
export function responsiveArticleHtml(body,manifest){
  if(typeof body!=='string'||!body.includes('<img')&&!/<IMG\b/i.test(body))return body;
  const containers=new Map();
  const depth=name=>containers.get(name)??0;
  const skip=['picture','script','style','template','textarea','noscript','code','pre','svg'];
  return body.replace(/<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^'"<>])*>/g,raw=>{
    const tag=raw.match(/^<(\/?)([a-z][a-z0-9:-]*)\b/i);
    if(!tag)return raw;
    const close=tag[1],name=tag[2].toLowerCase();
    if(name==='a'||skip.includes(name)){
      containers.set(name,close?Math.max(0,depth(name)-1):depth(name)+1);
      return raw;
    }
    if(name!=='img'||close||skip.some(x=>depth(x)>0))return raw;
    const a=attrs(raw);
    if(a.has('srcset')||a.has('sizes')||a.has('ismap')||a.has('usemap'))return raw;
    const found=variants(entities(a.get('src')??''),manifest);
    if(!found)return raw;
    const {entry,info}=found;
    // Avoid an undersized "largest" candidate on a screenshot: the original remains
    // the fallback for anything without a useful-width responsive option.
    const usable=items=>items.at(-1)?.width>=Math.min(entry.width*.7,768)?items:[];
    const sources=[['avif',usable(found.avif)],['jpeg',usable(found.jpeg)]]
      .filter(([,items])=>items.length)
      .map(([format,items])=>'<source type="'+TYPES[format]+'" srcset="'+html(srcset(items))+'" sizes="'+READING_SIZES+'">').join('');
    if(!sources)return raw;
    // Prefer an efficient JPEG fallback as well; the original remains the click target.
    const fallback=compatibilityImageUrl(entities(a.get('src')??''),manifest);
    const img=fallback?raw.replace(/\s([a-z_:][\w.:-]*)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>]+))?/gi,
      (part,key)=>key.toLowerCase()==='src'?' src="'+html(fallback)+'"':part):raw;
    const picture='<picture class="article-responsive-picture">'+sources+addDimensions(img,a,entry)+'</picture>';
    const alt=entities(a.get('alt')??'').trim();
    // Keep authored links untouched; no nested links. Bare illustrations link to the exact asset.
    return depth('a')?picture:'<a class="article-original-image" href="'+html(info.url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+html(alt?'開啟原圖：'+alt:'開啟原圖')+'">'+picture+'</a>';
  });
}

// A newly uploaded image can appear in a live note without an article release.
// Fetch the published index only if an owned image is absent from the built index;
// share requests within the Worker isolate and leave the original on any failure.
let recentRegistry=null, registryUntil=0, registryRequest=null;
export async function responsiveManifestForHtml(registry, fragments, fetcher=globalThis.fetch) {
  const missing=fragments.some(body=>typeof body==='string'&&[...body.matchAll(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].some(m=>{
    const info=original(entities(attrs(m[0]).get('src')??''));
    return info&&!own(registry,info.key);
  }));
  if(!missing)return registry;
  if(Date.now()<registryUntil)return {...registry,...recentRegistry};
  if(!registryRequest)registryRequest=(async()=>{
    try{
      const response=await fetcher(ASSET_ORIGIN+'/responsive-images.json',{redirect:'error',signal:AbortSignal.timeout(2500)});
      if(!response.ok)throw Error('image index unavailable');
      const body=await response.text();
      if(body.length>2_000_000)throw Error('image index too large');
      const data=JSON.parse(body);
      if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid image index');
      recentRegistry=data;
      registryUntil=Date.now()+5*60_000;
    }catch{recentRegistry={};registryUntil=Date.now()+30_000;}
    finally{registryRequest=null;}
  })();
  await registryRequest;
  return {...registry,...recentRegistry};
}
