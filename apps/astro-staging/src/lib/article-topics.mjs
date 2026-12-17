// Canonical public article/note taxonomy; Kit preferences are not content tags.
import { tagDefinitions } from '../../../../data/tagDefinitions.ts';

export const topicNames=Object.freeze(Object.fromEntries([...tagDefinitions].sort((a,b)=>Number(b.id==='ai')-Number(a.id==='ai')).map(({id,displayName})=>[id,displayName])));
export const topicAliases=new Map(tagDefinitions.map(({id,displayName})=>[displayName,id]));
const identifiers=new Map(tagDefinitions.flatMap(({id,displayName})=>[[id.toLowerCase(),id],[displayName.toLowerCase(),id]]));
export const articleTopicId=value=>typeof value==='string'?identifiers.get(value.trim().toLowerCase())??null:null;
export const articleTopicIds=values=>[...new Set((Array.isArray(values)?values:[]).map(articleTopicId).filter(Boolean))];
export const publicTopicNames=values=>articleTopicIds(values).map(id=>topicNames[id]);
// English is a public classification, not currently a dedicated Kit choice.
export const newsletterTopicNames=['全部文章',...tagDefinitions.filter(t=>t.id!=='english').map(t=>t.displayName)];
