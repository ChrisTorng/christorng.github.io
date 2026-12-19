// Adapt the trusted, published-only legacy content fragment to the Astro shell.
// Keep the existing single-record lookup, alias resolution, related entries and
// reading summary. Never forward browser credentials or the old page shell.
export async function liveDetail(response,kind){
 if(!['notes','bookmarks'].includes(kind)||!/^text\/html\b/i.test(response.headers.get('content-type')||''))throw Error('Invalid detail response');
 const raw=await response.text();
 if(raw.length>2_000_000)throw Error('Oversized detail');
 const start='<!--astro-live-detail-start-->',end='<!--astro-live-detail-end-->';
 if(raw.includes(start)||raw.includes(end))throw Error('Unexpected marker');
 let matches=0;
 const marked=await new HTMLRewriter().on('#notes-content',{element(el){matches++;el.prepend(start,{html:true});el.append(end,{html:true});}}).transform(new Response(raw,{headers:{'Content-Type':'text/html; charset=utf-8'}})).text();
 const a=marked.indexOf(start),b=marked.indexOf(end);
 if(matches!==1||a<0||b<=a)throw Error('Missing detail content');
 const html=marked.slice(a+start.length,b);
 if(!html.includes('data-blog-entry')||!html.includes('data-kind="'+kind+'"'))throw Error('Missing public entry');
 const title=(raw.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]||'').replace(/\s*\|\s*ChrisTorng 學習天地\s*$/,'').replace(/&(?:amp|lt|gt|quot|#39|#x27|apos);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&#x27;':"'",'&apos;':"'"})[x]);
 if(!title)throw Error('Missing public title');
 return {title,html};
}
