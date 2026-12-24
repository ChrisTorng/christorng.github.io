import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const output = path.join(root, 'data', 'blog')
const archiveLimit = 8_000_000
const expectedArticles = 81
const articlePath = /^20\d{2}\/[a-z0-9-]+\.mdx?$/
const frozen = JSON.parse(await readFile(path.join(root, 'data', 'legacy-article-snapshot.json'), 'utf8'))
const rows = frozen.articles
assert.match(frozen.commit, /^[0-9a-f]{40}$/)
assert.ok(Array.isArray(rows) && rows.length === expectedArticles, 'Unexpected frozen legacy article count')
const byPath = new Map(rows.map(x => [x.path, x]))
assert.equal(byPath.size, rows.length, 'Duplicate frozen legacy article path')
for (const row of rows) {
  assert.match(row.path, articlePath)
  assert.match(row.sha256, /^[0-9a-f]{64}$/)
  assert.ok(Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= 250_000)
}

async function exists(p) {
  try { return await lstat(p) } catch (error) { if (error.code === 'ENOENT') return null; throw error }
}

function validBody(bytes, row) {
  assert.equal(bytes.length, row.bytes, 'Frozen legacy article size mismatch')
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256, 'Frozen legacy article digest mismatch')
  const head = bytes.toString('utf8').replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1]
  assert.ok(head && !/^draft:\s*true\s*$/im.test(head), 'Draft or ambiguous frontmatter in legacy snapshot')
}

async function verifyLocal(folder) {
  if (!(await lstat(folder)).isDirectory()) throw new Error('Legacy article output is not a regular directory')
  let count = 0
  for (const year of await readdir(folder, { withFileTypes: true })) {
    assert.ok(year.isDirectory() && /^20\d{2}$/.test(year.name), 'Unexpected entry in frozen legacy article directory')
    const dir = path.join(folder, year.name)
    for (const child of await readdir(dir, { withFileTypes: true })) {
      const row = byPath.get(year.name + '/' + child.name)
      assert.ok(child.isFile() && row, 'Unexpected file in frozen legacy article directory')
      const file = path.join(dir, child.name)
      assert.equal((await lstat(file)).size, row.bytes, 'Local frozen legacy article size mismatch')
      validBody(await readFile(file), row)
      count++
    }
  }
  assert.equal(count, expectedArticles, 'Incomplete frozen legacy article directory')
}

let archivePromise
function archiveBytes() {
  return archivePromise ??= downloadArchive()
}

async function downloadArchive() {
  const url = 'https://codeload.github.com/ChrisTorng/christorng.github.io/tar.gz/' + frozen.commit
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  assert.ok(res.ok && res.body, 'Immutable legacy snapshot unavailable')
  assert.ok(Number(res.headers.get('content-length') || 0) <= archiveLimit, 'Legacy snapshot exceeds download limit')
  const parts = []
  let total = 0
  for await (const chunk of res.body) {
    total += chunk.byteLength
    assert.ok(total <= archiveLimit, 'Legacy snapshot exceeds download limit')
    parts.push(chunk)
  }
  return Buffer.concat(parts, total)
}

async function materialize() {
  if (await exists(output)) {
    await verifyLocal(output)
    return 'reused'
  }
  // Never extract archive entries to a working tree. Only read exact allowlisted
  // names to stdout, validate bytes, then write to a fresh temporary directory.
  const work = await mkdtemp(path.join(root, 'data', '.legacy-articles-'))
  try {
    const source = path.join(work, 'snapshot.tgz')
    const stage = path.join(work, 'ready')
    await writeFile(source, await archiveBytes(), { flag: 'wx' })
    await mkdir(stage)
    const prefix = 'christorng.github.io-' + frozen.commit + '/data/blog/'
    for (const row of rows) {
      const result = await run('tar', ['-xOzf', source, '--', prefix + row.path], {
        encoding: 'buffer', maxBuffer: 260_000, timeout: 10_000,
      })
      validBody(result.stdout, row)
      const file = path.join(stage, ...row.path.split('/'))
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, result.stdout, { flag: 'wx' })
    }
    await verifyLocal(stage)
    assert.equal(await exists(output), null, 'Legacy article directory appeared during build')
    await rename(stage, output)
    return 'hydrated'
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

// The old Next site uses a frozen, public snapshot, not editable duplicates.
const frozenPages = {
  "data/authors/default.mdx": "2e11ef3de550cc2f92c26d4320148988b7bf1ecc",
  "data/authors/public-piano.mdx": "d6e74764d974f46c734ef099fadf15ec61ed7b7e",
  "data/public-piano/other.yaml": "7837eda8c38e2f24d397ad4c4622ae1404c01cf2",
  "data/public-piano/repertoire.yaml": "3b40fcdf2a00e3fa464bf2a770e1c304168cc07e",
  "app/tag-data.json": "3860e96e450065fbf937d94913c98d6997b0d13d"
}
function gitBlobHash(bytes) {
  return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
}

async function materializePages() {
  const missing = []
  for (const [relative, sha] of Object.entries(frozenPages)) {
    const target = path.join(root, relative)
    const info = await exists(target)
    if (!info) {
      missing.push([relative, sha])
      continue
    }
    assert.ok(info.isFile(), 'Unexpected legacy fallback page path')
    // Tag counts are regenerated by Contentlayer, so an existing seed may differ.
    if (relative === 'app/tag-data.json') continue
    const bytes = await readFile(target)
    assert.ok(gitBlobHash(bytes) === sha ||
      gitBlobHash(Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n'))) === sha,
      'Existing legacy fallback page was changed; edit blog-articles instead')
  }
  if (!missing.length) return
  const work = await mkdtemp(path.join(root, 'data', '.legacy-articles-'))
  try {
    const source = path.join(work, 'snapshot.tgz')
    await writeFile(source, await archiveBytes(), { flag: 'wx' })
    const prefix = 'christorng.github.io-' + frozen.commit + '/'
    const verified = []
    for (const [relative, sha] of missing) {
      const result = await run('tar', ['-xOzf', source, '--', prefix + relative], {
        encoding: 'buffer', maxBuffer: 260_000, timeout: 10_000,
      })
      assert.equal(gitBlobHash(result.stdout), sha, 'Frozen fallback page digest mismatch')
      verified.push([relative, result.stdout])
    }
    for (const [relative, bytes] of verified) {
      const target = path.join(root, relative)
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, bytes, { flag: 'wx' })
    }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

try {
  await materializePages()
  console.log('Legacy Next fallback:', await materialize(), expectedArticles, 'verified frozen public articles')
} catch {
  // Do not enumerate historical article paths or print network/command output.
  console.error('Legacy Next fallback could not verify its frozen public article snapshot.')
  console.error('Existing local data/blog files were not overwritten. Write articles in the private blog-articles repository.')
  process.exitCode = 1
}
