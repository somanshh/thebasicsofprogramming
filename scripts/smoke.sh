#!/usr/bin/env bash
# Post-deploy smoke test. Usage: scripts/smoke.sh <base-url>
# Retries briefly: freshly uploaded assets can take a few seconds to propagate.
set -uo pipefail
B="${1:?base url}"
expect() { # expect <code> <curl args...>
  local want="$1"; shift
  local got=""
  for i in 1 2 3 4 5 6; do
    got=$(curl -s -m 20 -o /dev/null -w '%{http_code}' "$@" || true)
    [ "$got" = "$want" ] && { echo "ok   $want  $*" | sed "s|$B||"; return 0; }
    sleep 5
  done
  echo "FAIL want $want got $got  $*"; return 1
}
fail=0
for p in / /learn /about /mentorship /contact /learn/explainers/what-happens-when-you-click-a-button /api/public/stats /robots.txt /sitemap-index.xml; do
  expect 200 "$B$p" || fail=1
done
expect 404 "$B/this-layer-is-missing" || fail=1
expect 302 "$B/somansh" || fail=1
expect 302 "$B/admin" || fail=1
expect 401 -X POST -H "origin: $B" "$B/api/admin/testimonials/1/approve" || fail=1
expect 401 "$B/api/admin/export/testimonials.csv" || fail=1
# Production only (staging uses Turnstile's always-pass test secret): valid fields + a bogus token must be refused.
if [ "${2:-}" = "--production" ]; then
  expect 403 -H 'content-type: application/json' -H "origin: $B" \
    -d '{"name":"Smoke","email":"smoke@example.com","subject":"General","message":"Smoke test, should be refused.","turnstileToken":"invalid"}' "$B/api/contact" || fail=1
fi
exit $fail
