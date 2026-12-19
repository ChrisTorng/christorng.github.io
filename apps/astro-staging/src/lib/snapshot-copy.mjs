const slugRule=/^[a-z0-9-]{1,150}$/;
export function snapshotSelection(params){
  const kind=params.get('kind'), slug=params.get('slug');
  return ['notes','bookmarks'].includes(kind) && slug && slugRule.test(slug) ? {kind,slug}:null;
}
function plainMarkdown(text){
  return String(text||'').replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/g,'\\$&');
}
function safeUrl(value){
  if(typeof value!=='string' || value.length>4096 || /[\s\\]/.test(value))return '';
  try {
    const u=new URL(value);
    return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password ? u.href:'';
  }catch{return ''}
}
export function snapshotPayload(source,selection){
  if(source?.kind!==selection.kind||source.slug!==selection.slug||!source.title||source.edited)return null;
  const sourcePath='/'+selection.kind+'/'+selection.slug+'/';
  const original=String(source.title).trim();
  const tags=(Array.isArray(source.tags)?source.tags:[]).filter(t=>typeof t==='string'&&/^[a-z0-9-]{1,80}$/.test(t));
  if(selection.kind==='notes'){
    if(typeof source.copyText!=='string'||!source.copyText.trim())return null;
    const text=plainMarkdown(source.copyText.slice(0,27000)).slice(0,28000).replace(/\\$/,'');
    return {title:('【測試副本】'+original).slice(0,160),status:'draft',
      markdown:'測試副本（由公開頁轉成純文字，非原稿）。[測試站原頁]('+sourcePath+')\n\n'+text,
      tags:tags.slice(0,10)};
  }
  const x=source.copyBookmark, url=safeUrl(x?.url);
  if(!url)return null;
  const redirect=safeUrl(x.redirect_url);
  return {title:('【測試副本】'+original).slice(0,490),url,redirect_url:redirect&&redirect!==url?redirect:null,
    title_original:String(x.title_original||'').slice(0,500),summary:String(x.summary||'').slice(0,5000),
    tags:tags.slice(0,30),source:'staging-snapshot',status:0};
}
