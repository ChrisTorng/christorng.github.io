import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source=readFileSync(new URL('../public/blog-admin-links.user.js',import.meta.url),'utf8');
const prod='https://christorng.idv.tw';
const stage='https://blog-staging.christorng.idv.tw';

class Element {
  constructor(tag, dataset={}) { this.tag=tag; this.dataset=dataset; this.children=[]; }
  append(node) { this.children.push(node); }
  prepend(node) { this.children.unshift(node); }
  setAttribute() {}
  querySelector(q) {
    if(q==='[data-blog-admin-section-links]') return this.children.find(c=>Object.hasOwn(c.dataset||{},'blogAdminSectionLinks'));
    if(q===':scope > [data-blog-admin-entry-link]') return this.children.find(c=>Object.hasOwn(c.dataset||{},'blogAdminEntryLink'));
    throw Error('Unexpected DOM selector: '+q);
  }
  querySelectorAll(q) {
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
    createElement:tag=>new Element(tag),
    querySelector(q){
      assert.ok(q==='main[data-blog-admin-area]'||q==='main');
      return q==='main[data-blog-admin-area]'&&!endorsed ? null : main;
    },
    addEventListener:(name,handler)=>handlers.set(name,handler),
    get cookie(){ assert.fail('No cookie or session checks'); },
  };
  const window={location:new URL(url)};
  window.top=frame?{}:window;
  window.self=window;
  const fail=()=>assert.fail('No off-page requests');
  runInNewContext(source,{window,document,URLSearchParams,fetch:fail,XMLHttpRequest:fail});
  // Simulate repeated page events: no duplicate links.
  handlers.get('astro:page-load')?.();
  const links=parent=>parent?.children.filter(c=>c.tag==='a').map(c=>[c.textContent,c.href])||[];
  return {
    section:links(main.querySelector('[data-blog-admin-section-links]')),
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

test('mixed pages: production edits open canonical editors and stage archives only link to copy',()=>{
  for(const path of ['/','/page/2/','/tags/ai/','/tags/ai/page/2/']){
    const publicResult=install(prod+path,{entries:[note,bookmark]});
    assert.deepEqual(publicResult.section,allSections);
    assert.deepEqual(publicResult.cards,[[['編輯隨筆','/notes/editor/?id=note-id']],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]);
    const stageResult=install(stage+path,{entries:[note,bookmark]});
    assert.deepEqual(stageResult.section,allSections);
    assert.deepEqual(stageResult.cards,[[['建立測試副本','/staging-copy/?kind=notes&slug=some-note']],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]);
  }
  assert.deepEqual(install(stage+'/notes/some-note/',{entries:[{...note,staged:'true'}]}).cards,
    [[['編輯隨筆','/notes/editor/?id=note-id']]]);
  assert.deepEqual(install(stage+'/bookmarks/',{entries:[{...bookmark,staged:'false'}]}).cards,
    [[['建立測試副本','/staging-copy/?kind=bookmarks&slug=some-bookmark']]]);
});

test('show only relevant sections or entries, and never changes edit/admin/API and unrelated pages',()=>{
  assert.deepEqual(install(stage+'/notes/tags/ai/',{endorsed:false,entries:[note,bookmark]}),{
    section:allSections.slice(0,1),cards:[[['建立測試副本','/staging-copy/?kind=notes&slug=some-note']],[]]
  });
  assert.deepEqual(install(stage+'/bookmarks/view/?id=one',{entries:[note,bookmark]}),{
    section:allSections.slice(1),cards:[[],[['編輯書籤','/bookmarks/admin/?edit=bookmark%2Bid%26special']]]
  });
  for(const path of ['/notes/editor/','/notes/api/items','/bookmarks/admin/quick/','/bookmarks/api/feed','/api/status','/notes/feed.xml','/bookmarks/search.json','/drafts/','/staging-copy/','/blogs/','/about/']){
    assert.deepEqual(install(stage+path,{entries:[note,bookmark]}),{section:[],cards:[[],[]]},path);
  }
  assert.deepEqual(install(stage+'/',{entries:[{...note,slug:'//elsewhere.example'}, {...bookmark,id:''}]}).cards,[[],[]]);
});
