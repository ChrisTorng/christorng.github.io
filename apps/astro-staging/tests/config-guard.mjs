import fs from 'node:fs';
import assert from 'node:assert/strict';
const c = JSON.parse(fs.readFileSync(new URL('../dist/server/wrangler.json', import.meta.url)));
assert.equal(c.name, 'blog-astro-staging');
assert.equal(c.workers_dev, false);
assert.equal(c.preview_urls, false);
assert.equal(c.assets.binding, 'ASSETS');
assert.equal(c.assets.directory, '../client');
for (const key of ['d1_databases','kv_namespaces','r2_buckets','services','routes','queues','triggers','vars','images','ai','analytics_engine_datasets','hyperdrive','workflows','secrets_store_secrets','dispatch_namespaces']) {
  if (c[key] !== undefined) {
    const empty = (x) => x == null || (typeof x === 'object' && Object.values(x).every(empty));
    assert.ok(empty(c[key]),'Unexpected staging binding or trigger: '+key);
  }
}
assert.doesNotMatch(JSON.stringify(c), /christorng\.idv\.tw|account_id|route":"/i);
console.log('Staging isolation guard passed: ASSETS only, no production names/routes or remote bindings.');
