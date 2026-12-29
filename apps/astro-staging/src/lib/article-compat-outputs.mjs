import {compatibilityImageUrl} from './article-images.mjs';
import manifest from '../../../../data/responsive-images.json' with {type:'json'};

const imageToken = /<!--[^]*?(?:-->|$)|<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const attrs = /\s+([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g;
const decode = value => (value??'').replace(/&(?:amp|quot|apos|#39|lt|gt);/g, s=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>'})[s]);
const escape = v => v.replace(/[&<>"]/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[s]);

function adaptImages(html, feed, registry, onResolved = ()=>{}) {
  return html.replace(imageToken, tag=>{
    if(tag.startsWith('<!--'))return tag;
    const parsed=[...tag.matchAll(attrs)];
    const srcs=parsed.filter(a=>a[1].toLowerCase()==='src');
    if(srcs.length!==1)return tag;
    const src=decode(srcs[0][2]??srcs[0][3]??srcs[0][4]);
    const rendition=compatibilityImageUrl(src,registry);
    const denied=new Set(['data-compat-src',...(rendition&&feed?['srcset','sizes']:[])]);
    let clean=tag.replace(attrs,(raw,key)=>denied.has(key.toLowerCase())?'':raw);
    if(!rendition)return clean;
    onResolved();
    if(feed)return clean.replace(attrs,(raw,key)=>key.toLowerCase()==='src'?(' src="'+escape(rendition)+'"'):raw);
    return clean.replace(/(\s*\/?>)$/,' data-compat-src="'+escape(rendition)+'"$1');
  });
}

export function articleDetailsCompatibility(html, registry=manifest) {
  return adaptImages(html,false,registry);
}

// A bounded pixel width survives clients that drop the outer flex style.
// The original full-size image link is untouched.
function boundedFeedImages(html,registry) {
  return html.replace(/<p style="max-width:([1-9]\d{0,3})px(?:;flex:0 1 \d+px)?">(\s*<a\b[^>]*>\s*)(<img\b[^>]*>)(\s*<\/a>\s*<\/p>)/gi,
    (_all,w,link,img,end)=>{
      const width=Math.min(Number(w),800);
      const src=img.match(/\bsrc="([^"]+)"/i)?.[1];
      const small=compatibilityImageUrl(decode(src),registry,width);
      const tag=img.replace(/\s(?:width|height|style|srcset|sizes|loading|decoding)="[^"]*"/gi,'')
        .replace(/\bsrc="[^"]+"/i,raw=>small?'src="'+escape(small)+'"':raw);
      return '<p>'+link+tag.replace(/\s*\/?>$/, ' width="'+width+'" style="width:'+width+'px;max-width:100%;height:auto;" />')+end;
    });
}
export function articleRssCompatibility(html, registry=manifest) {
  // HTML readers can select a picture's AVIF srcset instead of the img fallback.
  // Remove its source elements only when this exact picture has an audited rendition.
  html=boundedFeedImages(html,registry);
  const pictureToken=/<picture\b[^>]*>[^]*?<\/picture\s*>/gi;
  let output='', previous=0;
  for(const match of html.matchAll(pictureToken)){
    output+=adaptImages(html.slice(previous,match.index),true,registry);
    let resolved=false;
    const adapted=adaptImages(match[0],true,registry,()=>{resolved=true;});
    output+=resolved?adapted.replace(/<source\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi,''):adapted;
    previous=match.index+match[0].length;
  }
  return output+adaptImages(html.slice(previous),true,registry);
}
