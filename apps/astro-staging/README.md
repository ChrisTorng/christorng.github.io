# Blog Astro staging

Access-protected migration rehearsal, isolated from production. Content comes from a point-in-time snapshot of anonymous public routes (100 items in the combined RSS window). The two staging D1 databases are only for new test edits; production databases, draft records and live integrations are not used. [Review checklist](../../docs/blog-stage-acceptance.md).

## Rebuild

Use Node 24, Python with lxml, and curl. Snapshot inputs go to ignored generated directories.

```sh
python -m pip install lxml
npm ci
bash scripts/prepare-admin.sh
python scripts/restore-staging-snapshot.py /path/to/verified-actions-artifact.zip --sha256 <artifact-digest>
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

## Production-quota guard

Ordinary CI restores a fixed, integrity-checked public archive from this repo's
previous successful Actions run. It does not recrawl the live site or fall
back to the live site when the archive is unavailable. This matters because
every uncached production bookmark API call shares the account's daily D1 limit.
Browser and Worker smoke tests use only loopback D1. The archive contains only
the previously captured published catalog, not private notes or credentials.

The pinned GitHub artifact has a finite retention period. Rotate the artifact
ID and SHA256 to a verified **successful offline run** before it expires; do not
replace the lock with a live crawl. A new production capture is a manual,
explicit `--refresh-production` operation outside CI and should be approved
against a known rows-read budget. The repo's `integration` branch does not
trigger Vercel previews: the intended staging target is Cloudflare.

## Test SSR cache safely

The read cache serves only known published HTML routes and RSS, without search query strings.
Admin, drafts, APIs, modifying requests and previews are never cached. The browser
and other intermediaries always get `private, no-store` on cached responses.
Cache objects expire after 120 seconds; transactional revision counters in the two
staging databases invalidate them immediately on publication, edit or removal.
A build fingerprint prevents even an article-only release from reusing older pages.

After the standard local D1 migrations above, prepare the **local** revision counters:

```sh
python scripts/stage-cache-schema.py notes > /tmp/notes-cache.sql
python scripts/stage-cache-schema.py bookmarks > /tmp/bookmarks-cache.sql
npx wrangler d1 execute NOTES_STAGE --local --file /tmp/notes-cache.sql
npx wrangler d1 execute BOOKMARKS_STAGE --local --file /tmp/bookmarks-cache.sql
```

For end-to-end testing use the CI command with a disposable `LOCAL_ADMIN_TOKEN`
and a 40-character hexadecimal `STAGE_CACHE_VERSION`, then run
`node tests/stage-cache-smoke.mjs`. Without both staging revision tables or a valid
version the Worker continues to render without caching. Online DDL is restricted
to the named staging databases and is separate from the release script.

## Assemble an article candidate and release to staging

`blog-articles/Build.cmd` produces `candidate/articles.json` with only changed, explicitly published Markdown. To include that candidate, use `python scripts/snapshot.py --article-candidate /path/to/candidate/articles.json` before the normal Astro build. The assembler rejects changes to existing RSS GUIDs and dates. Local draft preview is not a deployment artifact.

The guarded release entry point is `node scripts/deploy-staging.mjs`. It requires a dedicated Cloudflare token, the staging account ID and owner email configured as `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `BLOG_STAGING_OWNER` in the running environment. Do not put token values in the repo. With `--check-only` it checks the target and exits without uploading. It refuses another hostname, unexpected Access policies, extra Worker domains, alternate preview endpoints, and any generated bindings other than the named staging databases and assets. Its version upload does not update DNS, Access, production routes or production databases. GitHub checks still upload a review artifact without deploying; no automatic promotion to production exists.


### GitHub Actions article handoff

The private [`blog-articles:staging-publish` branch](https://github.com/ChrisTorng/blog-articles/tree/staging-publish) runs [Article staging candidate](https://github.com/ChrisTorng/blog-articles/actions/workflows/staging-publish.yml) when changed article sources are pushed there. Author locally with `Preview.cmd` and `Build.cmd`. Only edited Markdown with `draft: false` is included. Preserve the existing GUID and date on edits. A changed MDX file can use the [supported static subset](https://github.com/ChrisTorng/blog-articles/blob/staging-publish/STAGING-MDX.md), including native audio/video, simple math and link-only YouTube. Arbitrary JavaScript, imports and unsupported components stop the candidate build rather than silently flattening it.

The action combines the candidate with the pinned Astro staging source, runs server and browser-entry HTTP regression checks with local databases, and attaches `blog-article-staging-candidate`. This ZIP contains only the tested `dist` plus a `release.json` provenance and file-hash manifest. Drafts, unrendered sources, and deploy credentials are not included. No changes is a valid run and should not trigger a deployment.

Use the digest and SHA from the successful **push** run on the current `staging-publish` head. Confirm the release workflow, builder and dependency lock are still the approved versions and that the app base is still current; a changed base requires pinning and testing again. Verify before extracting:

```sh
python scripts/receive-article-release.py <artifact.zip> <new-output-dir> \
  --digest <artifact-sha256> --source-sha <article-commit> --site-base <pinned-integration-commit> --run-id <actions-run-id>
```

An accepted candidate is eligible for the guarded staging-only deploy procedure above without rebuilding. Keep production publishing separate: no push to the main site branch, no DNS changes, and no possibility of writing into production D1 during this handoff.


### BetaCats offline rehearsal

Use the sealed Chromium step in `.github/workflows/astro-staging.yml` or run its commands locally. The source is pinned and checked by digest. Chromium fulfills the synthetic BetaCats HTML and image, blocks every other browser request, and uses an in-memory GM transport with a test-only token and responses. The original source is not installed or deployed. The rehearsal reproduces the early mobile stylesheet error and then checks the minimal guard in memory. The live ingest routes remain disabled.
