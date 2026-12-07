#!/usr/bin/env bash
# Fails if a bank account number appears in the built site (HTML, client JS, worker bundle).
# Always checks the fake test number; also checks $BANK_ACCOUNT_NUMBER when set (never printed).
set -euo pipefail
dir="${1:-dist}"
fail=0
for n in "000000001234" "${BANK_ACCOUNT_NUMBER:-}"; do
  [ -n "$n" ] || continue
  if grep -rqF -- "$n" "$dir"; then echo "bank account number found in $dir"; fail=1; fi
done
[ "$fail" = 0 ] && echo "no bank account numbers in $dir"
exit "$fail"
