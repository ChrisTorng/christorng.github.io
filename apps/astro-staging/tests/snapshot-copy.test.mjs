import assert from 'node:assert/strict';
import test from 'node:test';
import {snapshotPayload,snapshotSelection} from '../src/lib/snapshot-copy.mjs';
test('selects only a canonical snapshot kind and slug',()=>{
  const check=(kind,slug)=>snapshotSelection(new URLSearchParams({kind,slug}));
  assert.deepEqual(check('notes','some-note'),{kind:'notes',slug:'some-note'});
  assert.equal(check('blogs','some-note'),null);
  assert.equal(check('notes','../draft'),null);
});
test('note projection adds a literal-text draft and does not copy any private fields',()=>{
  const selection={kind:'notes',slug:'note'};
  const source={...selection,title:'Example',copyText:'[bad](javascript:x)\n<img>\n- list',tags:['ai'],id:'original-id',markdown:'raw'};
  const p=snapshotPayload(source,selection);
  assert.equal(p.status,'draft');
  assert.deepEqual(p.tags,['ai']);
  assert.match(p.markdown,/\[測試站原頁\]\(\/notes\/note\/\)/);
  assert.ok(p.markdown.includes(String.raw`\[bad\]\(javascript\:x\)`));
  assert.ok(!p.markdown.includes('<img>'));
  assert.ok(!('id' in p));
  assert.equal(snapshotPayload({...source,edited:true},selection),null);
});
test('bookmark projection does not accept active URLs or client-controlled status',()=>{
  const selection={kind:'bookmarks',slug:'bookmark'};
  const source={...selection,title:'Example',status:4,copyBookmark:{url:'https://example.invalid/hello',redirect_url:'javascript:x',summary:'hello',secret:'omit'}};
  const p=snapshotPayload(source,selection);
  assert.equal(p.status,0);
  assert.equal(p.redirect_url,null);
  assert.equal(p.summary,'hello');
  assert.ok(!('secret' in p));
  assert.equal(snapshotPayload({...source,copyBookmark:{url:'https://user:pw@example.invalid'}},selection),null);
});
