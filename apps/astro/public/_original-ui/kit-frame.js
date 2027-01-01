(() => {
  const host=document.querySelector('.newsletter-form');
  const allowed=['https://christorng.idv.tw','https://blog-staging.christorng.idv.tw','http://127.0.0.1:4328','http://localhost:4328'];
  let parentOrigin='';
  try {const o=new URL(document.referrer).origin;if(allowed.includes(o))parentOrigin=o;} catch {}
  const size=()=>{
    if(parentOrigin)window.parent.postMessage({stageKitHeight:Math.ceil(document.body.getBoundingClientRect().height)},parentOrigin);
  };
  let prepared=false;
  const translate=message=>/already|subscribed/i.test(message)?'此 Email 已經訂閱。':
    /required|blank|missing/i.test(message)?'請輸入電子郵件地址。':
    /invalid|valid email|email address/i.test(message)?'電子郵件地址格式不正確。':'訂閱時發生錯誤，請稍後再試。';
  function prepare(){
    const form=host.querySelector('form.formkit-form[data-uid="de7a9c6339"]');
    const fields=form?.querySelector('.formkit-fields'), email=fields?.querySelector('input[name="email_address"]');
    const submit=fields?.querySelector('.formkit-submit');
    const categories=fields?.querySelector('fieldset[data-group="checkboxes"]')?.closest('.formkit-field');
    if(!prepared&&fields&&email&&categories&&submit){
      prepared=true;
      document.getElementById('kit-fallback')?.remove();
      email.closest('.formkit-field')?.classList.add('newsletter-email');
      fields.insertBefore(submit,categories);
      categories.classList.add('newsletter-categories');
      categories.inert=true;
      categories.setAttribute('aria-hidden','true');
      const options=[...categories.querySelectorAll('input[type="checkbox"]')];
      // Use Kit's own labels, not checkbox order or opaque numeric tag IDs.
      // Keep the provider's defaults if the expected aggregate option disappears.
      const label=input=>[...(input.labels||[])].map(el=>el.textContent.trim()).join(' ')||input.closest('label')?.textContent.trim()||'';
      const normalized=value=>{const name=value.trim().toLowerCase();return name==='全部'?'全部文章':name;};
      const names=options.map(input=>normalized(label(input)));
      const expected=(window.blogNewsletterTopics||[]).map(normalized);
      const missing=expected.filter(name=>!names.includes(name));
      const unexpected=names.filter(name=>!expected.includes(name));
      const duplicate=names.filter((name,index)=>names.indexOf(name)!==index);
      if(missing.length||unexpected.length||duplicate.length)console.warn('Kit category choices differ from blog taxonomy',{missing,unexpected,duplicate});
      const allOptions=options.filter(input=>normalized(label(input))==='全部文章');
      if(allOptions.length===1){
        const all=allOptions[0];
        options.forEach(input=>input.checked=input===all);
        categories.addEventListener('change',e=>{
          if(!options.includes(e.target)||!e.target.checked)return;
          if(e.target===all)options.filter(input=>input!==all).forEach(input=>input.checked=false);
          else all.checked=false;
        });
      }else console.warn('Kit aggregate choice missing or ambiguous; keeping provider defaults');
      email.type='email';email.inputMode='email';email.autocapitalize='none';
      email.addEventListener('focus',()=>{categories.inert=false;categories.setAttribute('aria-hidden','false');categories.classList.add('is-revealed');size();},{once:true});
      const update=()=>{email.setCustomValidity('');if(!email.value.trim())email.setCustomValidity('請輸入電子郵件地址。');else if(email.validity.typeMismatch)email.setCustomValidity('請輸入有效的電子郵件地址。');};
      email.addEventListener('input',update);email.addEventListener('invalid',update);update();
    }
    host.querySelectorAll('.formkit-alert-error li').forEach(li=>{
      const value=(li.textContent||'').trim();
      if(value&&!/[\u3400-\u9fff]/.test(value))li.textContent=translate(value);
    });
    size();
  }
  new MutationObserver(prepare).observe(host,{childList:true,subtree:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(size).observe(document.body);
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||e.origin!==parentOrigin)return;
    if(['light','dark'].includes(e.data?.stageKitTheme))document.documentElement.dataset.theme=e.data.stageKitTheme;
  });
  prepare();
})();
