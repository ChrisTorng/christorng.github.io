import assert from 'node:assert/strict';
import {test} from 'node:test';
import {productionRss,parsePublicFeed} from '../src/lib/production-rss.mjs';
import {rss} from '../src/lib/routes.mjs';
const origin='https://christorng.idv.tw';
const note={kind:'notes',slug:'first-note',title:'新隨筆',guid:'stable-note',date:'2026-12-07T00:00:00Z',summary:'短摘要',body:'<p>A &amp; B</p>',permalink:false,tags:['ai']};
const article={...note,kind:'blogs',slug:'old-article',guid:'stable-article',date:'2026-11-05T00:00:00Z'};

test('live notes merge with static articles without changing item GUID, date, body',async()=>{
 const calls=[];
 const env={NOTES_LIVE:{fetch:async req=>{calls.push(req);return new Response(rss([note],origin,'/notes/feed.xml','Notes'),{headers:{'content-type':'application/rss+xml'}});}}};
 const text=await productionRss(env,{kind:'',topic:'ai',label:'AI · 文章與隨筆',articles:[article]});
 assert.equal(calls[0].url,origin+'/notes/feed.xml?tag=ai');
 assert.ok(text.includes('<guid isPermaLink="false">stable-note</guid>'));
 assert.ok(text.includes('<guid isPermaLink="false">stable-article</guid>'));
 assert.ok(text.includes('Mon, 07 Dec 2026 00:00:00 GMT'));
 assert.ok(text.includes('&lt;p&gt;A &amp;amp; B&lt;/p&gt;'));
 assert.ok(text.includes('<link>'+origin+'/tags/ai/</link>'));
 assert.equal(parsePublicFeed(rss([note],origin,'/notes/feed.xml','Notes'),'notes')[0].body,note.body+'<p><a href="'+origin+'/notes/first-note/">在網站閱讀本文並留言</a></p>');
});
test('wrong origins, drafts and unavailable dependencies fail closed',async()=>{
 assert.throws(()=>parsePublicFeed(rss([note],'https://blog-staging.christorng.idv.tw','/notes/feed.xml','Notes'),'notes'));
 assert.throws(()=>parsePublicFeed('<!DOCTYPE rss SYSTEM "https://example.net/test"><rss></rss>','notes'));
 await assert.rejects(productionRss({},{kind:'notes',label:'隨筆'}),/not configured/);
});

test('all includes unclassified articles; topic feed matches multiple labels and excludes drafts and archive-only items',async()=>{
 const env={NOTES_LIVE:{fetch:async()=>new Response(rss([],origin,'/notes/feed.xml','Notes'),{headers:{'content-type':'application/rss+xml'}})}};
 const articles=[{...article,tags:[],guid:'untagged'},{...article,tags:['AI','future'],guid:'multi'},{...article,tags:['personal'],guid:'personal'},{...article,tags:['ai'],draft:true,guid:'private'},{...article,tags:['ai'],archiveOnly:true,guid:'archived'}];
 const all=await productionRss(env,{kind:'',label:'All',articles});
 for(const guid of ['untagged','multi','personal'])assert.ok(all.includes('>'+guid+'</guid>'));
 assert.doesNotMatch(all,/>private<|>archived<|pref:|topic:/);
 const ai=await productionRss(env,{kind:'blogs',topic:'ai',label:'AI',articles});
 assert.match(ai,/>multi<\/guid>/);
 assert.doesNotMatch(ai,/>untagged<|>personal<|>private<|>archived</);
 assert.match(ai,/<category>AI<\/category><category>未來趨勢<\/category>/);
});

test('article RSS preserves the original image link, explicit display width and one comment footer',()=>{
 const item={...article,body:'<div style="display:flex;flex-flow:row-reverse wrap;align-items:flex-start;justify-content:center;gap:0 1rem"><p style="max-width:300px;flex:0 1 300px"><a href="https://example.org/original.jpg"><img src="https://example.org/original.jpg" alt="image" /></a></p><div>text</div></div>'};
 const result=rss([item],origin,'/blogs/feed.xml','Article');
 assert.match(result,/width=&quot;300&quot;/);assert.match(result,/href=&quot;https:\/\/example\.org\/original\.jpg&quot;/);
 assert.equal((result.match(/在網站閱讀本文並留言/g)||[]).length,1);
 assert.doesNotMatch(result,/最新文章/);
});
