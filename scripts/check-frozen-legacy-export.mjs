import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'

const snapshot = JSON.parse(readFileSync('data/legacy-article-snapshot.json', 'utf8'))
const tracked = execFileSync('git', ['ls-files', '--', 'data/blog', 'data/authors/default.mdx', 'data/authors/public-piano.mdx', 'data/public-piano/other.yaml', 'data/public-piano/repertoire.yaml', 'app/tag-data.json'], { encoding: 'utf8' })
assert.equal(tracked.length, 0, 'Legacy content or generated tag counts are still tracked')
const index = JSON.parse(readFileSync('out/articles-index.json', 'utf8'))
assert.equal(index.version, 1, 'Unexpected legacy public article index version')
assert.equal(index.items.length, 81, 'Frozen fallback corpus unexpectedly changed')
const actual = new Set(index.items.map(item => {
  const url = new URL(item.url)
  assert.ok(item.kind === 'blog' && url.origin === 'https://christorng.idv.tw', 'Invalid fallback index item')
  return url.pathname
}))
assert.equal(actual.size, 81, 'Duplicate URL in legacy article index')
for (const source of snapshot.articles) {
  const match = /^20\d{2}\/(\d{4})(\d{4})--([a-z0-9-]+)\.mdx?$/.exec(source.path)
  assert.ok(match, 'Unexpected dated article filename in the snapshot')
  const slug = match[1] + match[2] + '-' + match[3]
  const canonical = '/blog/' + slug + '/'
  assert.ok(actual.has(canonical), 'Published legacy article URL changed')
  assert.ok(statSync('out' + canonical + 'index.html').size > 0, 'Canonical legacy article HTML missing')
  const alias = match[1] + '/' + match[3]
  assert.ok(readFileSync('out/blog/' + alias + '/index.html', 'utf8').includes(canonical), 'Legacy alias no longer reaches its article')
}
for (const page of [
  'index.html', 'blog/index.html', 'feed.xml', 'articles-index.json',
  'notes-shell/index.html', 'draft/index.html', 'projects/index.html', 'about/index.html',
  'about/public-piano/index.html', 'static/favicons/favicon.ico',
]) {
  assert.ok(statSync('out/' + page).size > 0, 'Required fallback page or asset missing')
}
console.log('Verified all 81 fallback articles and their legacy aliases with zero tracked article sources.')
