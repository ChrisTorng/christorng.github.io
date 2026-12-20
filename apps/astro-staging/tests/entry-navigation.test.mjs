import assert from 'node:assert/strict';
import test from 'node:test';
import { sectionNavigation } from '../src/lib/entry-navigation.mjs';

const row=(kind,slug)=>({kind,slug,title:slug});
const article=row('blogs','current-article'),note=row('notes','current-note'),bookmark=row('bookmarks','current-bookmark');
const mixed=[
  row('notes','new-note'),row('blogs','new-article'),row('bookmarks','new-bookmark'),
  note,article,bookmark,row('notes','old-note'),row('bookmarks','old-bookmark'),row('blogs','old-article'),
];
test('mixed list neighbors are scoped to their canonical sections',()=>{
  for(const [current,singular,label] of [[article,'article','文章列表'],[note,'note','隨筆列表'],[bookmark,'bookmark','書籤列表']]){
    const result=sectionNavigation(mixed,current);
    assert.deepEqual(result.list,{href:'/'+current.kind+'/',title:label});
    assert.equal(result.prev.href,result.list.href+'new-'+singular+'/');
    assert.equal(result.next.href,result.list.href+'old-'+singular+'/');
  }
});
test('first and last items have no invented cross-section neighbor or placeholder',()=>{
  assert.equal(sectionNavigation(mixed,mixed[1]).prev,undefined);
  assert.equal(sectionNavigation(mixed,mixed.at(-1)).next,undefined);
  assert.deepEqual(sectionNavigation([],{kind:'projects',slug:'example'}),{});
});
