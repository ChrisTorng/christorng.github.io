import fs from 'node:fs';
import assert from 'node:assert/strict';
const c = JSON.parse(fs.readFileSync(new URL('../dist/server/wrangler.json', import.meta.url)));
assert.equal(c.name, 'blog-astro-staging');
assert.equal(c.workers_dev, false);
assert.equal(c.preview_urls, false);
assert.equal(c.assets.binding, 'ASSETS');
assert.equal(c.assets.directory, '../client');
assert.deepEqual(c.assets.run_worker_first, ['/_staging-admin/*']);
assert.deepEqual(c.d1_databases?.map(x=>[x.binding,x.database_name,x.database_id]), [
  ['NOTES_STAGE','blog-astro-staging-notes','b0610280-a9cf-41f2-bf57-3da7ef7b5a88'],
  ['BOOKMARKS_STAGE','blog-astro-staging-bookmarks','92d844ca-c535-47fd-8cd6-c0ea7802d09c'],
]);
assert.ok(c.d1_databases.every(x=>x.remote!==true));
for (const key of ['kv_namespaces','r2_buckets','services','routes','queues','triggers','vars','images','ai','analytics_engine_datasets','hyperdrive','workflows','secrets_store_secrets','dispatch_namespaces']) {
  if (c[key] !== undefined) {
    const empty = (x) => x == null || (typeof x === 'object' && Object.values(x).every(empty));
    assert.ok(empty(c[key]),'Unexpected staging binding or trigger: '+key);
  }
}
assert.doesNotMatch(JSON.stringify(c), /christorng\.idv\.tw|account_id|route":"/i);
console.log('Staging isolation guard passed: only ASSETS and the two isolated staging databases, no production routes.');
