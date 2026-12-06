# Blog Astro staging

Access-protected migration rehearsal, isolated from production. The current public stage uses an anonymous snapshot: all 81 indexed published articles, 4 public notes and the 100 posts in the Bookmark RSS window at the time of this run. Do not treat it as a complete Bookmarks archive. Public HTML is sanitized and scripts are not imported. Some historical custom interactive embeds need a dedicated migration. Public content is imported without copying a production database, not edited from staging.

## Rebuild

Use Node 24, Python with lxml, and curl. Snapshot inputs go to ignored generated directories.

```sh
python -m pip install lxml
python scripts/snapshot.py
npm ci
npm test
npm run build
npm run check:config
npm run preview
# another terminal:
node tests/smoke.mjs
```

Staging only: Worker `blog-astro-staging`, exact hostname `blog-staging.christorng.idv.tw`, owner-only Cloudflare Access, no workers.dev or preview URLs, no indexing. Deploy only the generated Worker modules and its static files. The integration CI has no deployment credentials. Never use the production Pages workflow here.

The smoke test covers real static article HTML, SSR public content, search, navigation/paging, five feeds, redirects, version-independent GUID values, draft/admin denial, and crawler controls. It does not certify full styling, all legacy aliases, editors, tag and timestamp provenance beyond their source feeds, or all existing integrations. [Inventory](../../docs/blog-feature-url-inventory.md) · [Integration plan](../../docs/blog-integration-plan.md).
