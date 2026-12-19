import { sortPosts } from 'pliny/utils/contentlayer'
import { allBlogs } from 'contentlayer/generated'
import { genPageMetadata } from 'app/seo'
import { getDraftBlogs } from 'app/blog-utils'
import DraftTimeline from '@/components/notes/DraftTimeline'

export const metadata = genPageMetadata({
  title: '草稿',
  description: '尚未公開發佈的文章與隨筆草稿',
  robots: { index: false, follow: false },
})

export default function DraftPage() {
  if (process.env.NODE_ENV === 'production') {
    // The legacy public host cannot authenticate readers. Keep the canonical, protected flow.
    const destination = 'https://christorng.idv.tw/drafts/'
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <meta httpEquiv="refresh" content={`0;url=${destination}`} />
        <h1>草稿</h1>
        <p>
          <a href={destination}>前往受保護的草稿頁面</a>
        </p>
      </main>
    )
  }
  const articles = sortPosts(getDraftBlogs(allBlogs)).map((post) => ({
    id: post.path,
    kind: 'blog' as const,
    title: post.title,
    date: new Date(post.date).toISOString(),
    summary: post.summary || '',
    url: `/${post.path}/`,
  }))
  return <DraftTimeline articles={articles} />
}
