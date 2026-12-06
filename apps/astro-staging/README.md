# Blog Astro staging

Access-protected migration rehearsal, isolated from production. Its anonymous snapshot contains 81 indexed published articles, 4 notes and 1,004 bookmarks at capture (100 in the rich RSS window). The two staging D1 databases are only for new test edits; production databases, draft records and live integrations are not used. [Review checklist](../../docs/blog-stage-acceptance.md).

## Rebuild

Use Node 24, Python with lxml, and curl. Snapshot inputs go to ignored generated directories.

```sh
python -m pip install lxml
python scripts/snapshot.py
npm ci
bash scripts/prepare-admin.sh
npm test
npm run build
npm run check:config
npx wrangler d1 migrations apply NOTES_STAGE --local
npx wrangler d1 migrations apply BOOKMARKS_STAGE --local
npm run preview
# another terminal:
node tests/smoke.mjs
```

Staging only: Worker `blog-astro-staging`, exact hostname `blog-staging.christorng.idv.tw`, owner-only Cloudflare Access, no workers.dev or preview URLs, no indexing. Deploy only the generated Worker modules and its static files. The integration CI has no deployment credentials. Never use the production Pages workflow here.

The smoke tests cover real static article HTML, SSR, search and paging, feeds, redirects, draft isolation, authenticated editor APIs and cross-references. The CI workflow uses an ephemeral local token; no production credentials are used. It does not certify full styling, all legacy aliases, editors, tag and timestamp provenance beyond their source feeds, or all existing integrations. [Inventory](../../docs/blog-feature-url-inventory.md) · [Integration plan](../../docs/blog-integration-plan.md).
