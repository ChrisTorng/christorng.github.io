import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {restoredFragment} from '../src/lib/original-links.mjs';
test('public bookmark summary preserves markup, source, alternative, thumbnail and references only for published rows',()=>{
 const id='history-article';
 const row={slug:id,status:3,url:'https://example.org/one',redirect_url:'https://web.archive.org/web/1/https://example.org/one',
 image_url:'https://example.org/image.png',title:'歷史書籤',title_original:'Original',summary:'**格式** and [relative](./more).\n\n<script>hidden</script>',
 tags:['AI'],reading_summary:{summary:'精讀原文'},references:[{url:'https://news.ycombinator.com/item?id=42',kind:'hacker-news'}]};
 const proc=spawnSync(process.execPath,['scripts/render-public-bookmarks.mjs'],{
  cwd:new URL('..',import.meta.url),
  input:JSON.stringify({categories:[{id:'ai',name:'AI'}],rows:[row,{...row,slug:'unpublished',status:2}]}),
  encoding:'utf8',
 });
 assert.equal(proc.status,0,proc.stderr);
 const output=JSON.parse(proc.stdout);
 assert.deepEqual(Object.keys(output),[id]);
 for(const text of ['<strong>格式</strong>','https://example.org/more','Web Archive','example.org/image.png','精讀原文','Hacker News 留言','/bookmarks/tags/ai/'])assert.ok(output[id].includes(text),text);
 assert.ok(output[id].indexOf('Hacker News 留言')<output[id].indexOf('<strong>格式</strong>'));
 assert.doesNotMatch(output[id],/<script>|後台管理/);
 const list=restoredFragment(output[id],row.title);
 const discussion=list.match(/<a\b[^>]*>[\s\S]*?Hacker News 留言[\s\S]*?<\/a>/g)?.at(-1)?.split('<a').at(-1);
 assert.ok(discussion);
 assert.match(discussion,/target="_blank" rel="noopener noreferrer"/);
 assert.match(discussion,/favicon\.ico/);
 assert.equal((discussion.match(/data-external-link-icon=/g)||[]).length,1);
});
