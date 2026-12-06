# Blog integration: feature and legacy URL inventory

Baseline (2026-12-06, Asia/Taipei): site `9ab884b`, Notes `4e1489d`, Bookmarks `b344097`. Verified production using anonymous GET without following redirects. Source-based entries describe expected behavior, not tests that passed. No production writes or configuration changes.

## Public routes and redirects

| Current route | Anonymous baseline | Staging target / acceptance |
|---|---|---|
| `/` | 200 HTML | Default article + note timeline; sort/pagination, category navigation, no JS required for reading. |
| `/blog/`, `/blog/page/2/` | 200 HTML | 301 to `/blogs/` and `/blogs/page/2/`; retain page semantics. |
| `/blog/{slug}/`, legacy file-derived slugs | Source: stable slug and HTML compatibility redirects in `app/blog/[...slug]/page.tsx` and `app/blog-utils.ts` | 301 to final `/blogs/{slug}/`; preserve percent encoding, legacy slug mapping and deep links; avoid redirect chains. Unknowns must 404. |
| `/tags/`, `/tags/{id}/`, `/tags/{id}/page/{page}/` | AI list and page 2: 200 HTML; others from source | Keep combined pages; add typed `/{blogs,notes,bookmarks}/tags/{id}/`. Source article tag IDs: `ai,future,music,english,personal`. Audit actual aliases independently from display names. |
| `/notes/`, `/bookmarks/` | Both 200 HTML | Preserve list ordering, cards, categories, query-based pagination/filtering and canonical native links. |
| `/notes/{slug}/`, `/bookmarks/{slug}/` | Existing Worker routes; old slug or UUID lookup in source | Preserve detail, relative links, adjacent navigation, old slug/UUID 308 for published records; invalid or private IDs reveal nothing. |
| `/notes/view/?id=…`, `/bookmarks/view/?id=…` | Shells without ID: 200 HTML; source redirects published IDs to canonical paths | Preserve old ID resolution and protected previews; verify a real public ID and a staging-private fixture. |
| `/projects/`, `/about/`, `/about/{slug}/` | First two 200 HTML; author detail from source | Preserve projects search, sort, displayed update dates, author and about navigation. |
| `/draft/` | 200 HTML anonymously; source renders draft metadata into the page component | Do not reproduce anonymous behavior. Protect `/drafts/` at the origin before serving real data; verify the old path cannot leak drafts either. This is not a claim that any particular real draft was exposed. |
| `/notes/editor/`, `/bookmarks/admin/{,quick/,repair/,triage/}` | All 302 unauthenticated | Preserve authentication at both page and API, including direct URLs; verify editor/queue workflows only with isolated data. |
| `/articles-index.json`, `/robots.txt`, `/sitemap.xml` | 200 JSON/text/XML respectively | Keep machine-readable, only published records, canonical links and suitable caching; staging disallows indexing. |
| `/notes/sitemap.xml`, `/bookmarks/sitemap.xml` | Both 200 XML | Preserve endpoints and published-only semantics. |
| `/blog-assets/*`, `/blog-media/*` | Source: local rewrites and production URL resolvers | Preserve responsive manifest, AVIF/JPEG fallbacks, and media playback; do not reorganize assets/media repositories. |

## RSS contract

| Legacy route | Anonymous baseline | Target |
|---|---|---|
| `/feed.xml`, `/tags/ai/feed.xml` | 200 application/xml, article feeds | Same URLs now include articles + notes; bookmarks excluded. Keep article GUIDs and timestamps unchanged. |
| `/notes/all/feed.xml`, `/notes/all/feed.xml?tag=ai` | 200 RSS | 301 to `/feed.xml`, `/tags/ai/feed.xml` respectively. Apply validated tag handling; test Unicode/invalid values and no loops. |
| `/notes/feed.xml`, `/bookmarks/feed.xml` | 200 RSS | Preserve type-only feeds at same paths. Move legacy `?tag=` to `/{notes,bookmarks}/tags/{id}/feed.xml` via 301. Both old AI query forms returned 200. |
| Article-only feeds | Root and category URLs above | New `/blogs/feed.xml` and `/blogs/tags/{id}/feed.xml`. Update Notes article fallback to `/blogs/feed.xml` to prevent recursion. |
| Chinese display-name aliases | `/tags/音樂/feed.xml` returned 404; other aliases are not assumed live | Treat the specified aliases as compatibility additions, not verified subscribers. Map known localized names to canonical typed article feeds. |

Regression: parse XML and test content type, autodiscovery, channel/self URLs, HTML escaping, item-level link/GUID/pubDate, public-only inclusion, category membership, math PNGs, excerpts/full body and cross-references. Preserve Bookmark privacy (deterministic RSS minutes, not private activity time).

## Feature parity beyond the URLs

| Area | Preserve and verify | Source baseline |
|---|---|---|
| Articles | Local authoring and preview; prebuilt incremental publishing; MDX layouts/components, code, KaTeX, links, media and metadata; never include private inputs in a public artifact | `app/blog*`, `contentlayer.config.ts`, `components/MDXComponents.tsx`, `app/articles-index.json`, `data/responsive-images.json` |
| Notes | Mobile editor, Markdown/preview/math, drafts/publication, untitled-title behavior, export, stable slugs, embedded Bookmarks and reciprocal links, cache refresh | Notes `src/index.js`, `src/public-content.js`, `src/bookmark-publication.js`; main `public/notes/editor/` |
| Bookmarks | Collection/ingest, original and alternate URLs, bilingual title/tag labels, summary/repair, image enrichment, reading analysis, visibility/recommendation, quick-review queue, triage and direct links. Do not trigger live AI or enrichment during tests. | Bookmarks `src/api.js`, `src/public-content.js`, `src/{triage,summary-repair,reading}.js`; main `public/bookmarks/admin/` |
| API / SSR | Keep `/notes/api`, categories/tags/all/detail and protected admin endpoints; keep `/bookmarks/api/*` clients and auth compatible. Validate SSR and caches without exposing unpublished entries. | Both repos `src/index.js`, `src/worker/index.js`, `wrangler.jsonc`; API handlers and route tests |
| BetaCats | Install/update and capture into staging only, parity on list/detail and time/date controls; keep existing updater intact until migration is accepted | Bookmarks `tampermonkey/BlogBookmarks.user.js` and userscript UI tests |
| Cross-cutting | Desktop/narrow and light/dark; no-JS reading and pagination; older tab across deploy; sitemap/canonical; auth boundaries; no production bindings, cron, or D1 access | Shared main-site layout and CSS, existing Workers and Access behavior |

## Staging regression matrix

The `public-url-matrix.mjs` HTTP test in Astro staging enumerates the exact anonymous snapshot, not production credentials. It verifies every included canonical detail, both old article URL forms, both public ID links for each note and bookmark, the known former bookmark slug, article pagination at the legacy 20 items, the public piano page, invalid IDs, preserved query values, Unicode feed aliases, complete sitemap targets and the canonical RSS self links. All captured bookmark category feeds are compared per-item for GUID and publication time. Live production requests are limited to public index/sitemap/feed baselines, not every individual item.

Not covered by that matrix: historical slugs known only to the production redirect table, owner-authenticated navigation on the hosted site, production/discussion state, live AI or enrichment, and actual audio/video or PNG rendering in third-party readers. Those are not inferred from local HTTP or the Access redirect.
