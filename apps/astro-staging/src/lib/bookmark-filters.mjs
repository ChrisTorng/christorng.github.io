const sorts = ['new','old','recommended','title'];
const dateField = /^\d{4}-\d{2}-\d{2}$/;
export function bookmarkFilters(query){
  const sort=query.get('sort');
  const from=query.get('from')||'';
  const to=query.get('to')||'';
  return {sort:sorts.includes(sort)?sort:'new',from:dateField.test(from)?from:'',to:dateField.test(to)?to:''};
}
export function orderBookmarks(items,options){
  const day=x=>x.publicDay||x.date?.slice(0,10)||'';
  const timestamp=x=>Date.parse(x.publicDay||x.date);
  return items.filter(x=>(!options.from||day(x)>=options.from)&&(!options.to||day(x)<=options.to))
    .sort((a,b)=>{
      const byId=(a.id||a.slug).localeCompare(b.id||b.slug);
      const byDate=timestamp(a)-timestamp(b);
      if(options.sort==='old')return byDate||byId;
      if(options.sort==='title')return a.title.localeCompare(b.title,'zh-Hant')||-byId;
      if(options.sort==='recommended'&&a.recommended!==b.recommended)return Number(!!b.recommended)-Number(!!a.recommended)||-byDate||-byId;
      return -byDate||-byId;
    });
}
