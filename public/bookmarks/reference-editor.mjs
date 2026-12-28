export const redirectTitleMarkup='<div class="redirect-title-row"><input id="editRedirectTitle" type="text" maxlength="500" placeholder="替代網址標題（自動取得，可修改）" aria-label="替代網址標題"><button type="button" id="lookupRedirectTitle">抓標題</button><span id="redirectTitleStatus" role="status"></span></div>';
export function createRedirectTitleEditor(request,getUrl) {
 const field=document.getElementById('editRedirectTitle'),button=document.getElementById('lookupRedirectTitle'),status=document.getElementById('redirectTitleStatus');
 let url='',generation=0,manual=false,job=null,initialTitle='';
 function sync({reset=false,title=''}={}) {
  const next=getUrl().trim();
  if(reset||next!==url){generation++;url=next;field.value=title;initialTitle=title;manual=false;status.textContent='';job=null;}
  field.disabled=button.disabled=!url;
 }
 async function resolve(force=false){
  sync();if(!url)return;
  if(job&&!force)return job;
  const version=++generation,target=url;
  if(force)manual=false;
  button.disabled=true;status.textContent='讀取標題…';
  const task=(async()=>{
   try{
    const result=await request('/reference/lookup','POST',{type:'title',url:target});
    if(version!==generation||target!==getUrl().trim())return;
    if(result.found&&!manual)field.value=result.reference.title;
    status.textContent=result.found?'':'無法取得，可自行填寫';
   }catch(error){if(version===generation)status.textContent='無法取得，可自行填寫';}
   finally{if(version===generation){button.disabled=!getUrl().trim();job=null;}}
  })();
  job=task;return task;
 }
 field.addEventListener('input',()=>{manual=true;});
 button.addEventListener('click',()=>void resolve(true));
 return {reset:title=>sync({reset:true,title:title||''}),changed:()=>sync(),lookup:()=>void resolve(),async collect(){
  sync();if(job)await job;
  return url&&url===getUrl().trim()&&field.value.trim()&&field.value.trim()!==initialTitle?field.value.trim():undefined;
 }};
}
// Shared by full and quick bookmark editors. No reference is created until Save.
export const referenceEditorMarkup =
 '<section class="reference-editor" aria-label="額外參考網址">'+
 '<div class="reference-header"><strong>額外參考網址（選填）</strong><button type="button" id="addReference">＋ 新增網址</button></div>'+
 '<label class="reference-hn-choice"><input id="editHnReference" type="checkbox">自動附上 Hacker News 留言</label>'+
 '<div id="editReferences" class="reference-rows"></div>'+
 '<p id="editReferenceStatus" class="reference-status" role="status" aria-live="polite"></p>'+
 '<p id="referenceSummaryStatus" class="reference-status" role="status" aria-live="polite"></p></section>';

