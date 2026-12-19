const fixtures = [
  { kind: 'blogs', slug: 'astro-fixture', title: 'Astro 測試文章', body: '這是預先產生的 HTML，用來驗證不開啟 JavaScript 也能閱讀。', date: '2026-12-01T00:00:00Z', tags: ['ai'], guid: 'urn:staging:fixture:article:1' },
  { kind: 'notes', slug: 'staging-note', title: '測試隨筆', body: '由伺服器按請求產生的測試隨筆。', date: '2026-12-02T00:00:00Z', tags: ['ai'], guid: 'urn:staging:fixture:note:1' },
  { kind: 'bookmarks', slug: 'staging-bookmark', title: '測試書籤', body: '用於驗證分項閱讀和 RSS；不來自正式資料庫。', date: '2026-12-03T00:00:00Z', tags: ['ai'], guid: 'urn:staging:fixture:bookmark:1' },
  { kind: 'notes', slug: 'fixture-draft', title: 'DRAFT MUST NOT LEAK', draft: true, tags: ['ai'] },
];
export const labels = { blogs: '文章', notes: '隨筆', bookmarks: '書籤' };
export const byDate = (a,b) => b.date.localeCompare(a.date);
export const entries = (kind, tag) => fixtures.filter(e => !e.draft
  && (kind ? e.kind === kind : e.kind !== 'bookmarks')
  && (!tag || e.tags.includes(tag))).sort(byDate);
export const entryUrl = e => '/' + e.kind + '/' + e.slug + '/';
