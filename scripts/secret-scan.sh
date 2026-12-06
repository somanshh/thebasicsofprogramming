#!/usr/bin/env bash
# Abort if staged changes (or the given git range) contain anything that looks like a secret.
# Usage: scripts/secret-scan.sh            # scans `git diff --cached`
#        scripts/secret-scan.sh HEAD~3..HEAD
set -euo pipefail
if [ $# -gt 0 ]; then DIFF=$(git log -p "$1"); else DIFF=$(git diff --cached); fi
ADDED=$(printf '%s\n' "$DIFF" | grep -E '^\+' | grep -vE '^\+\+\+' || true)
PATTERNS='(\bre_[A-Za-z0-9_]{16,})|(\bsk_[A-Za-z0-9_]{16,})|(\b0x4AAAAAA[A-Za-z0-9_-]{20,})|(\b[a-f0-9]{40,}\b)|(BEGIN [A-Z ]*PRIVATE KEY)|(\bghp_[A-Za-z0-9]{20,})|(\bgithub_pat_[A-Za-z0-9_]{20,})'
# Turnstile *site* keys (public, 0x4AAAAAAA + 14 chars) are allowed; secret keys are longer.
HITS=$(printf '%s\n' "$ADDED" | grep -nE "$PATTERNS" | grep -vE 'package-lock\.json|"integrity"|sha512-|sha256-' || true)
# Also block any value from the local .env (if present) appearing verbatim.
ENVFILE="$(git rev-parse --show-toplevel)/../.env"
if [ -f "$ENVFILE" ]; then
  while IFS='=' read -r k v; do
    case "$k" in ''|\#*) continue;; esac
    case "$k" in SOCIAL_*|DOMAIN|GITHUB_USERNAME|CONTACT_EMAIL|PORTFOLIO_PROJECT|LEGACY_PROJECT|TURNSTILE_SITE_KEY|CF_BEACON_TOKEN_PLATFORM|CLOUDFLARE_ACCOUNT_ID|CLOUDFLARE_ZONE_ID|UPI_PAYEE_NAME) continue;; esac
    v="${v%\"}"; v="${v#\"}"
    [ ${#v} -lt 6 ] && continue
    if printf '%s\n' "$ADDED" | grep -qF -- "$v"; then HITS="$HITS
[value of $k from .env]"; fi
  done < "$ENVFILE"
fi
if [ -n "$(printf '%s' "$HITS" | tr -d '[:space:]')" ]; then
  echo "secret-scan: possible secret(s) found — aborting:" >&2
  printf '%s\n' "$HITS" | sed -E 's/(re_|sk_|ghp_)[A-Za-z0-9_]{4}[A-Za-z0-9_]*/\1****/g' | cut -c1-160 >&2
  exit 1
fi
echo "secret-scan: clean"
