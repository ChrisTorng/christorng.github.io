import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source=readFileSync(new URL('../public/blog-admin-links.user.js',import.meta.url),'utf8');
const prod='https://christorng.idv.tw';
const stage='https://blog-staging.christorng.idv.tw';

class Element {
  constructor(tag, dataset={}) { this.tag=tag; this.dataset=dataset; this.children=[]; this.style={}; this.handlers=new Map(); }
  append(node) { this.children.push(node); }
  prepend(node) { this.children.unshift(node); }
  setAttribute() {}
  addEventListener(name,handler) { this.handlers.set(name,handler); }
  removeAttribute(name) { delete this.dataset[name]; }
  querySelector(q) {
    if(q==='[data-blog-entry][data-kind][data-id][data-slug][data-staged]') return this.children.find(c=>Object.hasOwn(c.dataset||{},'blogEntry'));
    if(q==='[data-blog-admin-section-links]') return this.children.find(c=>Object.hasOwn(c.dataset||{},'blogAdminSectionLinks'));
    if(q===':scope > [data-blog-admin-entry-link]') return this.children.find(c=>Object.hasOwn(c.dataset||{},'blogAdminEntryLink'));
    throw Error('Unexpected DOM selector: '+q);
  }
  querySelectorAll(q) {
    if(q==='article a[href^="/bookmarks/admin/?edit="]') return [];
    assert.equal(q,'[data-blog-entry][data-kind][data-id][data-slug][data-staged]');
    return this.children.filter(c=>['blogEntry','kind','id','slug','staged'].every(k=>Object.hasOwn(c.dataset||{},k)));
  }
}

