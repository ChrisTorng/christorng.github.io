import { articleTopicIds, topicNames } from './article-topics.mjs';
import { dateMarkup, displayDate } from './display-date.mjs';

const names={blogs:'文章',notes:'隨筆',bookmarks:'書籤'};
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const validId=/^[a-z0-9-]{1,80}$/;

// Use the canonical article/note taxonomy; bookmark labels come from their public category catalog.
export function entryTopics(kind,tags,categoryDefs=[]) {
  if(!Object.hasOwn(names,kind)||!Array.isArray(tags))return [];
  if(kind!=='bookmarks')return articleTopicIds(tags).map(id=>({id,label:topicNames[id],href:'/'+kind+'/tags/'+id+'/'}));
  const byId=new Map(categoryDefs.filter(row=>validId.test(row?.id||'')).map(row=>[row.id,row.name_zh||row.name||row.id]));
  return [...new Set(tags.map(x=>typeof x==='string'?x.toLowerCase():null).filter(id=>id&&validId.test(id)))]
    .map(id=>({id,label:byId.get(id)||id,href:'/bookmarks/tags/'+id+'/'}));
}
export function entryMetaHtml({kind,date,tags,categoryDefs,showKind=false,origin='',rss=false}) {
  const topics=entryTopics(kind,tags,categoryDefs);
  const info=rss?displayDate(date):null;
  const time=rss?(info?'<time datetime="'+esc(info.datetime)+'">'+esc(info.date)+'</time>':''):dateMarkup(date);
  const category=topics.length?'<span class="entry-tags">'+topics.map(({href,label})=>'<a class="tag" href="'+esc(origin+href)+'">#'+esc(label)+'</a>').join(' ')+'</span>':'';
  const badge=showKind&&Object.hasOwn(names,kind)?'<span class="story-kind">'+names[kind]+'</span>':'';
  const content=[time,category,badge].filter(Boolean).join(' ');
  return content?'<div class="entry-meta">'+content+'</div>':'';
}
