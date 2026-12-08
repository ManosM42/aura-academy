#!/usr/bin/env bash
# Master entry point. Checks the repository, verifies the patches, runs the unit tests and prints the exact order of SQL and deployment steps.
# It changes NOTHING by itself (the patches are only CHECKED), then offers to continue with scripts/viva-setup.sh.
#
#   scripts/aura-fiscal-setup.sh             checks + guidance, then offers viva-setup.sh
#   scripts/aura-fiscal-setup.sh --dry-run   checks only; viva-setup.sh then runs in --dry-run too
#   scripts/aura-fiscal-setup.sh --verify    only run the read-only deployment verification (after you deployed)
set -euo pipefail
cd "$(dirname "$0")/.."

MODE="${1:-}"
if [ "$MODE" = "--verify" ]; then exec ./scripts/verify-deployment.sh; fi
DRY=0; [ "$MODE" = "--dry-run" ] && DRY=1

FAILED=0
ok()   { echo "  OK    $*"; }
bad()  { echo "  FAIL  $*"; FAILED=1; }
warn() { echo "  NOTE  $*"; }

echo "== 1. Repository =="
[ -f supabase/config.toml ] && ok "supabase/config.toml" || bad "run this from the project root"
for f in \
  supabase/functions/mydata-issue supabase/functions/mydata-admin supabase/functions/fiscal-sweep supabase/functions/waiver-sweep \
  supabase/functions/fiscal-engine-admin supabase/functions/resend-webhook supabase/functions/fiscal-issue-sale supabase/functions/fiscal-email-worker \
  supabase/functions/_shared/mydata supabase/functions/_shared/fiscal-engine supabase/functions/_shared/waiver \
  scripts/viva-setup.sh scripts/verify-deployment.sh docs/DEPLOYMENT_RUNBOOK.md docs/STATUS.md; do
  [ -e "$f" ] && ok "$f" || bad "missing $f"
done
MIGRATIONS="20261128090000_fiscal_authz_corrective 20261128100000_mydata_foundation 20261128110000_mydata_issuance 20261128120000_mydata_email \
20261128130000_book_invoice 20261129090000_fiscal_engine 20261129100000_withdrawal_waiver 20261129110000_waiver_rpc 20261129120000_waiver_plan_upgrade \
20261129130000_email_delivery_events 20261129140000_email_address_fix"
for m in $MIGRATIONS; do
  [ -f "supabase/migrations/$m.sql" ] && ok "migration $m" || bad "missing migration $m"
done

echo
echo "== 2. Patches to existing files (CHECK only, nothing is changed) =="
if command -v python3 >/dev/null 2>&1; then
  for p in 4 8 11 15; do
    script="scripts/apply-phase${p}-patches.py"
    if [ ! -f "$script" ]; then bad "missing $script"; continue; fi
    if python3 "$script" --check >/tmp/aura-patch-$p.log 2>&1; then ok "phase $p patches match the current files (or are already applied)"
    else
      warn "phase $p patches do NOT apply cleanly right now. Details: /tmp/aura-patch-$p.log"
      [ "$p" = "11" ] && warn "phase 11 needs phase 4 applied first: that is expected until you run 'python3 scripts/apply-phase4-patches.py'"
      [ "$p" = "15" ] && warn "phase 15 needs phase 11 applied first (it is placed after the Fiscal engine panel)"
    fi
  done
else
  bad "python3 not found"
fi

echo
echo "== 3. Unit tests (mocks only: no network, no database, no credentials) =="
if ./scripts/mydata-test.sh >/tmp/aura-tests.log 2>&1; then ok "all unit tests passed ($(grep -E '^# pass' /tmp/aura-tests.log | tail -1))"
else bad "unit tests failed (see /tmp/aura-tests.log)"; tail -20 /tmp/aura-tests.log; fi

echo
echo "== 4. Order of work. Details and explanations: docs/DEPLOYMENT_RUNBOOK.md =="
cat <<'ORDER'
   A. python3 scripts/apply-phase4-patches.py ; apply-phase8-patches.py ; apply-phase11-patches.py ; apply-phase15-patches.py   (in this order)
   B. SQL editor, in this order (one file at a time):
        scripts/sql/fiscal-live-schema-diagnostic.sql          (read-only: look at the result first)
        supabase/migrations/20261128090000_fiscal_authz_corrective.sql
        scripts/sql/fiscal-provision-admin.sql                 (adds the admin)
        supabase/migrations/20261128100000_mydata_foundation.sql        (needs the supabase_vault extension)
        supabase/migrations/20261128110000_mydata_issuance.sql
        supabase/migrations/20261128120000_mydata_email.sql
        supabase/migrations/20261128130000_book_invoice.sql
        supabase/migrations/20261129090000_fiscal_engine.sql
        supabase/migrations/20261129100000_withdrawal_waiver.sql
        supabase/migrations/20261129110000_waiver_rpc.sql
        supabase/migrations/20261129120000_waiver_plan_upgrade.sql
        supabase/migrations/20261129130000_email_delivery_events.sql
        supabase/migrations/20261129140000_email_address_fix.sql
        scripts/sql/tests/*.sql                                 (every line must say PASS)
        scripts/sql/tests/security-audit.sql                    (must end with PASS)
   C. ./scripts/viva-setup.sh                                  (secrets, deploy, checks, cron file)
   D. ./scripts/aura-fiscal-setup.sh --verify                  (read-only check that every function is deployed and locked)
   E. DEMO tests with real DEMO credentials (runbook, section 6). Nothing is LIVE until section 7 is complete.
ORDER
echo "   Do NOT run 'supabase db push': it would also apply the old 20261127190000 migration, which differs from your live database."

[ "$FAILED" = "0" ] || { echo; echo "Fix the FAIL lines above first."; exit 1; }
echo
if [ "$DRY" = "1" ]; then exec ./scripts/viva-setup.sh --dry-run; fi
read -rp "Continue with scripts/viva-setup.sh (secrets, deploy, checks)? (y/N): " a
if [ "$a" = "y" ]; then exec ./scripts/viva-setup.sh; else echo "Stopped. Run ./scripts/viva-setup.sh when ready."; fi
