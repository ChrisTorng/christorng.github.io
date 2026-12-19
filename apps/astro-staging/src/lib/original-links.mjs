export const contactAddress='contact@christorng.idv.tw';
const youtubeId=/^[A-Za-z0-9_-]{11}$/;
const escapeAttribute=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function contactLink(title,pathname){
  const canonical='https://christorng.idv.tw'+pathname.replace(/^\/blogs(?=\/)/,'/blog');
  const params=new URLSearchParams({subject:'回應「'+title+'」',body:'我看了「'+title+' ('+canonical+')」，想回應：'});
  return 'mailto:'+contactAddress+'?'+params.toString().replaceAll('+','%20');
}
export function emailFromSnapshot(hex){
  if(!/^(?:[a-f0-9]{2}){2,1600}$/i.test(hex))return null;
  const bytes=hex.match(/../g).map(x=>parseInt(x,16));
  let raw;
  try{raw=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes.slice(1).map(x=>x^bytes[0])));}catch{return null;}
  const m=/^(?:mailto:)?((?:contact|piano)@christorng\.idv\.tw)(?:\?([^\r\n]*))?$/i.exec(raw);
  if(!m)return null;
  const input=new URLSearchParams(m[2]||'');
  const safe=new URLSearchParams();
  for(const k of ['subject','body'])if(input.has(k))safe.set(k,input.get(k).slice(0,1600));
  return 'mailto:'+m[1].toLowerCase()+(safe.size?'?'+safe.toString().replaceAll('+','%20'):'');
}
export function youtubeEmbed(id,title='YouTube 影片'){
  if(!youtubeId.test(id))return '';
  return '<iframe class="original-youtube-frame" src="https://www.youtube.com/embed/'+id+'" title="'+escapeAttribute(title)+'" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
}
export function restoredEmailLinks(html){
  return html.replace(/\bhref=(["'])(?:(?:https:\/\/christorng\.idv\.tw)?\/cdn-cgi\/l\/email-protection)#([a-f0-9]+)\1/gi,
    (_all,q,hex)=>'href='+q+escapeAttribute(emailFromSnapshot(hex)||('mailto:'+contactAddress))+q);
}
export function restoredFragment(html,title){
  return withExternalLinks(restoredEmailLinks(html).replace(/<div class="my-6 aspect-video overflow-hidden rounded-lg">\s*<a href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})">在 YouTube 觀看：([^<]*)<\/a>\s*<\/div>/g,
    (_all,id)=>'<div class="original-youtube">'+youtubeEmbed(id,title)+'</div>')
    // Explicit YouTubeEmbed emitted by the safe MDX authoring renderer.
    .replace(/<p><a href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})" target="_blank" rel="noopener noreferrer">[^<]* ↗ YouTube<\/a><\/p>/g,
      (_all,id)=>'<div class="original-youtube">'+youtubeEmbed(id,title)+'</div>'));
}

// Mirror the old external-link handler in HTML so it also works with JS off.
export function withExternalLinks(html){
  return html.replace(/<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"'<>]+)\2([^>]*)>([\s\S]*?)<\/a>/gi,
    (raw,before,q,href,after,label)=>{
      let url;
      try{url=new URL(href);}catch{return raw;}
      if(['https://christorng.idv.tw','https://blog-staging.christorng.idv.tw'].includes(url.origin))return raw;
      const attrs=[before,after].map(x=>x.replace(/\s*\b(?:target|rel|data-external-link)=(["'])[^"']*\1/gi,'')).join(' ');
      const hasText=label.replace(/<[^>]*>/g,'').trim();
      const icon=hasText&&!/<(?:img|picture|svg|video|canvas)\b|data-external-link-icon/i.test(label)
        ? '<span class="external-link-icon" data-external-link-icon="true" aria-hidden="true"></span>' : '';
      return '<a'+(attrs.trim()?' '+attrs.trim():'')+' href='+q+href+q+' target="_blank" rel="noopener noreferrer" data-external-link="true">'+label+icon+'</a>';
    });
}
