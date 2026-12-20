import { bookmarkArticleHtml } from '../vendor/bookmarks/src/public-content.js';
import { noteArticleHtml } from '../vendor/notes/src/public-content.js';
import { formatContentDates } from './display-date.mjs';

// Only demote the generated bookmark heading. Authored Markdown h1s retain
// their own semantics, including headings inside notes without an embed.
export const embeddedBookmarkHeadings=html=>html.replace(/<h1( class="[^"]*\bbookmark-heading\b[^"]*")>([\s\S]*?)<\/h1>/g,'<h2$1>$2</h2>');
const cardHead=html=>embeddedBookmarkHeadings(html.replace(/^<article class="[^"]*">/, '<article class="legacy-card">'));
export function bookmarkCard(record, categories, related='',topLevel=true){
  return cardHead(bookmarkArticleHtml(record,categories,related,'',false,{showReading:false,layout:'list',entryMeta:topLevel}));
}
export function noteCard(record,origin,bookmark='',showKind=false){
  return cardHead(noteArticleHtml(record,origin,bookmark,{layout:'list',showKind}));
}
export function relatedNote(record,origin){
  return formatContentDates(noteArticleHtml(record,origin,'',{asReference:true}),record.published_at||record.created_at);
}
// Same paths and outline as components/PublicPianoRepertoire.tsx in the old site.
const starPath = 'M12 2.4 14.55 8.65 21.3 9.05 16.15 13.38 17.8 20.2 12 16.55 6.2 20.2 7.85 13.38 2.7 9.05 9.45 8.65 12 2.4Z';
const halfStarPath = 'M12 2.4 12 16.55 6.2 20.2 7.85 13.38 2.7 9.05 9.45 8.65 12 2.4Z';
function ratingStar(character) {
  const half = character === '⯨';
  return '<svg class="rating-star-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" data-star="'+(half?'half':'full')+'">'+
    (half ? '<path fill="currentColor" d="'+halfStarPath+'"/>' : '')+
    '<path fill="'+(half?'none':'currentColor')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="'+starPath+'"/></svg>';
}
export function pianoRatingStars(html) {
  // The migrated snapshot stores a glyph run inside this exact rating span.
  // Keep the outer numeric accessible label and all other content unchanged.
  return html.replace(/<span class="rating-star rating-star-source" aria-hidden="true">([★⯨]+)<\/span>/gu,
    (_all,stars)=>'<span class="rating-star" aria-hidden="true">'+Array.from(stars,ratingStar).join('')+'</span>');
}
export function pianoPlayback(html){
  return pianoRatingStars(html).replace(/<figure class="my-6 flex justify-center"><a class="aspect-video w-full max-w-sm" href="(https:\/\/media\.christorng\.idv\.tw\/piano\/video\/three-hands-piano\.mp4)">觀看影片：<\/a><\/figure>/,
      '<figure><video src="$1" controls preload="none" playsinline aria-label="三手聯彈輕鬆有趣小曲"></video><figcaption><a href="$1">另開影片</a></figcaption></figure>');
}
