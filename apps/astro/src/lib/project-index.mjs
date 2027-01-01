const sortLabels={
  newest:'最後更新：新到舊',
  oldest:'最後更新：舊到新',
  'name-asc':'名稱：A 到 Z',
  'name-desc':'名稱：Z 到 A',
};
const collator=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'});
const safeLink=x=>{
  if(!x)return null;
  try{const u=new URL(x);return u.protocol==='https:'?u.href:null}catch{return null;}
};
const parseDate=x=>x && Number.isFinite(Date.parse(x)) ? x:null;
export function makeProjectIndex(categories,dates){
  const byName=new Map(Object.entries(dates).map(([key,value])=>[key.toLowerCase(),parseDate(value)]));
  return categories.flatMap(group=>group.projects.map(p=>{
    const repoName=p.href?.match(/^https:\/\/github\.com\/ChrisTorng\/([^/?#]+)/i)?.[1]||'';
    return {title:p.title,description:p.description,href:safeLink(p.href),demoHref:safeLink(p.demoHref),imgSrc:typeof p.imgSrc==='string'&&/^\/project-images\/[a-z0-9-]{1,100}\.webp$/.test(p.imgSrc)?p.imgSrc:safeLink(p.imgSrc),
      archived:p.archived===true,relatedHref:safeLink(p.relatedHref),relatedLabel:p.relatedLabel,category:group.title,updatedAt:byName.get(repoName.toLowerCase())||null};
  }));
}
export function findProjects(projects,params){
  const categories=[...new Set(projects.map(p=>p.category))];
  const input=(params.get('q')||'').trim().slice(0,120);
  const terms=input.normalize('NFKC').toLocaleLowerCase('zh-TW').split(/\s+/).filter(Boolean);
  const selected=params.get('category')||'';
  const category=categories.includes(selected)?selected:'';
  const requested=params.get('sort')||'newest';
  const sort=Object.hasOwn(sortLabels,requested)?requested:'newest';
  const filtered=projects.filter(p=>!category||p.category===category).filter(p=>{
    const text=[p.title,p.description,p.category,p.href].join(' ').normalize('NFKC').toLocaleLowerCase('zh-TW');
    return terms.every(x=>text.includes(x));
  });
  const visible=filtered.sort((a,b)=>{
    const name=collator.compare(a.title,b.title)||collator.compare(a.href||'',b.href||'');
    if(sort==='name-asc')return name;
    if(sort==='name-desc')return -name;
    if(!a.updatedAt!==!b.updatedAt)return a.updatedAt?-1:1;
    const difference=(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0);
    return (sort==='oldest'?-difference:difference)||name;
  });
  return {input,category,sort,sortLabels,categories,total:projects.length,visible,active:visible.filter(p=>!p.archived),archived:visible.filter(p=>p.archived)};
}
