import test from 'node:test';
import assert from 'node:assert/strict';
import {bookmarkFilters,orderBookmarks} from '../src/lib/bookmark-filters.mjs';
const fixture=[
  {slug:'a',title:'Another',date:'2026-11-28',publicDay:'2026-12-02',recommended:true},
  {slug:'b',title:'B',date:'2026-12-01',publicDay:'2026-12-01',recommended:false},
  {slug:'c',title:'C',date:'2026-12-03',publicDay:'2026-12-03',recommended:false}
];
for(const [query,wanted] of [
 ['sort=new','cab'],['sort=old','bac'],['sort=title','abc'],['sort=recommended','acb'],
 ['from=2026-12-02&to=2026-12-02','a'],['from=2026/12/2&to=2026/12/2','a'],['from=invalid&to=2026-12-01','b']
]){
 test('bookmarks: '+query,()=>assert.equal(orderBookmarks(fixture,bookmarkFilters(new URLSearchParams(query))).map(x=>x.slug).join(''),wanted));
}
