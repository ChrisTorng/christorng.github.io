# Blog Astro staging

Access-protected migration rehearsal, isolated from production. Its anonymous snapshot contains 81 indexed published articles, 4 notes and 1,004 bookmarks at capture (100 in the global RSS window). The two staging D1 databases are only for new test edits; production databases, draft records and live integrations are not used. [Review checklist](../../docs/blog-stage-acceptance.md).

## Rebuild

Use Node 24, Python with lxml, and curl. Snapshot inputs go to ignored generated directories.

```sh
python -m pip install lxml
npm ci
bash scripts/prepare-admin.sh
python scripts/snapshot.py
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

## Assemble an article candidate and release to staging

`blog-articles/Build.cmd` produces `candidate/articles.json` with only changed, explicitly published Markdown. To include that candidate, use `python scripts/snapshot.py --article-candidate /path/to/candidate/articles.json` before the normal Astro build. The assembler rejects changes to existing RSS GUIDs and dates. Local draft preview is not a deployment artifact.

The guarded release entry point is `node scripts/deploy-staging.mjs`. It requires a dedicated Cloudflare token, the staging account ID and owner email configured as `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `BLOG_STAGING_OWNER` in the running environment. Do not put token values in the repo. With `--check-only` it checks the target and exits without uploading. It refuses another hostname, unexpected Access policies, extra Worker domains, alternate preview endpoints, and any generated bindings other than the named staging databases and assets. Its version upload does not update DNS, Access, production routes or production databases. GitHub checks still upload a review artifact without deploying; no automatic promotion to production exists.
