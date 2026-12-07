import { bookmarkArticleHtml } from '../vendor/bookmarks/src/public-content.js';
import { noteArticleHtml } from '../vendor/notes/src/public-content.js';
import { formatContentDates } from './display-date.mjs';

const cardHead = html => html.replace(/^<article class="[^"]*">/, '<article class="legacy-card">')
  .replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/, '<h2$1>$2</h2>');
export function bookmarkCard(record, categories, related='', reading=true){
  return cardHead(bookmarkArticleHtml(record,categories,related,'',false,{showReading:reading}));
}
export function noteCard(record,origin,bookmark=''){
  return cardHead(noteArticleHtml(record,origin,bookmark));
}
export function relatedNote(record,origin){
  return formatContentDates(noteArticleHtml(record,origin,'',{asReference:true}),record.published_at||record.created_at);
}
export function pianoPlayback(html){
  return html.replace(/<figure class="my-6 flex justify-center"><a class="aspect-video w-full max-w-sm" href="(https:\/\/media\.christorng\.idv\.tw\/piano\/video\/three-hands-piano\.mp4)">觀看影片：<\/a><\/figure>/,
      '<figure><video src="$1" controls preload="none" playsinline aria-label="三手聯彈輕鬆有趣小曲"></video><figcaption><a href="$1">另開影片</a></figcaption></figure>');
}
