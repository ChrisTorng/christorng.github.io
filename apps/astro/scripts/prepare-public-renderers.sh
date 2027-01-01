#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
vendor="$PWD/src/vendor"
mkdir -p "$vendor"
sync_source() {
  local name="$1" sha="$2" dest="$3" tmp
  shift 3
  if ! (($#)); then
    set -- src
    if [[ "$name" == blog-notes ]]; then set -- "$@" shared; fi
  fi
  tmp="$(mktemp -d)"
  git -C "$tmp" init -q
  git -C "$tmp" fetch -q --depth 1 "https://github.com/ChrisTorng/$name.git" "$sha"
  test "$(git -C "$tmp" rev-parse FETCH_HEAD)" = "$sha"
  git -C "$tmp" archive FETCH_HEAD "$@" | tar -x -C "$dest"
  rm -rf "$tmp"
}
mkdir -p "$vendor/notes" "$vendor/bookmarks"
sync_source blog-notes 633793e3427d9275d6b3f4a7c82c1561135b075d "$vendor/notes"
sync_source blog-bookmarks b6156b8bdfa5347ac59680a54dbeec13358bebbb "$vendor/bookmarks"
# Use the verified public HTML renderers for Astro lists without changing production API.
sync_source blog-notes 2e1111046b1d9219f6fb44a4b585605e3cbbfc41 "$vendor/notes" src/public-content.js
sync_source blog-bookmarks 17627811f70037dd11e69b6e2a5a82a3b5faa181 "$vendor/bookmarks" src/public-content.js src/reading-format.js
