import assert from 'node:assert/strict';
export const stage=Object.freeze({
  worker:'blog-astro-staging',
  hostname:'blog-staging.christorng.idv.tw',
  accessIssuer:'https://christorng.cloudflareaccess.com',
  notesId:'b0610280-a9cf-41f2-bf57-3da7ef7b5a88',
  bookmarksId:'92d844ca-c535-47fd-8cd6-c0ea7802d09c',
});
export function assertStageBoundary({application,policy,subdomain,domains,owner}){
  assert.equal(application?.domain,stage.hostname);
  assert.equal(application?.type,'self_hosted');
  assert.ok(application?.aud);
  assert.equal(policy?.length,1);
  assert.equal(policy[0].decision,'allow');
  assert.equal(policy[0].include?.length,1);
  assert.equal(policy[0].include[0]?.email?.email?.toLowerCase(),owner?.toLowerCase());
  assert.equal(subdomain?.enabled,false);
  assert.equal(subdomain?.previews_enabled,false);
  const bound=domains.filter(r=>r.service===stage.worker);
  assert.equal(bound.length,1,'Staging Worker must not be attached to additional domains');
  assert.equal(bound[0].hostname,stage.hostname);
  assert.equal(bound[0].enabled,true);
  assert.equal(bound[0].previews_enabled,false);
}
export function exactBindings(aud,owner,domain){
  assert.equal(domain,stage.hostname);
  return [
    {type:'assets',name:'ASSETS'},
    {type:'d1',name:'NOTES_STAGE',id:stage.notesId},
    {type:'d1',name:'BOOKMARKS_STAGE',id:stage.bookmarksId},
    {type:'plain_text',name:'ACCESS_AUD',text:aud},
    {type:'plain_text',name:'ACCESS_TEAM_DOMAIN',text:stage.accessIssuer},
    {type:'plain_text',name:'ACCESS_ALLOWED_EMAIL',text:owner},
  ];
}
