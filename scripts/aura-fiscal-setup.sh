#!/usr/bin/env bash
# Master entry point. Checks the repository, runs the unit tests, verifies the patches, prints the SQL order,
# then hands over to scripts/viva-setup.sh for secrets, deploy and checks. Changes NOTHING by itself.
#
#   scripts/aura-fiscal-setup.sh            checks + guidance, then offers viva-setup.sh
#   scripts/aura-fiscal-setup.sh --dry-run  checks only; viva-setup.sh runs in --dry-run too
set -euo pipefail
cd "$(dirname "$0")/.."
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
ok() { echo "  OK   $*"; }
bad() { echo "  FAIL $*"; FAILED=1; }
FAILED=0

echo "== 1. Repository =="
[ -f supabase/config.toml ] && ok "supabase/config.toml" || bad "run from the project root"
for f in supabase/functions/mydata-issue supabase/functions/mydata-admin supabase/functions/fiscal-sweep supabase/functions/fiscal-issue-sale \
         supabase/functions/fiscal-email-worker scripts/viva-setup.sh docs/VIVA_FISCAL_AADE_SETUP.md; do
  [ -e "$f" ] && ok "$f" || bad "missing $f"
done
for m in 20261128090000_fiscal_authz_corrective 20261128100000_mydata_foundation 20261128110000_mydata_issuance 20261128120000_mydata_email 20261128130000_book_invoice; do
  [ -f "supabase/migrations/$m.sql" ] && ok "migration $m" || bad "missing migration $m"
done

echo; echo "== 2. Patches to existing files =="
if command -v python3 >/dev/null 2>&1; then python3 scripts/apply-phase4-patches.py --check || FAILED=1; else bad "python3 not found"; fi

echo; echo "== 3. Unit tests (mocks only) =="
./scripts/mydata-test.sh >/tmp/aura-tests.log 2>&1 && ok "all unit tests passed" || { bad "unit tests failed (see /tmp/aura-tests.log)"; tail -20 /tmp/aura-tests.log; }

echo; echo "== 4. SQL to run in the Supabase SQL editor, in this order =="
cat <<'SQL'
   1 scripts/sql/fiscal-live-schema-diagnostic.sql      (read-only)
   2 supabase/migrations/20261128090000_fiscal_authz_corrective.sql
   3 scripts/sql/fiscal-provision-admin.sql             (adds the admin)
   4 supabase/migrations/20261128100000_mydata_foundation.sql   (needs the supabase_vault extension)
   5 supabase/migrations/20261128110000_mydata_issuance.sql
   6 supabase/migrations/20261128120000_mydata_email.sql
   7 supabase/migrations/20261128130000_book_invoice.sql
   8 scripts/sql/tests/*.sql                            (every line must print PASS)
SQL
echo "   Do NOT run 'supabase db push': it would also apply the old 20261127190000 migration that differs from your live database."

[ "$FAILED" = "0" ] || { echo; echo "Fix the FAIL lines above first."; exit 1; }
echo
if [ "$DRY" = "1" ]; then exec ./scripts/viva-setup.sh --dry-run; fi
read -rp "Continue with scripts/viva-setup.sh (secrets, deploy, checks)? (y/N): " a
[ "$a" = "y" ] && exec ./scripts/viva-setup.sh || echo "Stopped. Run ./scripts/viva-setup.sh when ready."
