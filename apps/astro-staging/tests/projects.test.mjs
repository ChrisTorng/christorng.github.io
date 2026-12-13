import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeProjectIndex,findProjects} from '../src/lib/project-index.mjs';
const rows=makeProjectIndex([
 {title:'工具',projects:[
  {title:'Tool 10',description:'繁中 文件',href:'https://github.com/ChrisTorng/Tool10'},
  {title:'Tool 2',description:'繁中 PDF',href:'https://github.com/ChrisTorng/Tool2'},
  {title:'Tool 3',description:'英文 PDF',href:'javascript:alert(1)'}]},
 {title:'音樂',projects:[{title:'Tone',description:'繁中 音訊',href:'https://github.com/ChrisTorng/Tone'}]}
],{tool10:'2025-01-02T00:00:00Z',Tool2:'2025-02-01T00:00:00Z',Tone:'2025-03-01T00:00:00Z'});
const run=q=>findProjects(rows,new URLSearchParams(q));
test('compound search combines terms and exact category',()=>{
  assert.deepEqual(run({q:'Ｔｏｏｌ 繁中 PDF',category:'工具'}).visible.map(p=>p.title),['Tool 2']);
  assert.equal(run({q:'missing'}).visible.length,0);
});
test('recent, old and natural-name sorting',()=>{
  assert.deepEqual(run({category:'工具'}).visible.map(p=>p.title),['Tool 2','Tool 10','Tool 3']);
  assert.deepEqual(run({category:'工具',sort:'oldest'}).visible.map(p=>p.title),['Tool 10','Tool 2','Tool 3']);
  assert.deepEqual(run({category:'工具',sort:'name-asc'}).visible.map(p=>p.title),['Tool 2','Tool 3','Tool 10']);
  assert.equal(run({sort:'constructor'}).sort,'newest');
  assert.equal(rows[2].href,null);
});

test('archive section uses the same filter and independent ordering',()=>{
  const indexed=makeProjectIndex([{title:'工具',projects:[{title:'B',description:'PDF',archived:true},{title:'A',description:'PDF'},{title:'D',description:'PDF',archived:true},{title:'C',description:'PDF'},{title:'E',description:'Other',archived:true}]}],{});
  const result=findProjects(indexed,new URLSearchParams({q:'PDF',category:'工具',sort:'name-desc'}));
  assert.deepEqual(result.active.map(p=>p.title),['C','A']);
  assert.deepEqual(result.archived.map(p=>p.title),['D','B']);
  assert.equal(result.visible.length,4);
});