export function createReferenceEditor(request,getSource,previewSummary) {
  const list=document.getElementById('editReferences');
  const checkbox=document.getElementById('editHnReference');
  const status=document.getElementById('editReferenceStatus');
  const summaryStatus=document.getElementById('referenceSummaryStatus');
  const pending=new Set();
  let generation=0;
  function notify(value,error=false){
    status.textContent=value;
    status.classList.toggle('error',error);
  }
  function addRow(ref={}) {
    const row=document.createElement('div');
    row.className='reference-row';
    row.dataset.kind=ref.kind==='hacker-news'?'hacker-news':'link';
    row.innerHTML='<input class="reference-url" type="url" placeholder="https://…" aria-label="參考網址">'+
      '<input class="reference-title" type="text" maxlength="500" placeholder="自動取得標題（可修改）" aria-label="參考標題">'+
      '<button type="button" class="reference-lookup" title="重新取得網頁標題">抓標題</button>'+
      '<button type="button" class="reference-summary" title="從此網址產生摘要並填入上方摘要欄">抓摘要</button>'+
      '<button type="button" class="reference-remove" title="移除參考網址" aria-label="移除參考網址">×</button>';
    const urlField=row.querySelector('.reference-url');
    const titleField=row.querySelector('.reference-title');
    const summaryButton=row.querySelector('.reference-summary');
    urlField.value=ref.url||'';
    summaryButton.disabled=!urlField.value;
    titleField.value=ref.title||'';
    let changedTitle=false;
    let associatedUrl=urlField.value.trim(),lookupSerial=0;
    let summarizing=false;
    titleField.addEventListener('input',()=>{changedTitle=true;});
    async function resolve(force=false) {
      const url=urlField.value.trim();
      if(!url)return;
      const serial=++lookupSerial;
      if(url!==associatedUrl){titleField.value='';changedTitle=false;associatedUrl=url;}
      if(force)changedTitle=false;
      const version=generation;
      const btn=row.querySelector('.reference-lookup');
      btn.disabled=true;
      const task=request('/reference/lookup','POST',{type:'title',url});
      pending.add(task);
      try{
        const data=await task;
        if(version!==generation||serial!==lookupSerial||!row.isConnected||urlField.value.trim()!==url)return;
        if(data.found&&!changedTitle)titleField.value=data.reference.title;
        row.dataset.kind=data.reference.kind||'link';
        if(row.dataset.kind==='hacker-news')checkbox.checked=true;
        notify(data.found?'已取得參考網頁標題':'無法取得標題，請自行填寫；留白時顯示網域名稱');
      }catch(error){if(version===generation)notify('讀取標題失敗：'+error.message,true);}
      finally{pending.delete(task);btn.disabled=false;}
    }
    urlField.addEventListener('change',()=>void resolve());
    urlField.addEventListener('input',()=>{
      const url=urlField.value.trim();
      if(url!==associatedUrl){titleField.value='';changedTitle=false;associatedUrl=url;lookupSerial++;}
      summaryButton.disabled=summarizing||!url;
    });
    row.querySelector('.reference-lookup').addEventListener('click',()=>void resolve(true));
    summaryButton.addEventListener('click',async()=>{
      const url=urlField.value.trim();
      const version=generation;
      const stillEditing=()=>version===generation&&Boolean(row.closest('dialog[open]'));
      const sameUrl=()=>stillEditing()&&urlField.value.trim()===url;
      summarizing=true;
      summaryButton.disabled=true;
      summaryStatus.classList.remove('error');
      summaryStatus.textContent='正在從參考網址產生摘要…';
      try{
        const applied=await previewSummary(url,titleField.value.trim(),sameUrl);
        if(version===generation&&list.closest('dialog[open]'))
          summaryStatus.textContent=applied?'已填入上方摘要欄，請檢查後儲存':'參考網址已變更，請重新抓摘要';
      }catch(error){
        if(version===generation&&list.closest('dialog[open]')){
          summaryStatus.textContent='抓摘要失敗：'+error.message;
          summaryStatus.classList.add('error');
        }
      }finally{summarizing=false;summaryButton.disabled=!urlField.value.trim();}
    });
    row.querySelector('.reference-remove').addEventListener('click',()=>{
      row.remove();
      if(row.dataset.kind==='hacker-news'&&!list.querySelector('[data-kind="hacker-news"]'))checkbox.checked=false;
    });
    list.append(row);
    return row;
  }
  function reset(references=[]) {
    generation++;
    list.replaceChildren();
    notify('');
    summaryStatus.textContent='';
    summaryStatus.classList.remove('error');
    for(const ref of references||[])addRow(ref);
    checkbox.checked=Boolean((references||[]).some(ref=>ref.kind==='hacker-news'));
    checkbox.disabled=false;
  }
  checkbox.addEventListener('change',()=>{
    if(!checkbox.checked){
      list.querySelectorAll('[data-kind="hacker-news"]').forEach(row=>row.remove());
      notify('');
      return;
    }
    const {url,redirect_url}=getSource();
    if(!url.trim()){checkbox.checked=false;notify('請先填寫書籤原始網址',true);return;}
    checkbox.disabled=true;
    const version=generation;
    const task=request('/reference/lookup','POST',{type:'hn',url,redirect_url});
    pending.add(task);
    notify('正在搜尋相符的 Hacker News 留言串…');
    task.then(result=>{
      if(version!==generation)return;
      if(!result.found||!result.reference) {
        checkbox.checked=false;
        notify('找不到原文網址完全相符的 Hacker News 留言串，可手動加入網址');
        return;
      }
      list.querySelectorAll('[data-kind="hacker-news"]').forEach(row=>row.remove());
      addRow(result.reference);
      notify('已找到 Hacker News 留言串，儲存書籤後才會公開');
    }).catch(error=>{
      if(version===generation){checkbox.checked=false;notify('Hacker News 查詢失敗：'+error.message,true);}
    }).finally(()=>{pending.delete(task);if(version===generation)checkbox.disabled=false;});
  });
  document.getElementById('addReference').addEventListener('click',()=>addRow());
  return {
    reset,
    async collect() {
      await Promise.allSettled([...pending]);
      return [...list.querySelectorAll('.reference-row')].map(row=>({
        url:row.querySelector('.reference-url').value.trim(),
        title:row.querySelector('.reference-title').value.trim(),
        kind:row.dataset.kind
      })).filter(ref=>ref.url);
    }
  };
}

