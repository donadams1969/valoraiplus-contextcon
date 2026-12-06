#!/usr/bin/env bash
# Build the permanent, read-only judge mirror as a static Next.js export.
#
# The live app keeps force-dynamic pages and its API routes. A static export
# cannot contain route handlers or force-dynamic pages, so this script moves
# them aside only for the duration of the build and restores them on exit.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
WEB="$ROOT/apps/web"
API_DIR="$WEB/app/api"
TMP="$(mktemp -d)"
trap 'rm -rf "$API_DIR"; if [ -d "$TMP/api" ]; then cp -R "$TMP/api" "$API_DIR"; fi; cp "$TMP/page.tsx" "$WEB/app/page.tsx"; cp "$TMP/decision_page.tsx" "$WEB/app/decision/[id]/page.tsx"; rm -rf "$TMP"' EXIT

cp -R "$API_DIR" "$TMP/api"
cp "$WEB/app/page.tsx" "$TMP/page.tsx"
cp "$WEB/app/decision/[id]/page.tsx" "$TMP/decision_page.tsx"

rm -rf "$API_DIR"
sed -i '/export const dynamic = "force-dynamic";/d' "$WEB/app/page.tsx" "$WEB/app/decision/[id]/page.tsx"

echo "==> Building build-time verification bundle"
pnpm tsx packages/scripts/src/valoraiplus_static_export.ts

echo "==> Building static export"
rm -rf "$WEB/out" "$WEB/.next"
VALOR_DATA_MODE=snapshot \
NEXT_STATIC_EXPORT=1 \
NEXT_PUBLIC_STATIC_SITE=1 \
NEXT_PUBLIC_BASE_PATH=/valoraiplus-contextcon \
pnpm --filter @valoraiplus/web build

mkdir -p "$WEB/out/data"
cp "$WEB/data/static_verification.json" "$WEB/out/data/static_verification.json"
touch "$WEB/out/.nojekyll"
echo "==> Static export ready at $WEB/out"
