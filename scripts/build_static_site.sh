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

cleanup() {
  rm -rf "$API_DIR"
  if [ -d "$TMP/api" ]; then cp -R "$TMP/api" "$API_DIR"; fi
  if [ -f "$TMP/page.tsx" ]; then cp "$TMP/page.tsx" "$WEB/app/page.tsx"; fi
  if [ -f "$TMP/decision_page.tsx" ]; then cp "$TMP/decision_page.tsx" "$WEB/app/decision/[id]/page.tsx"; fi
  rm -rf "$TMP"
}
trap cleanup EXIT INT TERM

# A previous run may have been killed before its trap could restore the live
# pages. The live versions are committed, so recover them before starting.
if [ ! -d "$API_DIR" ] || ! grep -q 'force-dynamic' "$WEB/app/page.tsx"; then
  echo "==> Recovering live sources from git"
  git checkout -- apps/web/app/api apps/web/app/page.tsx "apps/web/app/decision/[id]/page.tsx"
fi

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
