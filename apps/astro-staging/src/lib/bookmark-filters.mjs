// Exact filters use minute-level Taiwan time without disclosing per-item clocks.
const datePattern=/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?$/;
export function bookmarkBound(value) {
 const m=datePattern.exec(String(value??'').trim());
 if(!m)return null;
 const day=[m[1],m[3].padStart(2,'0'),m[4].padStart(2,'0')].join('-');
 const date=new Date(day+'T00:00:00Z');
 if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==day)return null;
 if(m[5]===undefined)return {day,time:'',value:day};
 if(+m[5]>23||+m[6]>59)return null;
 const time=m[5].padStart(2,'0')+':'+m[6];
 return {day,time,value:day+'T'+time};
}
export function bookmarkWindow(from,to) {
 const a=bookmarkBound(from), b=bookmarkBound(to);
 const utc=(part,upper=false)=>{
  if(!part)return '';
  const base=Date.parse(part.day+'T'+(part.time||'00:00')+':00+08:00');
  return new Date(base+(upper&&!part.time?86400000:0)).toISOString();
 };
 const start=utc(a),end=utc(b,true);
 const explicit=[from,to].some(x=>/[T:]/.test(String(x??'')));
 return {start,end,timed:Boolean(a?.time||b?.time),invalid:explicit&&(Boolean(from&&!a||to&&!b)||Boolean(start&&end&&start>=end))};
}

const sorts = ['new','old','recommended','title'];
export function bookmarkFilters(query){
  const sort=query.get('sort');
  return {sort:sorts.includes(sort)?sort:'new',from:bookmarkBound(query.get('from'))?.value||'',to:bookmarkBound(query.get('to'))?.value||'',recommended:query.get('recommended')==='1'?'1':''};
}
export function orderBookmarks(items,options){
  const day=x=>x.publicDay||x.date?.slice(0,10)||'';
  const {start,end,timed,invalid}=bookmarkWindow(options.from,options.to);
  if(invalid)return [];
  // Sealed/offline snapshots expose dates only; never infer exact timestamps from them.
  const actual=x=>typeof x.published_at==='string'&&x.published_at.includes('T')?Date.parse(x.published_at):NaN;
  const timestamp=x=>timed?actual(x):Date.parse(x.publicDay||x.date);
  return items.filter(x=>(!options.recommended||x.recommended)&&
    (timed?Number.isFinite(actual(x))&&(!start||actual(x)>=Date.parse(start))&&(!end||actual(x)<Date.parse(end)):
    (!options.from||day(x)>=options.from)&&(!options.to||day(x)<=options.to)))
    .sort((a,b)=>{
      const byId=(a.id||a.slug).localeCompare(b.id||b.slug);
      const byDate=timestamp(a)-timestamp(b);
      if(options.sort==='old')return byDate||byId;
      if(options.sort==='title')return a.title.localeCompare(b.title,'zh-Hant')||-byId;
      if(options.sort==='recommended'&&a.recommended!==b.recommended)return Number(!!b.recommended)-Number(!!a.recommended)||-byDate||-byId;
      return -byDate||-byId;
    });
}
