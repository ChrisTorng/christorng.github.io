import './date-controls.mjs';

const root=document.documentElement;
const media=matchMedia('(prefers-color-scheme: dark)');
const kit=document.querySelector('.original-kit-frame');
const giscus=document.querySelector('#comments-container');
function stored(key) { try{return localStorage.getItem(key);}catch{return null;} }
function save(key,value) { try{value===null?localStorage.removeItem(key):localStorage.setItem(key,value);}catch{} }
const preference=()=>['light','dark'].includes(stored('theme'))?stored('theme'):'system';
function theme(){
  const opt=preference();
  if(opt==='system')delete root.dataset.theme;else root.dataset.theme=opt;
  for(const x of document.querySelectorAll('[name="site-theme"]'))x.checked=x.value===opt;
  const resolved=opt==='system'?(media.matches?'dark':'light'):opt;
  kit?.contentWindow?.postMessage({stageKitTheme:resolved},'*'); // sandboxed frame has an opaque origin; no sensitive data
  giscus?.contentWindow?.postMessage({giscus:{setConfig:{theme:resolved==='dark'?'transparent_dark':'light'}}},'https://giscus.app');
}
function setFrameSession(){
  if(!giscus)return;
  const page=new URL(location.href);
  const incoming=page.searchParams.get('giscus');
  if(incoming&&incoming.length<4096){
    save('giscus-session',JSON.stringify(incoming));
    page.searchParams.delete('giscus');history.replaceState(null,'',page);
  }
  let session='';
  try{const storedSession=JSON.parse(stored('giscus-session')||'null');if(typeof storedSession==='string'&&storedSession.length<4096)session=storedSession;}catch{}
  const url=new URL(giscus.src);
  if(session)url.searchParams.set('session',session);else url.searchParams.delete('session');
  if(url.href!==giscus.src)giscus.src=url.href;
}
setFrameSession();
window.addEventListener('message',event=>{
  if(event.source===kit?.contentWindow&&event.origin==='null'){
    const h=event.data?.stageKitHeight;
    if(Number.isInteger(h)&&h>0&&h<=1200)kit.style.height=Math.max(58,h)+'px';
  }
  if(event.source===giscus?.contentWindow&&event.origin==='https://giscus.app'){
    const p=event.data?.giscus;
    const h=Number(p?.resizeHeight);
    if(Number.isFinite(h)&&h>=80&&h<=6000)giscus.style.height=h+'px';
    if(p?.signOut){save('giscus-session',null);setFrameSession();}
  }
});
kit?.addEventListener('load',theme);giscus?.addEventListener('load',theme);
media.addEventListener('change',theme);
for(const option of document.querySelectorAll('[name="site-theme"]'))option.addEventListener('change',()=>{
  if(!['light','dark','system'].includes(option.value))return;
  save('theme',option.value);
  theme();
  setTimeout(()=>document.querySelector('[data-theme-menu]')?.removeAttribute('open'),0);
});
theme();

document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('[data-theme-menu]')?.removeAttribute('open');});

const scrollTools=document.querySelector('.original-scroll-tools');
if(scrollTools){
  const refresh=()=>{scrollTools.hidden=scrollY<=50;};
  window.addEventListener('scroll',refresh,{passive:true});refresh();
}
