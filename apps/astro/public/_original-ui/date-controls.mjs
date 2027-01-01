for (const picker of document.querySelectorAll('[data-date-picker]')) {
  if (picker.type!=='date') continue;
  const field = picker.previousElementSibling;
  picker.hidden = false;
  const pattern=/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?$/;
  picker.addEventListener('change',()=>{
    const clock=pattern.exec(field.value.trim());
    const tail=clock?.[5]!==undefined?' '+clock[5]+':'+clock[6]:'';
    const [year,month,day] = picker.value.split('-');
    field.value = year ? year+'/'+Number(month)+'/'+Number(day)+tail : '';
    field.setCustomValidity('');
  });
  field.addEventListener('input',()=>{
    const parts = pattern.exec(field.value.trim());
    picker.value = parts ? [parts[1],parts[3].padStart(2,'0'),parts[4].padStart(2,'0')].join('-') : '';
    field.setCustomValidity(field.value.trim()&&(!picker.value||(parts?.[5]!==undefined&&(+parts[5]>23||+parts[6]>59)))?'請輸入有效日期及選用的台灣時間，例如 2026/12/7 08:00。':'');
  });
  picker.addEventListener('click',()=>{
    // Browser-native calendar stays connected to the consistently formatted text field.
    try{picker.showPicker?.();}catch{}
  });
}

if (document.querySelector('[data-date-tooltip]')) {
  const popup = document.createElement('span');
  popup.id = 'date-tooltip';
  popup.className = 'date-tooltip';
  popup.setAttribute('role','tooltip');
  popup.hidden = true;
  document.body.append(popup);

  let shown, press;
  const targetDate = target=>target instanceof Element ? target.closest('[data-date-tooltip]') : null;
  function dismiss() {
    shown?.removeAttribute('aria-describedby');
    shown = null;
    popup.hidden = true;
  }
  function show(date) {
    if (shown!==date) dismiss();
    shown = date;
    date.setAttribute('aria-describedby',popup.id);
    popup.textContent = date.dataset.dateTooltip;
    popup.hidden = false;
    const box = date.getBoundingClientRect();
    const left = Math.max(8,Math.min(box.left,document.documentElement.clientWidth-popup.offsetWidth-8));
    const above = box.top-popup.offsetHeight-6;
    popup.style.left = left+'px';
    popup.style.top = (above>=8 ? above : box.bottom+6)+'px';
  }
  function cancelPress() {
    clearTimeout(press?.timer);
    press = null;
  }

  document.addEventListener('pointerover',event=>{
    const date = targetDate(event.target);
    if (date&&event.pointerType==='mouse') show(date);
  });
  document.addEventListener('pointerout',event=>{
    const date = targetDate(event.target);
    if (shown&&date===shown&&event.pointerType==='mouse'&&targetDate(event.relatedTarget)!==date) dismiss();
  });
  document.addEventListener('focusin',event=>{
    const date = targetDate(event.target);
    if (date?.matches(':focus-visible')) show(date);
  });
  document.addEventListener('focusout',event=>{
    if (targetDate(event.target)===shown) dismiss();
  });
  document.addEventListener('pointerdown',event=>{
    cancelPress();
    if (event.pointerType==='mouse') {
      if (targetDate(event.target)!==shown) dismiss();
      return;
    }
    dismiss();
    const date = targetDate(event.target);
    if(!date || !event.isPrimary) return;
    press = {id:event.pointerId,x:event.clientX,y:event.clientY,timer:setTimeout(()=>show(date),500)};
  },{passive:true});
  document.addEventListener('pointermove',event=>{
    if (press?.id===event.pointerId && Math.hypot(event.clientX-press.x,event.clientY-press.y)>10) cancelPress();
  },{passive:true});
  for (const type of ['pointerup','pointercancel']) {
    document.addEventListener(type,event=>{if(press?.id===event.pointerId)cancelPress();},{passive:true});
  }
  document.addEventListener('contextmenu',event=>{
    if (press&&targetDate(event.target)) event.preventDefault();
  });
  for (const type of ['scroll','resize']) {
    window.addEventListener(type,()=>{cancelPress();dismiss();},{capture:true,passive:true});
  }
  document.addEventListener('keydown',event=>{if(event.key==='Escape')dismiss();});
}
