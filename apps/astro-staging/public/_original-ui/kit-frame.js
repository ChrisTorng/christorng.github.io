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
      if(options[0])options[0].checked=true;
      categories.addEventListener('change',e=>{
        if(!options.includes(e.target)||!e.target.checked)return;
        if(e.target===options[0])options.slice(1).forEach(input=>input.checked=false);
        else if(options[0])options[0].checked=false;
      });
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
