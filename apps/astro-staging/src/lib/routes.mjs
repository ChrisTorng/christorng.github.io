const typed = /^(blogs|notes|bookmarks)$/;
const tags = new Set(['ai','future','music','english','personal']);
const aliases = new Map([['音樂','music'],['未來趨勢','future'],['個人','personal'],['AI','ai'],['English','english']]);
export const tagId = value => {
  const result = aliases.get(value) ?? value;
  return tags.has(result) ? result : null;
};
export const headers = { 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store' };
export function route(url) {
  let path;
  try { path = decodeURI(url.pathname).replace(/\/$/, '') || '/'; }
  catch { return { status: 400 }; }
  const oldFeed = /^\/(notes(?:\/all)?|bookmarks)\/feed\.xml$/.exec(path);
  if (oldFeed) {
    const tag = url.searchParams.get('tag');
    if (tag && !tagId(tag)) return { status: 404 };
    const prefix = oldFeed[1] === 'notes/all' ? '' : '/' + oldFeed[1];
    if (oldFeed[1] === 'notes/all' || url.searchParams.has('tag')) {
      return { redirect: prefix + (tag ? '/tags/' + tagId(tag) : '') + '/feed.xml' };
    }
  }
  // Construct a same-origin relative Location from the unmodified URL path.
  if (path === '/blog' || path.startsWith('/blog/')) {
    const suffix = url.pathname.slice(5);
    return { redirect: '/blogs' + (suffix || '/') + url.search };
  }
  const oldAlias = /^\/tags\/([^/]+)\/feed\.xml$/.exec(path);
  if (oldAlias && aliases.has(oldAlias[1]) && oldAlias[1] !== 'AI') {
    return { redirect: '/blogs/tags/' + aliases.get(oldAlias[1]) + '/feed.xml' };
  }
  if (/^\/(drafts?|notes\/(editor|api\/admin)|bookmarks\/(admin|api))(?:\/|$)/.test(path)) {
    return { status: 403 };
  }
  const feed = /^\/(?:(blogs|notes|bookmarks)\/)?(?:tags\/([a-z0-9-]+)\/)?feed\.xml$/.exec(path);
  if (feed) return feed[2] && !tagId(feed[2]) ? { status: 404 } : { feed: true, kind: feed[1], tag: feed[2] };
  const detail = /^\/(blogs|notes|bookmarks)\/([a-z0-9-]+)$/.exec(path);
  if (detail) return { kind: detail[1], slug: detail[2] };
  const list = /^\/(?:(blogs|notes|bookmarks)\/?)?(?:tags\/([a-z0-9-]+))?(?:\/?page\/([1-9][0-9]*))?$/.exec(path);
  if (list && (!list[2] || tagId(list[2])) && (!list[1] || typed.test(list[1]))) {
    return { kind: list[1], tag: list[2], page: Number(list[3] || url.searchParams.get('page') || 1) };
  }
  return { status: 404 };
}
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function rss(items, origin, feedPath, label) {
  const self = esc(origin + feedPath);
  const base = esc(origin);
  return '<?xml version="1.0" encoding="utf-8"?>'
    + '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>' + esc(label)
    + '</title><link>' + base + '/</link><description>合成測試資料</description><atom:link href="' + self + '" rel="self" type="application/rss+xml"/>'
    + items.map(i => '<item><title>' + esc(i.title) + '</title><link>' + base + '/' + i.kind + '/' + i.slug + '/</link><guid isPermaLink="false">'
      + esc(i.guid) + '</guid><pubDate>' + new Date(i.date).toUTCString() + '</pubDate><description>' + esc(i.body) + '</description></item>').join('')
    + '</channel></rss>';
}
