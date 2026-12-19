export const subscribeEndpoint='/api/newsletter/subscribe';
export const messages=Object.freeze({
  sending:'正在送出訂閱…',
  success:'若是首次訂閱，請前往信箱確認。若已訂閱，請用電子報底部的管理連結變更分類。',
  email:'請輸入有效的電子郵件地址。',
  choices:'請至少選擇一種訂閱項目。',
  retry:'訂閱時發生錯誤，請稍後再按「訂閱」重試。',
  limited:'訂閱請求太頻繁，請稍候再試。',
});

export function applyArticleChoice(inputs,changed){
  if(!inputs.includes(changed)||!changed.checked)return;
  for(const input of inputs){
    if(input!==changed&&(changed.value==='all'||input.value==='all'))input.checked=false;
  }
}

export function readPreferences(form){
  const data=new FormData(form);
  return {
    email:String(data.get('email')??'').trim(),
    articleTopics:data.getAll('articleTopics'),
    bookmarks:data.get('bookmarks')??'none',
  };
}

export function mountNewsletterSignup(form,{fetcher=globalThis.fetch}={}){
  if(!form||form.dataset.newsletterReady)return;
  form.dataset.newsletterReady='true';
  const email=form.querySelector('[name=email]');
  const options=form.querySelector('.newsletter-options');
  const submit=form.querySelector('[type=submit]');
  const result=form.querySelector('.newsletter-result');
  const choices=Array.from(form.querySelectorAll('[name=articleTopics]'));
  let pending=false,retry=null,revision=0;
  const clearRetry=()=>{retry=null;revision++;};
  const reveal=()=>{options.hidden=false;};
  const show=(state,message)=>{result.dataset.state=state;result.textContent=message;};
  email.addEventListener('focus',reveal);
  if(email.ownerDocument?.activeElement===email)reveal();
  email.addEventListener('input',()=>{email.removeAttribute('aria-invalid');clearRetry();});
  options.addEventListener('change',e=>{applyArticleChoice(choices,e.target);clearRetry();});

  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(pending)return;
    reveal();
    const data=readPreferences(form);
    if(!data.email||!email.validity.valid){
      email.setAttribute('aria-invalid','true');
      show('error',messages.email);
      email.focus();
      return;
    }
    if(!data.articleTopics.length&&data.bookmarks==='none'){
      show('error',messages.choices);
      choices[0]?.focus();
      return;
    }
    const key=JSON.stringify(data), submittedRevision=revision;
    const payload=retry?.key===key?{...data,retry:retry.token}:data;
    pending=true;
    submit.disabled=true;
    form.setAttribute('aria-busy','true');
    show('pending',messages.sending);
    let state='error', message=messages.retry;
    try{
      const response=await fetcher(subscribeEndpoint,{
        method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(15000),
      });
      const body=await response.json().catch(()=>null);
      if(revision===submittedRevision){
        if(body?.code==='retry_expired'||(response.ok&&body?.ok===true))retry=null;
        else if(typeof body?.retry==='string'&&body.retry.length>0&&body.retry.length<=4096)retry={key,token:body.retry};
      }
      if(response.ok&&body?.ok===true){
        state='success';message=messages.success;
      }else if(response.status===429){
        message=messages.limited;
      }
    }catch{
      // Keep the address and options for an intentional retry.
    }finally{
      pending=false;
      submit.disabled=false;
      form.removeAttribute('aria-busy');
      show(state,message);
    }
  });
  submit.disabled=false;
}

if(typeof document!=='undefined'){
  for(const form of document.querySelectorAll('[data-newsletter-signup]'))mountNewsletterSignup(form);
}
