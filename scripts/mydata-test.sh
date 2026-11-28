#!/usr/bin/env bash
# Runs ALL automated myDATA unit tests. Mocks only: no network, no database, no credentials, no AADE/Viva/Resend call.
set -euo pipefail
cd "$(dirname "$0")/.."
DIR=supabase/functions/_shared/mydata
TESTS=("$DIR/mydata.test.ts" "$DIR/issue.test.ts" "$DIR/email.test.ts" "$DIR/sources.test.ts")
if command -v deno >/dev/null 2>&1; then
  echo "Running with Deno"; exec deno test --no-check "${TESTS[@]}"
elif command -v node >/dev/null 2>&1; then
  echo "Running with Node $(node --version)"; exec node --experimental-strip-types --test "${TESTS[@]}"
else
  echo "Install Deno (https://deno.com) or Node >= 22.6 to run the tests." >&2; exit 1
fi
