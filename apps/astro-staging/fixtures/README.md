# Reviewed public site pages

`site-pages.json` is a rendered, non-authoritative baseline for framework-only
offline CI. It contains only the three public pages; source text and supporting
data are maintained under `pages/` in `ChrisTorng/blog-articles:staging-publish`.

The authoring workflow always overlays its freshly compiled JSON with
`prepare-content-pages.py --candidate` after restoring the offline archive.
Use that staged candidate rather than deploying a framework-only CI artifact
after the content repo has changed. The live blog's legacy Next.js paths are not
migrated until the separately reviewed site cutover.
