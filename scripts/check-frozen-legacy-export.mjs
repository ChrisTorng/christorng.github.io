import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const snapshot = JSON.parse(readFileSync('data/legacy-article-snapshot.json', 'utf8'))
const tracked = execFileSync('git', ['ls-files', '--', 'data/blog'], { encoding: 'utf8' })
assert.equal(tracked.length, 0, 'Legacy article sources are still tracked')
const generated = '.contentlayer/generated/Blog'
const docs = readdirSync(generated).filter(name => name.endsWith('.json'))
  .map(name => JSON.parse(readFileSync(path.join(generated, name), 'utf8')))
const emit = new Set()
for (const doc of docs) {
  assert.notEqual(doc.draft, true, 'Draft reached Contentlayer')
  assert.match(doc.slug, /^\d{8}-[a-z0-9-]+$/, 'Unexpected legacy article URL')
  assert.match(doc.filePath, /^blog\/20\d{2}\/[a-z0-9-]+\.mdx?$/, 'Unexpected legacy article source')
  emit.add(doc.filePath.slice('blog/'.length))
  assert.ok(statSync('out/blog/' + doc.slug + '/index.html').size > 0, 'Canonical legacy article HTML missing')
  const alias = doc.slug.replace(/^(\d{4})\d{4}-/, '$1/')
  assert.ok(readFileSync('out/blog/' + alias + '/index.html', 'utf8').includes('/blog/' + doc.slug + '/'), 'Legacy alias no longer reaches its article')
}
assert.equal(docs.length, 81, 'Frozen fallback corpus unexpectedly changed')
assert.deepEqual([...emit].sort(), snapshot.articles.map(row => row.path).sort(), 'Exported fallback source set changed')
for (const page of [
  'index.html', 'blog/index.html', 'feed.xml', 'articles-index.json',
  'notes-shell/index.html', 'draft/index.html', 'projects/index.html', 'about/index.html',
  'about/public-piano/index.html', 'static/favicons/favicon.ico',
]) {
  assert.ok(statSync('out/' + page).size > 0, 'Required fallback page or asset missing')
}
console.log('Verified all 81 fallback articles and their legacy aliases with zero tracked article sources.')
