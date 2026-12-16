import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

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
