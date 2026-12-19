# Blog integration — 2026-12-05

Status: IN PROGRESS. No production cutover authorized. Main remains live; do not merge integration or deploy production until owner approves staging acceptance.

## Baseline
- Main site: 9ab884b4d568d2d370ab3fe6713b3df2598fe933
- Notes: 4e1489d00fa4d416871461caf8bed6e675365115
- Bookmarks: b3440976ffe1c180eadfd9eb5934cc54fd1fd838
- New private source repo: ChrisTorng/blog-articles (81 published sources imported; see the acceptance report for the current candidate pipeline)
- Preserve blog-assets and blog-media, including existing domains and local preview. Do not touch unrelated repositories.

## Decisions
- Main integration branch is source of shared Astro layouts, styles, renderers, public site, admin and Worker code. Replace Next.js; no client router/hydration required for public reading. Native links, pagination, forms, full initial HTML, optional interactive features fail independently. Keep MDX/custom HTML/components, images, media, math, existing layout and features.
- Articles: local Markdown/MDX in blog-articles, local preview of actual generated output (local assets/media preferred; online fallback), incremental build/publish. Publish prebuilt HTML/XML/index/sitemap, GHA assembles/deploys without rebuilding articles; version shared templates. Drafts private/excluded. Assess safe cross-repo artifact authentication. Publish new assets/media before referenced articles. No deployment changes to existing assets/media repos unless separately approved.
- Notes/bookmarks: retain D1 databases and online editing, SSR HTML + existing globally purgeable cache; preserve admin/API compatibility, cross-references, automatic recommend/publication and diagnostics, AI/quick review, BetaCats userscript (keep old updater working until migration). No R2/PTR initially.
- Staging: blog-staging.christorng.idv.tw; independent static deployment target and Workers, isolated D1 snapshot or sanitized fixtures, Access protection and no indexing. Disable production cron, AI side effects, and live bindings. Verify origin cannot expose private data; never include draft/private records in Pages output. Do not deploy to production Pages from integration (current workflow manual dispatch can publish prod). Confirm entitlement for private staging Pages; if not suitable use Access-protected Worker static assets or public-only static artifact with protected dynamic endpoints, obtain owner's agreement on deviations.
- Production: keep existing domain, defer merge/route changes until approval. Synchronize main and both live source repos at cutover, use current production data not staging snapshot; backup, migration/rollback plan. Keep old repositories and deployments until validated.

## URL contract
Root /feed.xml and /tags/{id}/feed.xml = default recommended collection (articles + notes for now; extensible to project updates). /blogs/, /notes/, /bookmarks/, /projects/ are plural. Each type has /{type}/feed.xml and /{type}/tags/{id}/feed.xml, /{type}/tags/{id}/ for HTML. /blogs/{slug}/, /notes/{slug}/, /bookmarks/{slug}/ are canonical detail pages. /drafts/ protected. No canonical RSS query string. Old /blog/ paths permanently redirect to /blogs/; /notes/all/feed.xml[?tag=...] redirects to root equivalents. /notes/feed.xml?tag= and /bookmarks/feed.xml?tag= redirect to typed path. Older Chinese article tag feeds redirect to corresponding /blogs/tags/{id}/feed.xml (validate full alias inventory). Old root /feed.xml and root English /tags/{id}/feed.xml intentionally change scope to combined; do not redirect them to pure article feeds. Update Notes article RSS fallback to /blogs/feed.xml to avoid recursion; update index and sitemap and RSS self links, discovery, all links. Preserve RSS item GUIDs including old /blog URL values even when item links change. Preserve dates and visibility; verify legacy bookmark synthetic public date behavior, never expose private timestamp. Owner states no comments; GitHub Discussions count not yet independently verified. Reserve tags/feed.xml/admin/api etc from slug collision.

## Progress and gates (update on each change)

Current staging release and remaining blockers: [functional acceptance report](blog-stage-acceptance.md). The protected Astro site is running. The fixture and early snapshots below are historical, not the current review baseline.

Second staging pass: projects have searchable, sortable server-rendered forms, the protected draft index has a working old-route redirect, and bookmark category feeds retain their own windows (24 captured categories; GUID/date regression on AI and combined). Added guarded staging release tooling for a locally built artifact. These changes do not authorize a formal cutover.

2026-12-06, staging rehearsal: the full public route rehearsal includes 81 indexed articles, 4 source-feed notes and a 1,004-entry public bookmark archive. The latest 100 bookmarks use rich source-feed markup; older entries use public metadata. Existing Notes and Bookmarks admin UIs run against two separate staging databases. Local HTTP and Chromium tests cover read-only public pages, RSS, redirects, screening out drafts, admin access, preview, publishing and cross-reference/recommendation. Local article candidate tooling and the 81 published sources are in the private blog-articles repository. [Review and remaining gaps](blog-stage-acceptance.md). Do not merge to production.

2026-12-06, phase 1: [feature and legacy URL inventory](blog-feature-url-inventory.md) records anonymous HTTP baselines and source-based checks. [Astro staging fixtures](../apps/astro-staging/README.md) run independently with static and SSR routes, RSS and redirect checks. This is a synthetic-data foundation, not release parity. The new integration CI has no publishing permissions. See the inventory for open screenshot, per-slug and production-parity evidence.
- [x] Read previous source/config and identified existing RSS, SSR/cache and assets/media structure.
- [x] Create integration branch, capture source revisions.
- [x] Create private blog-articles repository.
- [x] Inventory current feature families and URL contracts; record anonymous HTTP and source baselines.
- [ ] Complete per-slug aliases, baseline screenshots and production-parity tests. Check Discussions count with supported endpoint if available.
- [ ] Add staging-only deployment workflows with hard production guards; no manual production Pages dispatch from integration; choose deployment target, create DNS/Access and separate D1/Worker bindings, test with safe data.
- [ ] Import Notes and Bookmarks source/migrations/tests/userscript preserving history or traceable revisions; preserve live repositories.
- [ ] Build Astro static + SSR targets with shared templates and versioned assets; remove Next.js when parity reached.
- [ ] Migrate articles incl MDX/metadata/legacy GUID and assets manifest; verify local preview and prebuilt publish, no drafts exposed; test incremental behavior and version mismatch.
- [ ] Implement RSS/URL migration, canonical, sitemap, discovery, RSS GUID compatibility; check old redirects and status.
- [ ] Validate all public and admin features on staging, mobile/desktop and JS-disabled; verify API failure leaves read content visible, old tab survives redeploy.
- [ ] Validate notes/bookmark edits, private/public/recommended transitions, references, categories, summary repair, math PNG RSS, alternate URL display, BetaCats, search/sort/filter, diagnostics, projects and assets/media. Use staging-only userscript config/tokens.
- [ ] Verify production unchanged, provide staging URL and concrete parity report (pass/fail/not tested, known defects, screenshots and required permissions). Owner review before any production cutover.

## Resume instructions for Dots / subsequent agent
Read this file and integration branch history first. Inspect actual source/branches and live staging status, do not assume unchecked work finished. Keep changes scoped to integration and isolated staging. Update the checklist and evidence with commits, workflow run IDs and test URLs. If connector cannot deploy, use GitHub Actions with scoped credentials; report exact user-only steps, not generic reconnect loops. Do not create unrelated repos or merge production. The initial inventory and isolated build are complete. Resolve remaining acceptance gaps in the report; prioritize a staging-only way to rehearse editing a public snapshot item, without copying private production rows or altering the existing production service.
