/** Render only the published snapshot with the pinned public renderer. No fetches. */
import {readFileSync} from 'node:fs';
import {bookmarkArticleHtml} from '../src/vendor/bookmarks/src/public-content.js';

const {rows,categories}=JSON.parse(readFileSync(0,'utf8'));
const url=value=>{
  try{
    const u=new URL(value);
    return (['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)?u.href:'';
  }catch{return '';}
};
const rendered=Object.create(null);
for(const row of rows){
  if(![3,4].includes(row.status)||!/^[a-z0-9-]{1,100}$/.test(row.slug))continue;
  const item={
    slug:row.slug,status:row.status,status_at:row.status_at,published_at:row.published_at,created_at:row.created_at,
    url:url(row.url),redirect_url:url(row.redirect_url),preferred_url:url(row.preferred_url),image_url:url(row.image_url),
    title:row.title_zh||row.title||row.slug,title_original:row.title_original,redirect_title:row.redirect_title,summary:row.summary,tags:row.tags,
    references:(row.references||[]).map(r=>({url:url(r.url),title:r.title,kind:r.kind})).filter(r=>r.url),
    reading_summary:row.reading_summary,
  };
  rendered[row.slug]=bookmarkArticleHtml(item,categories,row.related_notes_html||'','',false);
}
process.stdout.write(JSON.stringify(rendered));
