#!/usr/bin/env bash
# Runs ALL automated unit tests of the fiscal work. Mocks only: no network, no database, no credentials,
# no Viva / AADE / Resend call. A pass proves the code's own logic, nothing about real external services.
set -euo pipefail
cd "$(dirname "$0")/.."
M=supabase/functions/_shared/mydata
F=supabase/functions/_shared/fiscal
TESTS=("$M/mydata.test.ts" "$M/issue.test.ts" "$M/email.test.ts" "$M/sources.test.ts" "$F/sweep-core.test.ts" "supabase/functions/_shared/greek-vat.test.ts" "supabase/functions/_shared/fiscal-engine/engine.test.ts" "supabase/functions/_shared/fiscal-engine/refund-policy.test.ts" "supabase/functions/_shared/waiver/waiver.test.ts" "supabase/functions/_shared/waiver/sweep-core.test.ts" "supabase/functions/_shared/fiscal-engine/config-validation.test.ts" "supabase/functions/_shared/resend/resend.test.ts" "src/lib/mydata-ops.test.ts")
for t in "${TESTS[@]}"; do [ -f "$t" ] || { echo "Missing test file: $t" >&2; exit 1; }; done
if command -v deno >/dev/null 2>&1; then
  echo "Running with Deno"; exec deno test --no-check "${TESTS[@]}"
elif command -v node >/dev/null 2>&1; then
  echo "Running with Node $(node --version)"; exec node --experimental-strip-types --test "${TESTS[@]}"
else
  echo "Install Deno (https://deno.com) or Node >= 22.6 to run the tests." >&2; exit 1
fi
