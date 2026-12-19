import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { findDraftSources } from './public-drafts.mjs'

const output = path.resolve('out')
const drafts = findDraftSources(path.resolve('data'))
const generated = path.resolve('.contentlayer/generated/Blog')
const files = readdirSync(generated).filter(file => file.endsWith('.json'))
assert.ok(files.length, 'No public Contentlayer articles were generated')
for (const file of files) {
  assert.notEqual(JSON.parse(readFileSync(path.join(generated,file),'utf8')).draft,
    true, 'A draft reached the production Contentlayer manifest')
}
const draftLanding = path.join(output,'draft','index.html')
assert.ok(readFileSync(draftLanding,'utf8').includes('https://christorng.idv.tw/drafts/'),
  'Legacy draft page must link to the protected production entry point')
for (const source of drafts) {
  const sourceSlug = source.replace(/\.mdx?$/i,'')
  const dated = /^blog\/(\d{4})\/(\d{8})--(.+)$/.exec(sourceSlug)
  const candidates = dated ? [sourceSlug, 'blog/'+dated[2]+'-'+dated[3], 'blog/'+dated[1]+'/'+dated[3]] : [sourceSlug]
  for (const candidate of new Set(candidates)) {
    for (const suffix of ['/index.html', '/index.txt', '.html', '.txt']) {
      assert.ok(!existsSync(path.join(output,candidate+suffix)), 'A draft route was exported')
    }
  }
}
console.log('Verified the protected legacy draft entry, production catalog, and '+drafts.length+' excluded draft source routes')
