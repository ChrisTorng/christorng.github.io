import {readdir,readFile,writeFile} from 'node:fs/promises';
import {articleDetailsCompatibility} from '../src/lib/article-compat-outputs.mjs';

export function articleCompatibilityBuild(){
  return {name:'article-compatibility-details',hooks:{'astro:build:start':async ()=>{
    const dir=new URL('../public/catalog/details/blogs/',import.meta.url);
    let names;
    try{names=await readdir(dir);}
    catch(error){if(error.code==='ENOENT')return;throw error;}
    for(const name of names){
      if(!/^[a-z0-9-]{1,130}\.json$/.test(name))continue;
      const file=new URL(name,dir);
      const row=JSON.parse(await readFile(file,'utf8'));
      if(typeof row.body!=='string')continue;
      const body=articleDetailsCompatibility(row.body);
      if(body!==row.body)await writeFile(file,JSON.stringify({...row,body}));
    }
  }}};
}
