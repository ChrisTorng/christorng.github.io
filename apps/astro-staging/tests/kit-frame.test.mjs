import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {legacyKitTopicNames,newsletterTopics} from '../src/lib/article-topics.mjs';
const configuration=readFileSync(new URL('../public/_original-ui/kit-topics.js',import.meta.url),'utf8');

const source=readFileSync(new URL('../public/_original-ui/kit-frame.js',import.meta.url),'utf8');
function simulate(referrer){
  const messages=[];
  const parent={postMessage:(data,target)=>messages.push({height:data.stageKitHeight,target})};
  const host={querySelector:()=>null,querySelectorAll:()=>[]};
  const body={getBoundingClientRect:()=>({height:148.4})};
  runInNewContext(source,{
    URL, document:{referrer,querySelector:()=>host,body},
    window:{parent,addEventListener(){}},
    MutationObserver:class{observe(){}}, ResizeObserver:class{observe(){}}
  });
  return messages;
}
test('Kit sends its content height to the exact production parent origin',()=>{
  assert.deepEqual(simulate('https://christorng.idv.tw/about/'),[{height:149,target:'https://christorng.idv.tw'}]);
});
test('Kit preserves local and staging behavior, rejects other parent origins',()=>{
  for(const origin of ['https://blog-staging.christorng.idv.tw','http://127.0.0.1:4328','http://localhost:4328']){
    assert.deepEqual(simulate(origin+'/about/'),[{height:149,target:origin}]);
  }
  assert.deepEqual(simulate('https://christorng.idv.tw.evil.example/'),[]);
  assert.deepEqual(simulate('https://example.org/'),[]);
});

test('the isolated legacy Kit roster agrees with the provider’s original options',()=>{
 const window={};runInNewContext(configuration,{window});
 assert.deepEqual(Array.from(window.blogNewsletterTopics),legacyKitTopicNames);
 assert.ok(!window.blogNewsletterTopics.includes('信仰'));
 assert.deepEqual(newsletterTopics.map(([id])=>id),['ai','future','music','personal','belief']);
});
function withForm(labels,initial=[]){
 const warnings=[],handlers={};
 const options=labels.map((label,i)=>({labels:[{textContent:label}],checked:initial.includes(i)}));
 const classList={add(){}};
 const categories={querySelectorAll:()=>options,classList,setAttribute(){},addEventListener:(name,fn)=>handlers[name]=fn};
 const email={closest:()=>({classList}),addEventListener(){},setCustomValidity(){},value:'',validity:{}};
 const fields={querySelector:s=>s.includes('email_address')?email:s.includes('submit')?{}:{closest:()=>categories},insertBefore(){}};
 const host={querySelector:()=>({querySelector:()=>fields}),querySelectorAll:()=>[]};
 const window={addEventListener(){}};
 runInNewContext(configuration,{window});
 runInNewContext(source,{URL,window,console:{warn:(...x)=>warnings.push(x)},document:{referrer:'',querySelector:()=>host,getElementById:()=>null,body:{}},MutationObserver:class{observe(){}}});
 return {options,warnings,select:i=>{options[i].checked=true;handlers.change?.({target:options[i]});}};
}
test('Kit aggregate preference is independent of order and mutually exclusive with individual topics',()=>{
 const f=withForm(['AI','個人','全部','音樂','未來趨勢']);
 assert.deepEqual(f.options.map(x=>x.checked),[false,false,true,false,false]);
 f.select(0);f.select(1);
 assert.deepEqual(f.options.map(x=>x.checked),[true,true,false,false,false]);
 f.select(2);
 assert.deepEqual(f.options.map(x=>x.checked),[false,false,true,false,false]);
 assert.equal(f.warnings.length,0);
});
test('missing or ambiguous aggregate preference preserves provider defaults and reports mismatch',()=>{
 for(const names of [['AI','個人'],['全部','全部文章','AI']]){
   const f=withForm(names,[1]);
   assert.equal(f.options[0].checked,false);assert.equal(f.options[1].checked,true);
   assert.ok(f.warnings.length);
 }
});
