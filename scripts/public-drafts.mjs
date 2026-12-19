import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'

// Return Contentlayer-relative paths without copying or logging private frontmatter.
export function findDraftSources(contentDir) {
  const drafts = []
  function walk(dir, segments) {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name)
      const relative = [...segments, item.name]
      if (item.isSymbolicLink()) throw new Error('Symbolic links are not supported in the article tree')
      if (item.isDirectory()) walk(file, relative)
      else if (item.isFile() && /\.mdx?$/i.test(item.name)) {
        const { draft } = matter(readFileSync(file, 'utf8')).data
        if (draft === true) drafts.push(relative.join('/'))
      }
    }
  }
  walk(path.join(contentDir, 'blog'), ['blog'])
  return drafts.sort()
}
