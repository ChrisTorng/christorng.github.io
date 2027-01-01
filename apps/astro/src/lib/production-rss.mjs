import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { publishedUpstream } from './production-upstream.mjs';
import { recommendedBookmarkFeedLabel, recommendedBookmarkFeedPath, rss } from './routes.mjs';
import { articleTopicIds } from './article-topics.mjs';
import { releaseTarget } from './release-target.mjs';

const origin=releaseTarget('production').origin;
const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false,trimValues:false});
const values=x=>x==null?[]:Array.isArray(x)?x:[x];
const scalar=x=>typeof x==='string'?x:typeof x?.['#text']==='string'?x['#text']:'';
const kinds=['notes','bookmarks'];

export function parsePublicFeed(xml,kind,expectedTitle){
 if(!kinds.includes(kind)||typeof xml!=='string'||xml.length>4000000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)
   throw Error('Invalid published RSS payload');
 const channel=parser.parse(xml).rss?.channel;
 if(!channel||Array.isArray(channel))throw Error('Missing RSS channel');
 if(expectedTitle&&scalar(channel.title)!==expectedTitle)throw Error('Unexpected published RSS scope');
 const items=values(channel.item);
 if(items.length>100)throw Error('Public RSS window exceeded');
 return items.map(i=>{
   const link=new URL(scalar(i.link));
   const slug=link.pathname.match(new RegExp('^/'+kind+'/([a-z0-9-]{1,150})/$'))?.[1];
   const guid=scalar(i.guid),date=scalar(i.pubDate);
   if(link.origin!==origin||!slug||link.search||link.hash||!guid||!Number.isFinite(Date.parse(date)))
     throw Error('Published RSS contains an unexpected item link or date');
   return {
     kind,slug,title:scalar(i.title),guid,permalink:i.guid?.['@_isPermaLink']!=='false',date,
     summary:scalar(i.description),body:scalar(i['content:encoded'])||scalar(i.description),
     tags:values(i.category).map(scalar).filter(Boolean),
   };
 });
}

// Articles are supplied by the verified static article catalog, never by a
// second full remote scan. Notes/bookmarks keep the exact production GUID/dates.
export async function productionRss(env,{kind,topic,label,articles=[],recommended=false}){
 if(!['','blogs',...kinds].includes(kind)||typeof label!=='string'||
    topic&&!/^[a-z0-9-]{1,80}$/.test(topic)||recommended&&(kind!=='bookmarks'||topic))throw Error('Invalid production RSS scope');
 const upstreamKind=kind==='blogs'?null:kind||'notes';
 const upstreamPath=recommended?recommendedBookmarkFeedPath:'/'+upstreamKind+'/feed.xml';
 const src=upstreamKind?await publishedUpstream(env,upstreamKind,upstreamPath,topic?{tag:topic}:{}):null;
 const rows=src?parsePublicFeed(await src.text(),upstreamKind,recommended?recommendedBookmarkFeedLabel+' | ChrisTorng 學習天地':undefined):[];
 if(kind===''||kind==='blogs')
   rows.push(...articles.filter(a=>a.kind==='blogs'&&a.draft!==true&&!a.archiveOnly&&(!topic||articleTopicIds(a.tags).includes(topic))));
 rows.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.slug.localeCompare(b.slug));
 const path=recommended?recommendedBookmarkFeedPath:'/'+[kind,topic?'tags/'+topic:null,'feed.xml'].filter(Boolean).join('/');
 return rss(rows.slice(0,kind==='blogs'?20:100),origin,path,recommended?recommendedBookmarkFeedLabel:label);
}
