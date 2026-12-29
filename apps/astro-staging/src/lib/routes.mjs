import { restoredEmailLinks } from './original-links.mjs';
export const pageSize = 20;
export const recommendedBookmarkFeedPath = '/bookmarks/recommended/feed.xml';
export const recommendedBookmarkFeedLabel = '推薦書籤 RSS';
export const infoPages = new Map([['about','關於'],['about/public-piano','公共鋼琴彈奏']]);
import { topicAliases as aliases, articleTopicIds, publicTopicNames, topicNames } from './article-topics.mjs';
const tagSyntax = /^[a-z0-9-]{1,80}$/;
export const tagId = value => {
  const result = aliases.get(value) ?? value;
  return result && tagSyntax.test(result) ? result : null;
};
export const headers = { 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store' };
export function route(url) {
  let path;
  try { path = decodeURI(url.pathname).replace(/\/$/, '') || '/'; }
  catch { return { status: 400 }; }
  if (path==='/draft') return {redirect:'/drafts/'};
  if (/^\/(drafts?|notes\/(editor|api\/admin)|bookmarks\/(admin|api))(?:\/|$)/.test(path)) return {status:403};
  if (path==='/blog' || path.startsWith('/blog/')) return {oldArticle:path};
  if (infoPages.has(path.slice(1))) return {info:path.slice(1)};
  if (path==='/tags') return {redirect:'/' + url.search};
  if (path==='/articles-index.json') return {index:true,kind:'blogs'};
  if (/^\/(?:(?:notes|bookmarks)\/)?sitemap\.xml$/.test(path)) return {sitemap:true,kind:path.split('/')[1].replace('sitemap.xml','')};
  const view = /^\/(notes|bookmarks)\/view$/.exec(path);
  if (view) return {oldId:url.searchParams.get('id') || '',kind:view[1]};
  if (path===recommendedBookmarkFeedPath) {
    if (url.pathname!==path || url.search) return {redirect:recommendedBookmarkFeedPath};
    return {feed:true,kind:'bookmarks',recommended:true};
  }
  const oldFeed = /^\/(notes(?:\/all)?|bookmarks)\/feed\.xml$/.exec(path);
  if (oldFeed) {
    const tag = url.searchParams.get('tag');
    if (tag && !tagId(tag)) return {status:404};
    const prefix = oldFeed[1]==='notes/all' ? '' : '/'+oldFeed[1];
    if (oldFeed[1]==='notes/all' || url.searchParams.has('tag'))
      return {redirect:prefix + (tag ? '/tags/'+tagId(tag) : '') + '/feed.xml'};
  }
  const oldAlias=/^\/tags\/([^/]+)\/feed\.xml$/.exec(path);
  if (oldAlias && aliases.has(oldAlias[1])) return {redirect:(oldAlias[1]==='AI'?'':'/blogs')+'/tags/'+aliases.get(oldAlias[1])+'/feed.xml'};
  // Older note and bookmark lists linked categories through a query string.
  if ((path==='/notes'||path==='/bookmarks') && url.searchParams.has('tag')) {
    const raw=url.searchParams.get('tag');
    if(raw && !tagId(raw))return {status:404};
    const search=new URLSearchParams(url.searchParams);
    search.delete('tag');
    const q=search.toString();
    return {redirect:path+'/'+(raw?'tags/'+tagId(raw)+'/':'')+(q?'?'+q:'')};
  }
  const feed=/^\/(?:(blogs|notes|bookmarks)\/)?(?:tags\/([a-z0-9-]+)\/)?feed\.xml$/.exec(path);
  if (feed) return {feed:true,kind:feed[1],tag:feed[2]};
  const list=/^\/(?:(blogs|notes|bookmarks)(?:\/|$))?(?:tags\/([a-z0-9-]+)(?:\/|$))?(?:page\/([1-9][0-9]*))?$/.exec(path);
  if (list) return {kind:list[1],tag:list[2],page:Number(list[3] || url.searchParams.get('page') || 1)};
  const detail=/^\/(blogs|notes|bookmarks)\/([a-z0-9-]+)$/.exec(path);
  if (detail) return {kind:detail[1],slug:detail[2]};
  return {status:404};
}
export const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
// Feed readers frequently ignore flexbox and CSS max-width on a parent.
export function rssArticleImages(html) {
  return html.replace(/<p style="max-width:([1-9]\d{0,3})px(?:;flex:0 1 \d+px)?">(\s*<a\b[^>]*>\s*)(<img\b[^>]*>)(\s*<\/a>\s*<\/p>)/gi,
    (_all,w,link,img,end)=>{
      const width=Math.min(Number(w),800);
      const tag=img.replace(/\s(?:width|style|srcset|sizes|loading|decoding)="[^"]*"/gi,'');
      return '<p>'+link+tag.replace(/\s*\/?>$/, ' width="'+width+'" style="width:'+width+'px;max-width:100%;height:auto;" />')+end;
    });
}
export function rss(items, origin, feedPath, label) {
  const sectionPath=feedPath===recommendedBookmarkFeedPath?'/bookmarks/':feedPath.slice(0,-'feed.xml'.length);
  const siteName='ChrisTorng 學習天地';
  return '<?xml version="1.0" encoding="utf-8"?>'
    + '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>' + esc(label)
    + esc(' | '+siteName) + '</title><link>' + esc(origin+sectionPath) + '</link><description>' + esc(siteName+'：'+label) + '</description><atom:link href="' + esc(origin+feedPath) + '" rel="self" type="application/rss+xml"/>'
    + items.filter(i=>i.kind!=='blogs'||i.draft!==true).map(i=>{
      // RSS clients do not all have the item URL as their HTML base.
      const categories=i.kind==='bookmarks'?i.tags:publicTopicNames(i.tags);
      const ids=i.kind==='blogs'?articleTopicIds(i.tags):[];
      // The content body carries readable linked hashtags for clients (e.g. Outlook)
      // that do not map RSS category metadata into their own Categories column.
      const visibleTags=ids.length?'<p>'+ids.map(id=>'<a href="'+esc(origin+'/blogs/tags/'+id+'/')+'">#'+esc(topicNames[id])+'</a>').join(' ')+'</p>':'';
      const itemUrl=origin+'/'+i.kind+'/'+i.slug+'/';
      const heading=i.kind==='blogs'
        ? '<h1>'+esc(i.title)+'</h1><p><a href="'+esc(itemUrl)+'">完整媒體及互動線上網頁</a></p>'
        : '';
      const footer='<p><a href="'+esc(itemUrl)+'">在網站閱讀本文並留言</a></p>';
      const raw=String(i.body||i.summary||'').replace(footer,'');
      const body=esc(restoredEmailLinks(heading+visibleTags+(i.kind==='blogs'?rssArticleImages(raw):raw)+footer).replace(/\b(href|src)="\/(?![\/\\])/g,(_all,attr)=>attr+'="'+origin+'/'));
      return '<item><title>'+esc(i.title)+'</title><link>'+esc(itemUrl)+'</link><guid isPermaLink="'+!!i.permalink+'">'
      +esc(i.guid)+'</guid><pubDate>'+new Date(i.date).toUTCString()+'</pubDate><description>'+esc(i.summary||i.body||'')+'</description><content:encoded>'+body+'</content:encoded>'
      +(categories||[]).map(t=>'<category>'+esc(t)+'</category>').join('')+'</item>';
    }).join('')+'</channel></rss>';
}
