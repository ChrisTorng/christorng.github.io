import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCategoryCounts, categoryCountsFor} from '../src/lib/category-counts.mjs';
const base=buildCategoryCounts([{kind:'blogs',tags:['ai','ai']},{kind:'notes',tags:['ai','music']},{kind:'bookmarks',tags:['ai']}]);
test('mixed counts include articles and notes, but not bookmarks',()=>{
  assert.deepEqual([...categoryCountsFor(base,[])],[['ai',2],['music',1]]);
  assert.deepEqual([...categoryCountsFor(base,[],'bookmarks')],[['ai',1]]);
});
test('adding or removing published stage notes affects only applicable categories',()=>{
  const post={kind:'notes',tags:['ai','future']};
  assert.deepEqual([...categoryCountsFor(base,[post])],[['ai',3],['music',1],['future',1]]);
  assert.deepEqual([...categoryCountsFor(base,[],'notes')],[['ai',1],['music',1]]);
  assert.equal(categoryCountsFor(base,[post],'blogs').get('ai'),1);
});
