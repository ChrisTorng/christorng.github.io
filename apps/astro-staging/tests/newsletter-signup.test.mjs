import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyArticleChoice, mountNewsletterSignup, messages, subscribeEndpoint } from '../public/_original-ui/newsletter-signup.mjs';

const option=(value,checked=false)=>({value,checked,focus(){}});
const eventTarget=(extra={})=>Object.assign({
  events:new Map(), attrs:new Map(),
  addEventListener(type,fn){this.events.set(type,fn);},
  emit(type,event={}){return this.events.get(type)?.(event);},
  setAttribute(name,value){this.attrs.set(name,value);},
  removeAttribute(name){this.attrs.delete(name);},
},extra);
function fakeForm(){
  const email=eventTarget({value:'draft@example.invalid',validity:{valid:true},focus(){this.emit('focus');}});
  const options=eventTarget({hidden:true});
  const button=eventTarget({disabled:true});
  const result={dataset:{},textContent:''};
  const choices=[option('all',true),option('ai'),option('music'),option('belief')];
  const bookmarks=option('all',true);
  const form=eventTarget({dataset:{},querySelector(name){
    return {'[name=email]':email,'.newsletter-options':options,'[type=submit]':button,'.newsletter-result':result}[name];
  },querySelectorAll(){return choices;}});
  return {form,email,options,button,result,choices,bookmarks};
}

test('checkboxes keep both custom selections but never mix with all; clear all means opt out',()=>{
  const choices=[option('all',true),option('ai'),option('belief')];
  choices[1].checked=true;applyArticleChoice(choices,choices[1]);
  choices[2].checked=true;applyArticleChoice(choices,choices[2]);
  assert.deepEqual(choices.map(o=>o.checked),[false,true,true]);
  choices[0].checked=true;applyArticleChoice(choices,choices[0]);
  assert.deepEqual(choices.map(o=>o.checked),[true,false,false]);
  choices[0].checked=false;applyArticleChoice(choices,choices[0]);
  assert.deepEqual(choices.map(o=>o.checked),[false,false,false]);
});

test('form opens on focus, sends only selected preferences, prevents duplicates and supports retry',async()=>{
  const fixture=fakeForm();
  const {form,email,options,button,result,choices,bookmarks}=fixture;
  const NativeFormData=globalThis.FormData;
  globalThis.FormData=class{
    get(name){return name==='email'?fixture.email.value:fixture.bookmarks.value;}
    getAll(){return choices.filter(item=>item.checked).map(item=>item.value);}
  };
  try{
    let requests=0;
    let resolveFirst;
    mountNewsletterSignup(form,{fetcher(url,init){
      assert.equal(url,subscribeEndpoint);
      assert.equal(init.method,'POST');
      assert.deepEqual(JSON.parse(init.body),{email:'draft@example.invalid',articleTopics:['belief'],bookmarks:'recommended',...(requests===1?{retry:'opaque-token'}:{})});
      requests++;
      return requests===1?new Promise(resolve=>{resolveFirst=resolve;}):Promise.resolve(new Response(JSON.stringify({ok:true}),{status:202}));
    }});
    assert.equal(options.hidden,true);
    assert.equal(button.disabled,false);
    email.emit('focus');
    assert.equal(options.hidden,false);
    choices[3].checked=true;options.emit('change',{target:choices[3]});
    bookmarks.value='recommended';
    const pending=form.emit('submit',{preventDefault(){}});
    await form.emit('submit',{preventDefault(){}});
    assert.equal(requests,1);
    assert.equal(button.disabled,true);
    resolveFirst(new Response(JSON.stringify({ok:false,retry:'opaque-token'}),{status:503}));
    await pending;
    assert.equal(button.disabled,false);
    assert.equal(result.textContent,messages.retry);
    await form.emit('submit',{preventDefault(){}});
    assert.equal(result.textContent,messages.success);
    assert.equal(button.disabled,false);
    email.value='';
    await form.emit('submit',{preventDefault(){}});
    assert.equal(result.textContent,messages.email);
    assert.equal(email.attrs.get('aria-invalid'),'true');
    email.value='draft@example.invalid';
    choices[3].checked=false;bookmarks.value='none';
    await form.emit('submit',{preventDefault(){}});
    assert.equal(result.textContent,messages.choices);
    assert.equal(requests,2);
  }finally{globalThis.FormData=NativeFormData;}
});

test('default markup stays compact and contains independent all choices',()=>{
  const p=new URL('../src/components/NewsletterSignup.astro',import.meta.url);
  const source=readFileSync(p,'utf8');
  assert.match(source,/class="newsletter-options" hidden/);
  assert.match(source,/type="checkbox" name="articleTopics" value="all" checked/);
  assert.match(source,/type="radio" name="bookmarks" value="all" checked/);
  assert.match(source,/name="bookmarks" value="recommended"/);
  assert.match(source,/name="bookmarks" value="none"/);
  assert.equal([...source.matchAll(/role="status"/g)].length,1);
  assert.match(source,/id="newsletter-result"[^>]*aria-live="polite"[^>]*>若已訂閱，請用電子報底部的管理連結變更分類。/);
  assert.doesNotMatch(source,/newsletter-manage|已訂閱？可使用電子報底部/);
});
