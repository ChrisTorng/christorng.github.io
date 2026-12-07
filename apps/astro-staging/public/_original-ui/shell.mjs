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

const dialog=document.querySelector('#site-search');
const input=document.querySelector('#global-query');
const status=document.querySelector('#global-results-status');
const results=document.querySelector('#global-results');
let items, pending, generation=0;
async function readIndex(){
  if(items)return items;
  if(!pending)pending=fetch('/search.json',{credentials:'same-origin'}).then(r=>{
    if(!r.ok)throw Error('search unavailable');
    return r.json();
  }).then(v=>items=Array.isArray(v)?v:[]).catch(e=>{pending=null;throw e;});
  return pending;
}
async function showResults(){
  const current=++generation,q=input.value.trim().toLowerCase();
  results.replaceChildren();
  if(!q){status.textContent='請輸入關鍵字';return;}
  status.textContent='搜尋中…';
  try{
    const list=await readIndex();
    if(current!==generation)return;
    const tokens=q.split(/\s+/);
    const found=list.filter(r=>/^[a-z0-9-]{1,150}$/.test(r.slug)&&tokens.every(x=>[r.title,r.slug,r.summary,...(r.tags||[])].join(' ').toLowerCase().includes(x))).slice(0,12);
    for(const row of found){
      const li=document.createElement('li'),link=document.createElement('a');
      link.href='/blogs/'+row.slug+'/';link.textContent=row.title;li.append(link);results.append(li);
    }
    status.textContent=found.length?'找到 '+found.length+' 篇文章':'沒有符合的文章';
  }catch{
    if(current!==generation)return;
    status.textContent='搜尋暫時無法使用。可改用文章列表。';
    const li=document.createElement('li'),link=document.createElement('a');
    link.href='/blogs/?q='+encodeURIComponent(input.value);link.textContent='前往文章搜尋';li.append(link);results.append(li);
  }
}
function openSearch(event){
  if(typeof dialog?.showModal!=='function')return;
  event?.preventDefault();
  if(!dialog.open)dialog.showModal();
  input.focus();input.select();
}
document.querySelector('[data-open-search]')?.addEventListener('click',openSearch);
input?.addEventListener('input',showResults);
dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&dialog?.open){e.preventDefault();dialog.close();return;}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')openSearch(e);
  if(dialog?.open&&['ArrowDown','ArrowUp'].includes(e.key)){
    const links=[...results.querySelectorAll('a')];
    if(!links.length)return;
    e.preventDefault();
    const cur=links.indexOf(document.activeElement),step=e.key==='ArrowDown'?1:-1;
    links[(cur+step+links.length)%links.length].focus();
  }
  if(e.key==='Escape')document.querySelector('[data-theme-menu]')?.removeAttribute('open');
});

const scrollTools=document.querySelector('.original-scroll-tools');
if(scrollTools){
  const refresh=()=>{scrollTools.hidden=scrollY<=50;};
  window.addEventListener('scroll',refresh,{passive:true});refresh();
}
