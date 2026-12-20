import {mkdir,readFile,writeFile,rm,copyFile} from 'node:fs/promises';
import {bookmarkCard,noteCard,relatedNote} from '../src/lib/public-presentation.mjs';
import {buildCategoryCounts} from '../src/lib/category-counts.mjs';
import {orderBookmarks} from '../src/lib/bookmark-filters.mjs';
const root=new URL('../public/catalog/',import.meta.url);
const load=async name=>JSON.parse(await readFile(new URL(name+'.json',root),'utf8'));
const [bookmarks,notes,tags,index]=await Promise.all(['api-bookmarks','api-notes','api-bookmark-tags','index'].map(load));
const dest=new URL('presentation/',root);
await rm(dest,{recursive:true,force:true});
const ids=new Map(bookmarks.filter(b=>b.status===3||b.status===4).map(x=>[x.id,x]));
const published=notes.filter(n=>n.status==='published');
const noteIds=new Map(published.map(n=>[n.id,n]));
// Relative paths preserve stage links in a known, already sanitized renderer.
// Only substitute the fixed fake origin in rendered href/src attributes.
const marker='https://snapshot-origin.invalid';
const relative=html=>html.replace(/\b(href|src)="https:\/\/snapshot-origin\.invalid\//g,'$1="/');
const relByBookmark=new Map();
for(const n of published)if(n.bookmark_id){
  const prior=relByBookmark.get(n.bookmark_id)||'';
  relByBookmark.set(n.bookmark_id,prior+relatedNote(n,marker));
}
const put=async (kind,slug,html,homeHtml)=>{
  if(!/^[a-z0-9-]{1,150}$/.test(slug))throw Error('Invalid published card key');
  const folder=new URL(kind+'/',dest);
  await mkdir(folder,{recursive:true});
  await writeFile(new URL(slug+'.json',folder),JSON.stringify({html:relative(html),...(homeHtml?{homeHtml:relative(homeHtml)}:{})}));
};
const firstPage=new Set(orderBookmarks(index.filter(x=>x.kind==='bookmarks'),{sort:'new'}).slice(0,20).map(x=>x.slug));
const firstPageCards={};
let count=0;
for(const row of index){
  if(row.kind==='notes'){
    const note=noteIds.get(row.id);
    if(!note)continue;
    const linked=ids.get(note.bookmark_id);
    const embed=linked?bookmarkCard(linked,tags,'',false):'';
    await put('notes',row.slug,noteCard(note,marker,embed),noteCard(note,marker,embed,true));
    count++;
  }
  if(row.kind==='bookmarks'){
    const bm=ids.get(row.id);
    if(!bm?.url)continue;
    const html=bookmarkCard(bm,tags,relByBookmark.get(bm.id)||'');
    if(firstPage.has(row.slug))firstPageCards[row.slug]={html:relative(html)};
    await put('bookmarks',row.slug,html);
    count++;
  }
}
await writeFile(new URL('bookmark-first-page.json',dest),JSON.stringify(firstPageCards));
console.log('Prepared',count,'published archive cards from the offline snapshot.');

// Same favicon and touch icon as the published site. Only the known repo files.
for(const rel of ['static/favicons/favicon.ico','static/images/logo.png']){
  const target=new URL('../public/'+rel,import.meta.url);
  await mkdir(new URL('.',target),{recursive:true});
  await copyFile(new URL('../../../public/'+rel,import.meta.url),target);
}
// Original KBar index: published articles only, with a local input/result dialog.
const search=index.filter(row=>row.kind==='blogs'&&/^[a-z0-9-]{1,150}$/.test(row.slug))
 .map(({slug,title,date,summary,tags})=>({slug,title,date,summary,tags}));
await writeFile(new URL('../public/search.json',import.meta.url),JSON.stringify(search));

await writeFile(new URL('category-counts.json',root),JSON.stringify(buildCategoryCounts(index)));
