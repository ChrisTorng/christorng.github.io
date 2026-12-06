import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emailFromSnapshot,restoredFragment,contactLink} from '../src/lib/original-links.mjs';
const mask=s=>'50'+Buffer.from(s).map(b=>b^0x50).toString('hex');
test('restores actual piano mailbox and preserves only original subject/body parameters',()=>{
 const encoded=mask('piano@christorng.idv.tw?subject=%E6%B8%AC&body=%E8%A9%A6&bcc=other%40example.invalid');
 const safe=new URL(emailFromSnapshot(encoded));
 assert.equal(safe.pathname,'piano@christorng.idv.tw');
 assert.equal(safe.searchParams.get('subject'),'測');
 assert.equal(safe.searchParams.get('body'),'試');
 assert.equal(safe.searchParams.has('bcc'),false);
 assert.equal(emailFromSnapshot(mask('someone@example.invalid')),null);
 assert.match(restoredFragment('<p><a href="/cdn-cgi/l/email-protection#'+encoded+'">Email</a></p>','sample'),/href="mailto:piano@christorng\.idv\.tw/);
 assert.equal(new URL(contactLink('測試','/blogs/demo/')).searchParams.get('body'),'我看了「測試 (https://christorng.idv.tw/blog/demo/)」，想回應：');
});
test('only original typed YouTube placeholders become players',()=>{
 const original='<div class="my-6 aspect-video overflow-hidden rounded-lg"><a href="https://www.youtube.com/watch?v=DhJXYy0deJE">在 YouTube 觀看：</a></div>';
 const authored='<p><a href="https://www.youtube.com/watch?v=DhJXYy0deJE" target="_blank" rel="noopener noreferrer">歷史 ↗ YouTube</a></p>';
 const ordinary='<p><a href="https://www.youtube.com/watch?v=DhJXYy0deJE">文章來源</a></p>';
 for(const x of [original,authored]){
  const s=restoredFragment(x,'<strong>title</strong>');
  assert.match(s,/src="https:\/\/www\.youtube\.com\/embed\/DhJXYy0deJE"/);
  assert.doesNotMatch(s,/<strong>/);
 }
 assert.equal(restoredFragment(ordinary,'title'),ordinary);
});
