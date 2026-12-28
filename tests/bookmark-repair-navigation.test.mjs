import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {captureTarget,redirectOptions,findRedirectOption} from '../public/bookmarks/redirect-options.mjs';
const programs=['admin/repair/index.html','admin.js','admin-quick.js'].map(path=>{
 const source=readFileSync(new URL('../public/bookmarks/'+path,import.meta.url),'utf8');
 return (path.endsWith('.html')?source.split('<script type="module">')[1].split('</script>')[0]:source).replace(/^import[^\n]*\n/gm,'');
});
const id='00000000-0000-4000-8000-000000000001';
const second={id,title:'Exact record outside queue',url:'https://example.com/',status:3,tags:[],summary:'Before',created_at:'2026-12-20T04:00:00Z'};
const first={...second,id:'00000000-0000-4000-8000-000000000002',title:'Other record'};
async function run(i,path,editId,items=[first,second],record=second){
 const nodes=new Map(),calls=[];
 const elt=()=>({hidden:false,value:'',open:false,handlers:{},children:[],classList:{toggle(){}},focus(){},after(){},setAttribute(){},removeAttribute(){},addEventListener(k,f){this.handlers[k]=f},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},querySelectorAll(){return []},querySelector(){return null},showModal(){this.open=true},close(){this.open=false}});
 const get=k=>{if(!nodes.has(k))nodes.set(k,elt());return nodes.get(k)};
 const document={getElementById:get,createElement:elt,addEventListener(){}};
 const location=new URL('https://christorng.idv.tw'+path+'?'+editId+'='+id);
 const store={getItem:()=>null,setItem(){},removeItem(){}};
 const request=async (p,options)=>{
  calls.push([p,options]);
  const u=new URL(p,location);
  const response=u.pathname.endsWith('/summary-repair')?{items}:u.pathname.endsWith('/tags')?[]:u.pathname.endsWith('/quick')?{pending_order:'oldest',recent:[],pending:[],remaining:0}:u.pathname.endsWith('/'+id)?record:{items:[],page:1,pages:1,total:0};
  return {ok:true,json:async()=>response};
 };
 const window={addEventListener(){},dispatchEvent(){},scrollTo(){}};
 const ctx=vm.createContext({document,location,localStorage:store,sessionStorage:store,window,fetch:request,URL,URLSearchParams,Option:class{constructor(text,value){this.text=text;this.value=value;}},CustomEvent:class{},history:{pushState(){},replaceState(){},back(){}},renderMathTitle:s=>s,renderAdminMarkdown:s=>s,editMathPreviewMarkup:'',bindBookmarkMathPreview(){},refreshBookmarkMathPreview(){},openBookmarkMathPreview(){},referenceEditorMarkup:'',redirectTitleMarkup:'',createRedirectTitleEditor:()=>({reset(){},changed(){},lookup(){},collect:async()=>undefined}),secondarySourceLinks:()=>'',createSummaryEditor:()=>({reset(){},prepareSave:async()=>true}),createReferenceEditor:()=>({reset(){},collect:async()=>[]}),sourceBadge:()=>'',captureTarget,redirectOptions,findRedirectOption,console});
 vm.runInContext(programs[i],ctx);
 await new Promise(r=>setImmediate(r));
 await new Promise(r=>setImmediate(r));
 return {get,calls};
}
test('repair can open and save the exact record in either manager',async()=>{
 const repair=await run(0,'/bookmarks/admin/repair/','id');
 assert.equal(repair.get('title').innerHTML,second.title);
 assert.deepEqual(repair.get('manage-item').children.map(x=>x.href),['/bookmarks/admin/?id='+id,'/bookmarks/admin/quick/?id='+id,'/bookmarks/admin/reading/?id='+id]);
 const absent=await run(0,'/bookmarks/admin/repair/','id',[first]);
 assert.equal(absent.get('entry').hidden,true);
 assert.equal(absent.get('show-all-repairs').hidden,false);
 for(const [i,p,k] of [[1,'/bookmarks/admin/','id'],[1,'/bookmarks/admin/','edit'],[2,'/bookmarks/admin/quick/','id']]){
  const actual=await run(i,p,k);
  if(i===2){
   assert.ok(actual.get('items').innerHTML.includes('data-id="'+id+'"'));
   assert.doesNotMatch(actual.get('items').innerHTML,/\/bookmarks\/admin\/repair\//);
   actual.get('items').handlers.click({target:{closest:k=>k==='.quick-item'?{dataset:{id}}:k==='[data-edit]'?{}:null}});
  }
  assert.equal(actual.get('editDialog').open,true);
  assert.equal(actual.get('editId').value,id);
  if(i===1)assert.equal(actual.get('editRepair').href,'/bookmarks/admin/repair/?id='+id);
  else assert.doesNotMatch(actual.get('app').innerHTML,/\/bookmarks\/admin\/repair\//);
  assert.ok(actual.calls.some(x=>x[0].endsWith('/'+id)));
  if(i===2){
   await actual.get('editForm').handlers.submit({preventDefault(){}});
   const save=actual.calls.find(x=>x[1].method==='PATCH');
   assert.equal(save[0],'/bookmarks/api/admin/'+id);
   assert.equal(JSON.parse(save[1].body).summary,'Before');
   assert.ok(!('status' in JSON.parse(save[1].body)));
  }
 }
});

test('quick review retains inline capture and summary controls without a repair-page link',async()=>{
 const path='/bookmarks/admin/quick/';
 const unsummarized=await run(2,path,'id',[],{...second,status:1,summary:''});
 assert.match(unsummarized.get('items').innerHTML,/data-capture-now/);
 assert.match(unsummarized.get('items').innerHTML,/data-summarize-clipboard/);
 assert.doesNotMatch(unsummarized.get('items').innerHTML,/\/bookmarks\/admin\/repair\//);
 const summarized=await run(2,path,'id',[],{...second,status:1});
 assert.match(summarized.get('items').innerHTML,/data-clear-summary/);
 assert.doesNotMatch(summarized.get('app').innerHTML,/\/bookmarks\/admin\/repair\//);
});
