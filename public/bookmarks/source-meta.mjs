// Render only the source domain and first path segment, without exposing query strings.
export function sourceInfo(value) {
 try {
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol))return null;
  const segment=url.pathname.split('/').filter(Boolean)[0]||'';
  let readable=segment;
  try{readable=decodeURIComponent(segment);}catch{}
  return {
   host:url.hostname,
   label:url.hostname+(readable?'/'+readable:''),
   icon:'https://www.google.com/s2/favicons?domain='+encodeURIComponent(url.hostname)+'&sz=32'
  };
 }catch{return null;}
}
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sourceBadge(value) {
 const source=sourceInfo(value);
 if(!source)return '';
 return '<span class="bookmark-site" title="'+escapeHtml(source.label)+'">'+
  '<img src="'+escapeHtml(source.icon)+'" width="16" height="16" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+
  '<span class="site-label">'+escapeHtml(source.label)+'</span></span>';
}

// Secondary links immediately follow the original/source badge, even in the quick review.
export function secondarySourceLinks(item) {
 const safe=value=>{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}};
 const original=safe(item.url),alternate=safe(item.preferred_url||item.redirect_url);
 const seen=new Set([original?.href]);
 const line=(u,label)=>'<div class="bookmark-secondary-source"><a href="'+escapeHtml(u.href)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(label)+' ↗</a></div>';
 const lines=[];
 if(alternate&&!seen.has(alternate.href)){
   seen.add(alternate.href);
   const host=alternate.hostname;
   const fallback=host==='web.archive.org'?'Web Archive':/^(?:www\.)?archive\.(?:is|today|ph|fo|li|md|vn)$/.test(host)?'Archive.today':host;
   lines.push(line(alternate,'替代網址：'+(item.redirect_title?.trim()||fallback)));
 }
 for(const ref of item.references||[]){
   const u=safe(ref.url);if(!u||seen.has(u.href))continue;
   seen.add(u.href);
   const title=ref.title?.trim()||u.hostname;
   const label=ref.kind==='hacker-news'?(title==='Hacker News 留言'||title===u.hostname?'Hacker News 留言':'Hacker News 留言：'+title):title;
   lines.push(line(u,label));
 }
 return lines.join('');
}
