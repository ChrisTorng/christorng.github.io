const root='christorng.idv.tw';
const worker='blog-astro-production';
const locked={
 '/notes/api*':'blog-notes',
 '/bookmarks/api*':'blog-bookmarks',
 '/bookmarks/math/v1/*':'blog-rss-math',
 '/notes/sitemap.xml*':'blog-notes',
 '/bookmarks/sitemap.xml*':'blog-bookmarks',
};
const move={
 '/notes/*':'blog-notes',
 '/bookmarks/*':'blog-bookmarks',
 '/notes/feed.xml*':'blog-notes',
 '/notes/all/feed.xml*':'blog-notes',
 '/bookmarks/feed.xml*':'blog-bookmarks',
};
const owner={
 '/notes/editor':'blog-notes',
 '/notes/editor/*':'blog-notes',
 '/bookmarks/admin':'blog-bookmarks',
 '/bookmarks/admin/*':'blog-bookmarks',
 '/bookmarks/admin.js*':'blog-bookmarks',
 '/bookmarks/admin.css*':'blog-bookmarks',
 '/bookmarks/admin-quick.js*':'blog-bookmarks',
 '/bookmarks/admin-quick.css*':'blog-bookmarks',
 '/bookmarks/admin-triage.js*':'blog-bookmarks',
 '/bookmarks/admin-triage.css*':'blog-bookmarks',
 '/bookmarks/redirect-options.mjs*':'blog-bookmarks',
 '/bookmarks/reference-editor.mjs*':'blog-bookmarks',
 '/bookmarks/source-meta.mjs*':'blog-bookmarks',
 '/notes/editor.js*':'blog-notes',
 '/notes/editor.css*':'blog-notes',
 '/notes/editor-state.js*':'blog-notes',
};
const draft=['/draft','/draft/*','/drafts','/drafts/*'];

export function planProductionRoutes(current){
 const apex=current.filter(r=>r.pattern?.startsWith(root+'/'));
 const branches=new Map(apex.map(r=>[r.pattern,r]));
 if(branches.size!==apex.length)throw Error('Duplicate apex route');
 const allowed=new Set([...Object.keys(locked),...Object.keys(move),...Object.keys(owner),...draft,'/*'].map(x=>root+x));
 if(apex.some(r=>!allowed.has(r.pattern)))throw Error('Unexpected current apex route');
 const read=(p)=>branches.get(root+p);
 for(const [p,s] of Object.entries({...locked,...move}))if(read(p)?.script!==s||!read(p)?.id)throw Error('Existing route changed: '+p);
 for(const [p,s] of Object.entries(owner))if(read(p)&&read(p).script!==s)throw Error('Owner route conflict: '+p);
 for(const p of draft)if(read(p)&&read(p).script!==worker)throw Error('Draft route conflict: '+p);
 if(read('/*'))throw Error('Apex wildcard already exists');
 const guard=[
  ...Object.entries(owner).filter(([p])=>!read(p)).map(([p,script])=>({pattern:root+p,script})),
  ...draft.filter(p=>!read(p)).map(p=>({pattern:root+p,script:worker})),
 ];
 return {
  guard,
  activate:[{pattern:root+'/*',script:worker},...Object.entries(move).map(([p,from])=>({id:read(p).id,pattern:root+p,from,script:worker}))],
  rollback:[...Object.entries(move).reverse().map(([p,script])=>({id:read(p).id,pattern:root+p,from:worker,script})),{deletePattern:root+'/*'}],
  preserveOnRollback:[...Object.keys(owner),...draft].map(p=>root+p)
 };
}
