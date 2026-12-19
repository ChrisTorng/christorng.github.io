import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stage,assertStageBoundary,exactBindings} from '../scripts/staging-target.mjs';
const config=()=>({
 owner:'owner@example.invalid',
 application:{domain:stage.hostname,aud:'aud',type:'self_hosted'},
 policy:[{decision:'allow',include:[{email:{email:'owner@example.invalid'}}]}],
 subdomain:{enabled:false,previews_enabled:false},
 domains:[{service:stage.worker,hostname:stage.hostname,enabled:true,previews_enabled:false}],
});
test('accept only the owner-protected staging Worker',()=>{
 assert.doesNotThrow(()=>assertStageBoundary(config()));
 for (const change of [
  c=>{c.application.domain='christorng.idv.tw'},
  c=>{c.policy[0].include.push({everyone:{}})},
  c=>{c.subdomain.previews_enabled=true},
  c=>{c.domains.push({...c.domains[0],hostname:'christorng.idv.tw'})},
  c=>{c.domains[0].previews_enabled=true},
 ]){const c=config();change(c);assert.throws(()=>assertStageBoundary(c));}
 assert.throws(()=>exactBindings('aud','owner@example.invalid','christorng.idv.tw'));
 assert.deepEqual(exactBindings('aud','owner@example.invalid',stage.hostname).filter(b=>b.type==='d1').map(b=>b.name),['NOTES_STAGE','BOOKMARKS_STAGE']);
});
