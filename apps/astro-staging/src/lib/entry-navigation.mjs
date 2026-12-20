const lists=Object.freeze({
  blogs:{href:'/blogs/',title:'文章列表'},
  notes:{href:'/notes/',title:'隨筆列表'},
  bookmarks:{href:'/bookmarks/',title:'書籤列表'},
});

// Input is the canonical chronology for each channel, never the referring
// screen's mixed, searched, tagged, or paginated list.
export function sectionNavigation(orderedRows,current) {
  if(!Object.hasOwn(lists,current?.kind))return {};
  const {kind,slug}=current;
  const list=lists[kind], sameKind=orderedRows.filter(row=>row.kind===kind);
  const pos=sameKind.findIndex(row=>row.slug===slug);
  const link=row=>row?{href:list.href+row.slug+'/',title:row.title}:undefined;
  return {list,prev:pos>0?link(sameKind[pos-1]):undefined,next:pos>=0?link(sameKind[pos+1]):undefined};
}
