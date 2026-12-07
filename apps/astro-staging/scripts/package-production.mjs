import { readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

assert.equal(process.env.BLOG_RELEASE_TARGET,'production','Select the explicit production build target');
const root=path.resolve(process.argv[2]||'dist');
const client=path.join(root,'client'), server=path.join(root,'server'), catalog=path.join(client,'catalog');
const config=JSON.parse(await readFile(path.join(server,'wrangler.json'),'utf8'));
assert.equal(config.main,'entry.mjs');
const articleSample=(await readdir(path.join(client,'blogs'),{withFileTypes:true})).find(x=>x.isDirectory());
assert.ok(articleSample);
const sample=await readFile(path.join(client,'blogs',articleSample.name,'index.html'),'utf8');
assert.ok(sample.includes('https://christorng.idv.tw/blogs/'+articleSample.name+'/')&&!sample.includes('noindex,nofollow,noarchive'),
  'Not a production template');
const json=async(file)=>JSON.parse(await readFile(path.join(catalog,file),'utf8'));
const keep=new Set(['index.json','feed-bodies.json','projects.json','about.json','details','about']);
const articles=(await json('index.json')).filter(r=>r.kind==='blogs');
assert.ok(articles.length>=81);
await writeFile(path.join(catalog,'index.json'),JSON.stringify(articles));
const articleKeys=new Set(articles.map(a=>'blogs/'+a.slug));
const bodies=Object.fromEntries(Object.entries(await json('feed-bodies.json')).filter(([k])=>articleKeys.has(k)));
await writeFile(path.join(catalog,'feed-bodies.json'),JSON.stringify(bodies));
for(const x of await readdir(catalog))if(!keep.has(x))await rm(path.join(catalog,x),{recursive:true,force:true});
for(const x of await readdir(path.join(catalog,'details')))if(x!=='blogs')
  await rm(path.join(catalog,'details',x),{recursive:true,force:true});
for(const folder of ['_staging-admin','staging-copy','draft','drafts'])
 await rm(path.join(client,folder),{recursive:true,force:true});
await writeFile(path.join(client,'robots.txt'),'User-agent: *\nDisallow: /draft/\nDisallow: /drafts/\nDisallow: /notes/editor/\nDisallow: /bookmarks/admin/\nSitemap: https://christorng.idv.tw/sitemap.xml\n');
await writeFile(path.join(client,'_headers'),'/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n/_original-ui/*.mjs\n  Content-Type: text/javascript; charset=utf-8\n  ! Content-Disposition\n/_original-ui/*.js\n  Content-Type: text/javascript; charset=utf-8\n  ! Content-Disposition\n/blogs/:slug/\n  Content-Type: text/html; charset=utf-8\n  ! Content-Disposition\n/blogs/:slug/index.html\n  Content-Type: text/html; charset=utf-8\n  ! Content-Disposition\n');
await stat(path.join(server,'entry.mjs'));
const out={
  name:'blog-astro-production',main:'entry.mjs',compatibility_date:config.compatibility_date,
  compatibility_flags:(config.compatibility_flags??[]).filter(x=>x!=='global_fetch_strictly_public'),
  workers_dev:false,preview_urls:false,
  assets:{binding:'ASSETS',directory:'../client',run_worker_first:[
    '/draft','/draft/*','/drafts','/drafts/*','/_staging-admin/*','/_astro-production-cache/*','/staging-copy/*'
  ]},
  services:[
    {binding:'NOTES_LIVE',service:'blog-notes'},
    {binding:'BOOKMARKS_LIVE',service:'blog-bookmarks'},
    {binding:'RSS_MATH_LIVE',service:'blog-rss-math'},
  ],
};
assert.ok(!out.routes&&!out.d1_databases);
await writeFile(path.join(server,'wrangler.production.json'),JSON.stringify(out,null,2)+'\n');
await rm(path.join(server,'wrangler.json'));
console.log('Packaged unrouted production candidate:',articles.length,'public articles, service bindings only');
