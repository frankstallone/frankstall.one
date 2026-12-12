#!/usr/bin/env bash
set -euo pipefail

draft=${1:-}
if [[ $# != 1 || ! $draft =~ ^src/content/blog/_([a-z0-9-]+)\.(mdx?)$ || ! -f $draft ]]; then
  echo "Run from the site root with one draft path, e.g. $0 src/content/blog/_my-post.mdx" >&2
  exit 1
fi
slug=${BASH_REMATCH[1]}
post=src/content/blog/$slug
if [[ -e $post.md || -e $post.mdx ]]; then
  echo "A post already uses /blog/$slug/." >&2
  exit 1
fi

preview=$(mktemp -d "${TMPDIR:-/tmp}/blog-newspaper.XXXXXXXX")
trap 'rm -rf -- "$preview"' EXIT

# Include current edits without copying .env files, build output or other worktrees.
flags=-R
if [[ $OSTYPE == darwin* ]]; then flags=-cR; fi
cp "$flags" src public db scripts package*.json tsconfig.json *.ts netlify.toml "$preview/"
mkdir "$preview/node_modules"
cp "$flags" node_modules/.bin node_modules/* "$preview/node_modules/"
# Reuse optimized images without carrying over the normal build's content index.
if [[ -d node_modules/.astro/assets ]]; then
  mkdir "$preview/node_modules/.astro"
  cp "$flags" node_modules/.astro/assets "$preview/node_modules/.astro/"
fi

cd "$preview"
unset TURSO_DATABASE_URL TURSO_AUTH_TOKEN
sed '1,/^---$/s/^isDraft: *true/isDraft: false/' "$draft" > "$post.${draft##*.}"
npm run build
echo "Open /#main and /blog/$slug/ on the local server below. Stop with Ctrl+C."
./node_modules/.bin/vite preview --host 127.0.0.1
