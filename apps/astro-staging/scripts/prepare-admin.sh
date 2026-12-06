#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
vendor="$PWD/src/vendor"
mkdir -p "$vendor"
sync_source() {
  local name="$1" sha="$2" dest="$3" tmp
  tmp="$(mktemp -d)"
  git -C "$tmp" init -q
  git -C "$tmp" fetch -q --depth 1 "https://github.com/ChrisTorng/$name.git" "$sha"
  test "$(git -C "$tmp" rev-parse FETCH_HEAD)" = "$sha"
  git -C "$tmp" archive FETCH_HEAD src migrations $(if test "$name" = blog-notes; then echo shared; fi) | tar -x -C "$dest"
  rm -rf "$tmp"
}
mkdir -p "$vendor/notes" "$vendor/bookmarks"
sync_source blog-notes 4e1489d00fa4d416871461caf8bed6e675365115 "$vendor/notes"
sync_source blog-bookmarks dc1196717b863df8b68b2bd78c5a0df860ad65f1 "$vendor/bookmarks"
# Stage-only copies, not links or edits to the production files.
mkdir -p public/_staging-admin/{notes,bookmarks,shared/math-v1}
cp -R ../../public/notes/. public/_staging-admin/notes/
python - <<'PY_STAGE'
from pathlib import Path
p=Path('public/_staging-admin/notes/editor/index.html')
s=p.read_text().replace('<a href="/notes/">瀏覽隨筆 ↗</a>', '<a href="/notes/">瀏覽隨筆 ↗</a><a href="/drafts/">測試草稿</a>')
p.write_text(s)
PY_STAGE
cp -R ../../public/bookmarks/. public/_staging-admin/bookmarks/
cp ../../public/shared/math-v1/admin-math.css public/_staging-admin/shared/math-v1/
cp node_modules/katex/dist/katex.min.css public/_staging-admin/shared/math-v1/
cp -R node_modules/katex/dist/fonts public/_staging-admin/shared/math-v1/
# Build the same admin math module as production without touching its source.
cp ../../utils/admin-math.mjs src/vendor/admin-math.mjs
node_modules/.bin/esbuild src/vendor/admin-math.mjs --bundle --format=esm --platform=browser --minify --outfile=public/_staging-admin/shared/math-v1/admin-math.mjs
# Resolve legacy relative modules inside each recognized, protected JS entry point.
for f in admin admin-quick admin-triage; do
  node_modules/.bin/esbuild "../../public/bookmarks/$f.js" --bundle --format=esm --platform=browser --external:/shared/math-v1/admin-math.mjs --outfile="public/_staging-admin/bookmarks/$f.js"
done