export function createSummaryEditor(request,refreshPreview) {
  const dialog=document.getElementById('editDialog');
  const id=document.getElementById('editId');
  const article=document.getElementById('editArticleText');
  const summary=document.getElementById('editSummary');
  const title=document.getElementById('editTitle');
  const original=document.getElementById('editOriginalTitle');
  const translate=document.getElementById('translateTitle');
  const titleProgress=document.getElementById('titleProgress');
  const progress=document.getElementById('summaryProgress');
  const regenerate=document.getElementById('regenerateSummary');
  const save=dialog.querySelector('button[type="submit"]');
  let handledArticle='';
  let generation=0;

  function setBusy(busy) {
    regenerate.disabled=busy;
    if(translate)translate.disabled=busy;
    save.disabled=busy;
  }

  async function preview(path,body,isCurrent,articleVersion) {
    if(save.disabled)throw Error('正在處理書籤，請稍候');
    const version=generation;
    const previous=summary.value;
    const previousTitle=title?.value;
    const previousOriginal=original?.value;
    setBusy(true);
    try{
      const result=await request(path,'POST',body);
      if(version!==generation||!dialog.open||!isCurrent())return false;
      if(summary.value!==previous)throw Error('摘要已手動修改，請重新擷取以覆蓋目前內容');
      if(typeof result?.summary!=='string'||!result.summary.trim())throw Error('沒有收到可用的摘要');
      summary.value=result.summary;
      if(result.title_zh&&title&&title.value===previousTitle&&original?.value===previousOriginal&&!/\p{Script=Han}/u.test(previousTitle||'')&&(!previousOriginal||previousTitle===previousOriginal))title.value=result.title_zh;
      if(titleProgress)titleProgress.textContent=result.title_error?'標題翻譯失敗，可單獨重試：'+result.title_error:'';
      handledArticle=articleVersion;
      refreshPreview();
      return true;
    }finally{if(version===generation)setBusy(false);}
  }

  async function fromArticle() {
    const version=generation;
    const content=article.value.trim();
    try{
      if(!id.value)throw Error('請先儲存新增書籤，再貼全文重新摘要');
      if(content.length<60||content.length>150000)throw Error('請貼入 60～150000 字元的原文');
      progress.textContent='正在根據全文重新摘要…';
      const applied=await preview('/summary-repair/preview',{id:id.value,content},()=>true,content);
      if(applied)progress.textContent='摘要已填入，請檢查後儲存';
      return applied;
    }catch(error){
      if(version===generation&&dialog.open){
        document.getElementById('editFullTextPanel').open=true;
        progress.textContent='摘要失敗：'+error.message;
      }
      return false;
    }
  }

  regenerate.addEventListener('click',()=>void fromArticle());
  translate?.addEventListener('click',async()=>{
    if(save.disabled)return;
    const version=generation,previous=title.value,source=original.value||previous;
    setBusy(true);titleProgress.textContent='翻譯中…';
    try{
      const result=await request('/title-translation/preview','POST',{id:id.value||undefined,title_original:source,summary:summary.value});
      if(version!==generation||!dialog.open)return;
      if(title.value!==previous||(original.value||previous)!==source)throw Error('標題已改動，請重新翻譯');
      if(!result.title_zh)throw Error('未取得譯文');
      if(!original.value)original.value=source;
      title.value=result.title_zh;titleProgress.textContent='已填入，儲存後生效';refreshPreview();
    }catch(e){if(version===generation&&dialog.open)titleProgress.textContent=e.message;}
    finally{if(version===generation)setBusy(false);}
  });
  return {
    reset() {
      generation++;
      handledArticle='';
      if(titleProgress)titleProgress.textContent='';
      setBusy(false);
      progress.textContent=id.value?'':'新增書籤請先儲存，才能利用全文重新摘要';
    },
    fromReference(url,title,isCurrent) {
      return preview('/reference/summary',{url,title},isCurrent,article.value.trim());
    },
    prepareSave() {
      if(save.disabled)return false;
      const content=article.value.trim();
      return !content||content===handledArticle||fromArticle();
    }
  };
}
