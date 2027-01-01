const kinds=['mixed','blogs','notes','bookmarks'];

export function buildCategoryCounts(rows) {
  const all=Object.fromEntries(kinds.map(kind=>[kind,Object.create(null)]));
  for (const item of rows) {
    if (!['blogs','notes','bookmarks'].includes(item.kind)) continue;
    for (const tag of new Set(item.tags||[])) {
      all[item.kind][tag]=(all[item.kind][tag]||0)+1;
      if(item.kind!=='bookmarks')all.mixed[tag]=(all.mixed[tag]||0)+1;
    }
  }
  return all;
}

/** Build-time totals plus the already-loaded published staging overlay. */
export function categoryCountsFor(baseline, edited, kind='mixed') {
  const out=new Map(Object.entries(baseline[kind]));
  const delta=buildCategoryCounts(edited)[kind];
  for(const [tag,count] of Object.entries(delta))out.set(tag,(out.get(tag)||0)+count);
  return out;
}
