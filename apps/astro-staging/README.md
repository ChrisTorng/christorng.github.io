# Blog production Astro frontend

Production source for https://christorng.idv.tw/. The existing app directory name is retained as a source-path compatibility identifier only; no remote staging environment exists.

The production release is assembled and verified by blog-articles from the pinned public content baseline, current authored pages and published article candidates. Notes and bookmarks are read from the live Workers via service bindings; direct D1 access is not configured. Public URL redirects preserve previously published links.

Local layout preview is read-only through blog-articles/PreviewSite.cmd with a verified immutable public baseline. It never deploys a Worker, runs a staging database, or submits subscription or editing requests.

Release validation uses npm test, the baseline sanitization checks, production template checks, packaging and local HTTP integration tests before deployment. Historical migrations and public baseline data remain content/build dependencies, not a second deployment environment.
