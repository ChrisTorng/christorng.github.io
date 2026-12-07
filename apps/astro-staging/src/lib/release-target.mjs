const production='https://christorng.idv.tw';
const staging='https://blog-staging.christorng.idv.tw';

export function releaseTarget(value){
  switch(value ?? 'staging'){
    case 'staging': return {name:'staging',origin:staging,preview:true};
    case 'production': return {name:'production',origin:production,preview:false};
    default: throw new TypeError('Unknown blog release target');
  }
}

export function siteMetadata(target, path){
  const privatePage=!path||/^\/(?:drafts?|staging-copy)(?:\/|$)/.test(path);
  const url=!privatePage && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\')
    ? new URL(path,target.origin).href : null;
  return {
    canonical:url,
    socialImage:new URL('/static/images/logo.png',target.origin).href,
    robots:target.preview||privatePage?'noindex,nofollow,noarchive':undefined,
    publicIntegrations:!privatePage,
  };
}

// Ownership contract for the cutover gateway. Do not rewrite credentialed
// requests to the preview host or fall through to the former draft routes.
export function cutoverRoute(path){
  let clean;
  try{ clean=decodeURIComponent(path); }catch{return 'reject';}
  if(!clean.startsWith('/')||clean.startsWith('//')||/[\\\x00-\x20]/.test(clean)||clean.split('/').some(x=>x==='.'||x==='..'))return 'reject';
  if(/^\/(?:drafts?)(?:\/|$)/i.test(clean))return 'private-drafts';
  if(/^\/(?:_staging-admin|_astro-stage-cache|_astro-production-cache|staging-copy)(?:\/|$)/i.test(clean))return 'reject';
  if(/^\/notes\/(?:api|editor)(?:\/|$)/.test(clean))return 'notes-worker';
  if(/^\/bookmarks\/math\/v1(?:\/|$)/.test(clean))return 'rss-math-worker';
  if(/^\/bookmarks\/(?:admin|api)(?:\/|$)/.test(clean))return 'bookmarks-worker';
  // Legacy editor JS/CSS and helper modules are static origin assets, not public slugs.
  if(/^\/(?:notes\/editor(?:-state)?\.(?:js|css)|bookmarks\/(?:admin(?:-quick|-triage)?\.(?:js|css)|(?:redirect-options|reference-editor|source-meta)\.mjs))$/.test(clean))return 'existing-origin';
  if(/^\/(?:blog-assets|blog-media|notes-shell|bookmarks-shell|shared\/math-v1|static|_next)(?:\/|$)/.test(clean))return 'existing-origin';
  return 'astro';
}
