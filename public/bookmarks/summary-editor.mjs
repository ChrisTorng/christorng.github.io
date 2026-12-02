export function createSummaryEditor(request,refreshPreview) {
  const dialog=document.getElementById('editDialog');
  const id=document.getElementById('editId');
  const article=document.getElementById('editArticleText');
  const summary=document.getElementById('editSummary');
  const progress=document.getElementById('summaryProgress');
  const regenerate=document.getElementById('regenerateSummary');
  const save=dialog.querySelector('button[type="submit"]');
  let handledArticle='';
  let generation=0;

  function setBusy(busy) {
    regenerate.disabled=busy;
    save.disabled=busy;
  }

  async function preview(path,body,isCurrent,articleVersion) {
    if(save.disabled)throw Error('正在處理書籤，請稍候');
    const version=generation;
    const previous=summary.value;
    setBusy(true);
    try{
      const result=await request(path,'POST',body);
      if(version!==generation||!dialog.open||!isCurrent())return false;
      if(summary.value!==previous)throw Error('摘要已手動修改，請重新擷取以覆蓋目前內容');
      if(typeof result?.summary!=='string'||!result.summary.trim())throw Error('沒有收到可用的摘要');
      summary.value=result.summary;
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
  return {
    reset() {
      generation++;
      handledArticle='';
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
