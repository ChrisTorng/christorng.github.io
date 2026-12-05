# Blog Astro staging

Isolated, fixture-only slice. This is not the site migration or the final staging acceptance build. Node 24+.

```sh
npm ci
npm test
npm run build
npm run check:config
npm run preview
# In a separate terminal:
node tests/smoke.mjs
```

Local URL: http://127.0.0.1:4328/. Examples: `/blogs/astro-fixture/` is prerendered; `/notes/staging-note/` and `/bookmarks/staging-bookmark/` are SSR. `/feed.xml` combines article + note fixtures; category and type feeds are exercised by the HTTP test. Only synthetic data is in the bundle. Draft, editor, and admin paths fail closed, and all content is marked noindex.

## Hosting boundaries

- Stage only: Worker `blog-astro-staging` and exact hostname `blog-staging.christorng.idv.tw`. Cloudflare Access must restrict that hostname to the owner before attachment. Keep the workers.dev and preview URLs off. Keep stage domain assignment outside the source config; the config-guard test rejects routes and live bindings.
- The GitHub workflow in this branch builds, locally tests, and uploads a fixture artifact; it has no deployment credentials or release step. Never use the production Pages workflow for this app.
- Only the generated `dist/server` Worker modules and `dist/client` static assets belong in the staging release. Do not upload the root Next.js build, draft metadata, or production exports. Keep the access gate, no-index headers, and read-only behavior validated on each release.
- No D1, account IDs, KV, AI, crons, service bindings, or production connections. Add only explicitly isolated staging data/services in a later phase. Do not connect authoring, admin, or userscripts to production for staging tests.

See [the inventory](../../docs/blog-feature-url-inventory.md) and [integration plan](../../docs/blog-integration-plan.md) for remaining feature and URL parity.
