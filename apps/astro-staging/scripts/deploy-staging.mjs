/**
 * Deploy a locally verified Astro build to the existing protected staging Worker.
 * No zone, URI mapping, identity, or database mutation is made here.
 */
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {extname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {assertStageBoundary,exactBindings,stage} from './staging-target.mjs';

const account=process.env.CLOUDFLARE_ACCOUNT_ID || '';
const owner=process.env.BLOG_STAGING_OWNER || '';
const token=process.env.CLOUDFLARE_API_TOKEN;
assert.match(account,/^[a-f0-9]{32}$/,'Set the staging Cloudflare account');
assert.ok(owner.includes('@')&&token,'Set BLOG_STAGING_OWNER and a dedicated Cloudflare staging token');
const server=fileURLToPath(new URL('../dist/server/',import.meta.url));
const client=fileURLToPath(new URL('../dist/client/',import.meta.url));
const wrangler=JSON.parse(await readFile(join(server,'wrangler.json'),'utf8'));
await import('../tests/config-guard.mjs');
const zone='/accounts/'+account;
const target=zone+'/workers/scripts/'+stage.worker;
const api='https://api.cloudflare.com/client/v4';
async function request(path,method='GET',body,authorization=token){
  const headers={Authorization:'Bearer '+authorization};
  if(body&&!(body instanceof FormData)){
    headers['Content-Type']='application/json';body=JSON.stringify(body);
  }
  const r=await fetch(api+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(90000)});
  const json=await r.json();
  if(!r.ok||!json.success)throw Error(method+' '+path.split('?')[0]+': '+r.status+' '+JSON.stringify(json.errors));
  return json.result;
}
const list=await request(zone+'/access/apps');
const application=list.find(x=>x.domain===stage.hostname);
assert.ok(application?.id&&application?.aud,'Expected exact staging Access application');
const [policy,subdomain,domains]=await Promise.all([
  request(zone+'/access/apps/'+application.id+'/policies'),
  request(target+'/subdomain'),
  request(zone+'/workers/domains'),
]);
assertStageBoundary({application,policy,subdomain,domains,owner});
console.log('Verified owner-only staging Access and no alternative public Worker endpoint.');
if(process.argv.includes('--check-only'))process.exit(0);

async function files(dir){
  const rows=[];
  for(const entry of await readdir(dir,{withFileTypes:true})){
    assert.ok(entry.isFile()||entry.isDirectory(),'No special files in deploy output');
    const path=join(dir,entry.name);
    if(entry.isDirectory()){
      if(!entry.name.startsWith('.'))rows.push(...await files(path));
    }else rows.push(path);
  }
  return rows;
}
const types={
  '.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8',
  '.png':'image/png','.gif':'image/gif','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml',
  '.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf',
};
const records=new Map();
const manifest={};
for(const absolute of await files(client)){
  const path=relative(client,absolute).replaceAll('\\','/');
  if(path==='_headers'||path==='_redirects')continue;
  assert.doesNotMatch(path,/\.env|(^|\/)drafts?(\/|$)/i,'Never send draft or environment artifacts');
  const bytes=await readFile(absolute);
  const suffix=extname(path);
  const mime=types[suffix]||'application/octet-stream';
  const hash=createHash('sha256').update(bytes).update(suffix).digest('hex').slice(0,32);
  records.set(hash,{bytes,mime});
  manifest['/'+path]={hash,size:bytes.length};
}
assert.ok(manifest['/robots.txt']&&manifest['/catalog/index.json'],'Missing public staging assets');
const session=await request(target+'/assets-upload-session','POST',{manifest});
let completion=session.jwt;
for(const bucket of session.buckets){
  const multipart=new FormData();
  for(const hash of bucket){
    const item=records.get(hash);
    assert.ok(item,'Unknown asset hash');
    multipart.append(hash,new Blob([item.bytes.toString('base64')],{type:item.mime}),hash);
  }
  const response=await request(zone+'/workers/assets/upload?base64=true','POST',multipart,session.jwt);
  if(response?.jwt)completion=response.jwt;
}
assert.ok(completion&&(session.buckets.length===0||completion!==session.jwt),'Missing assets completion token');
const uploads=new FormData();
// Use a fingerprint of the exact artifact, including content assets, so an
// article-only release will never accidentally reuse the previous HTML cache.
const fingerprint=createHash('sha256');
for(const path of Object.keys(manifest).sort())
  fingerprint.update(JSON.stringify([path,manifest[path].hash]));
for(const absolute of (await files(server)).sort()){
  const name=relative(server,absolute).replaceAll('\\','/');
  if(!name.endsWith('.mjs'))continue;
  const bytes=await readFile(absolute);
  fingerprint.update(JSON.stringify([name,createHash('sha256').update(bytes).digest('hex')]));
  uploads.set(name,new Blob([bytes],{type:'application/javascript+module'}),name);
}
const metadata={
  main_module:wrangler.main,
  compatibility_date:wrangler.compatibility_date,
  compatibility_flags:wrangler.compatibility_flags,
  assets:{jwt:completion,config:{_headers:await readFile(join(client,'_headers'),'utf8'),run_worker_first:['/_staging-admin/*']}},
  bindings:[...exactBindings(application.aud,owner,application.domain),
    {type:'plain_text',name:'STAGE_CACHE_VERSION',text:fingerprint.digest('hex').slice(0,40)}],
};
uploads.set('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}),'metadata.json');
const version=await request(target+'/versions','POST',uploads);
const deployed=await request(target+'/deployments','POST',{strategy:'percentage',versions:[{version_id:version.id,percentage:100}]});
const verified=await request(target+'/deployments');
assert.equal(verified.deployments?.[0]?.id,deployed.id,'Deployment not visible yet; verify in Cloudflare');
console.log(JSON.stringify({hostname:stage.hostname,version:version.id,deployment:deployed.id}));