function install(url,{endorsed=true,frame=false,entries=[]}={}) {
  const main=new Element('main');
  const cards=entries.map(({kind,id,slug,staged})=>new Element('article',{blogEntry:'',kind,id,slug,staged}));
  cards.forEach(c=>main.append(c));
  const handlers=new Map();
  const document={
    documentElement:new Element('html'), head:new Element('head'),
    getElementById:()=>null,
    querySelectorAll(q){if(q==='[data-blog-admin-entry-link]') return []; if(q==='[data-blog-admin-toggle]') return main.querySelector('[data-blog-admin-section-links]')?.children.filter(c=>c.tag==='button')||[]; throw Error(q);},
    createElement:tag=>new Element(tag),
    querySelector(q){
      assert.ok(q==='main[data-blog-admin-area]'||q==='main');
      return q==='main[data-blog-admin-area]'&&!endorsed ? null : main;
    },
    addEventListener:(name,handler)=>handlers.set(name,handler),
    get cookie(){ assert.fail('No cookie or session checks'); },
  };
  const storage=new Map();
  const window={location:new URL(url),getComputedStyle:()=>({position:'static'}),addEventListener(){},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  window.top=frame?{}:window;
  window.self=window;
  const fail=()=>assert.fail('No off-page requests');
  runInNewContext(source,{window,document,URL,URLSearchParams,fetch:fail,XMLHttpRequest:fail});
  // Simulate repeated page events: no duplicate links.
  handlers.get('astro:page-load')?.();
  const links=parent=>parent?.children.filter(c=>c.tag==='a').map(c=>{assert.equal(c.target,'ChrisTorngBlogAdmin');assert.equal(c.rel,'opener');return [c.textContent,c.href]})||[];
  const bar=main.querySelector('[data-blog-admin-section-links]');
  const menu=bar?.children.filter(c=>c.tag==='details')||[];
  assert.ok(menu.length<=1,'No duplicate author menu');
  const toggle=bar?.children.find(c=>c.tag==='button');
  if(toggle){assert.equal(toggle.textContent,'隱藏管理');toggle.handlers.get('click')();assert.equal(document.documentElement.dataset.blogAdminHidden,'true');assert.equal(toggle.textContent,'顯示管理');toggle.handlers.get('click')();assert.equal(document.documentElement.dataset.blogAdminHidden,'false');}
  return {
    section:links(bar),
    menu:links(menu[0]?.children.find(c=>c.tag==='nav')),
    cards:cards.map(c=>links(c.querySelector(':scope > [data-blog-admin-entry-link]'))),
  };
}

const note={kind:'notes',id:'note-id',slug:'some-note',staged:'false'};
const bookmark={kind:'bookmarks',id:'bookmark+id&special',slug:'some-bookmark',staged:'true'};
const allSections=[
  ['新增隨筆','/notes/editor/'],
  ['書籤管理','/bookmarks/admin/'],
  ['快速處理','/bookmarks/admin/quick/'],
];

test('strict hosts, no external dependencies or cross-page request APIs',()=>{
  assert.deepEqual([...source.matchAll(/^\/\/ @match\s+(.+)$/gm)].map(([,value])=>value),[prod+'/*',stage+'/*']);
  assert.match(source,/^\/\/ @grant\s+none$/m);
  assert.doesNotMatch(source,/^\/\/ @(?:require|connect)\b|\b(?:GM_xmlhttpRequest|XMLHttpRequest|fetch)\b/m);
  for(const url of ['https://christorng.idv.tw.example.com/','http://christorng.idv.tw/']) {
    assert.deepEqual(install(url,{entries:[note]}).section,[]);
  }
  assert.deepEqual(install(prod+'/',{frame:true,entries:[note]}).section,[]);
});

const stageSections=allSections.map(([label,path])=>[label,prod+path]);
const authorLinks=[
  ['Blog 後台總覽','/bookmarks/admin/hub/'],
  ['書籤管理','/bookmarks/admin/'],
  ['快速處理','/bookmarks/admin/quick/'],
  ['摘要修復','/bookmarks/admin/repair/'],
  ['分流','/bookmarks/admin/triage/'],
  ['隨筆編輯','/notes/editor/'],
  ['文章郵件管理','/notes/editor/newsletter/'],
  ['草稿預覽','/drafts/'],
];
function remaining(direct=[],host='') {
  return authorLinks.map(([label,path])=>[label,host+path]).filter(([,url])=>!direct.some(([,href])=>href===url));
}

test('mixed pages: production edits open canonical editors and stage archives link to production',()=>{
  for(const path of ['/','/page/2/','/tags/ai/','/tags/ai/page/2/']){
    const publicResult=install(prod+path,{entries:[note,bookmark]});
    assert.deepEqual(publicResult.section,allSections);
    assert.deepEqual(publicResult.menu,remaining(allSections));
    assert.deepEqual(publicResult.cards,[[['編輯隨筆','/notes/editor/?id=note-id']],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]);
    const stageResult=install(stage+path,{entries:[note,bookmark]});
    assert.deepEqual(stageResult.section,stageSections);
    assert.deepEqual(stageResult.menu,remaining(stageSections,prod));
    assert.deepEqual(stageResult.cards,[[['編輯隨筆',prod+'/notes/editor/?id=note-id']],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]);
  }
  assert.deepEqual(install(stage+'/notes/some-note/',{entries:[{...note,staged:'true'}]}).cards,
    [[['編輯隨筆','/notes/editor/?id=note-id']]]);
  assert.deepEqual(install(stage+'/bookmarks/',{entries:[{...bookmark,staged:'false'}]}).cards,
    [[['編輯書籤',prod+'/bookmarks/admin/?edit=bookmark%2Bid%26special']]]);
});

test('show only relevant sections or entries, and never changes edit/admin/API and unrelated pages',()=>{
  assert.deepEqual(install(stage+'/notes/tags/ai/',{endorsed:false,entries:[note,bookmark]}),{
    section:stageSections.slice(0,1),menu:remaining(stageSections.slice(0,1),prod),cards:[[['編輯隨筆',prod+'/notes/editor/?id=note-id']],[]]
  });
  assert.deepEqual(install(stage+'/bookmarks/view/?id=one',{entries:[note,bookmark]}),{
    section:stageSections.slice(1),menu:remaining(stageSections.slice(1),prod),cards:[[],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]
  });
  for(const path of ['/notes/editor/','/notes/api/items','/bookmarks/admin/quick/','/bookmarks/api/feed','/api/status','/notes/feed.xml','/bookmarks/search.json','/drafts/','/staging-copy/','/bookmarks/admin/hub/','/other-project/']){
    assert.deepEqual(install(stage+path,{entries:[note,bookmark]}),{section:[],menu:[],cards:[[],[]]},path);
  }
  assert.deepEqual(install(stage+'/',{entries:[{...note,id:'bad id'}, {...bookmark,id:''}]}).cards,[[],[]]);
});

test('ordinary articles and about/project pages receive exactly one complete author menu',()=>{
  for (const path of ['/blogs/','/blogs/article/','/about/','/projects/']) {
    for (const origin of [prod,stage]) {
      const expect=remaining([],origin===stage ? prod : '');
      const actual=install(origin+path,{entries:[note,bookmark]});
      assert.deepEqual(actual,{section:[],menu:expect,cards:[[],[]]},origin+path);
      assert.equal(new Set(actual.menu.map(([,href])=>href)).size,8);
    }
  }
});
