#!/usr/bin/env bash
# READ-ONLY operational check of the deployed Edge Functions. Every call is unauthenticated and carries an empty body, so nothing is created,
# no payment starts, no fiscal document is issued and no email is sent. It only proves that each function is DEPLOYED, BOOTS, and is LOCKED the
# way it should be. It does NOT prove that Viva, AADE or Resend work: that needs DEMO tests with real credentials (docs/DEPLOYMENT_RUNBOOK.md).
#
#   scripts/verify-deployment.sh            uses project_id from supabase/config.toml
#   scripts/verify-deployment.sh --base-url https://<ref>.supabase.co/functions/v1
set -euo pipefail
cd "$(dirname "$0")/.."

BASE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base-url) BASE="${2:?--base-url needs a value}"; shift 2 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done
if [ -z "$BASE" ]; then
  REF="$(sed -n 's/^project_id[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' supabase/config.toml 2>/dev/null | head -1)"
  [ -n "$REF" ] || { echo "Run from the project root, or pass --base-url" >&2; exit 2; }
  BASE="https://${REF}.supabase.co/functions/v1"
fi
BASE="${BASE%/}"

PASS=0; FAIL=0
ok()  { echo "  OK    $*"; PASS=$((PASS+1)); }
bad() { echo "  FAIL  $*"; FAIL=$((FAIL+1)); }

# expect <function> <accepted codes separated by |> <why>
expect() {
  local fn="$1" accepted="$2" why="$3" code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'Content-Type: application/json' -d '{}' "${BASE}/${fn}" 2>/dev/null || echo "000")"
  if printf '%s' "|${accepted}|" | grep -q "|${code}|"; then ok "${fn}: ${code} (${why})"
  elif [ "$code" = "404" ]; then bad "${fn}: 404, NOT DEPLOYED"
  elif [ "$code" = "000" ]; then bad "${fn}: no answer (network, DNS or timeout)"
  elif [ "${code:0:1}" = "5" ]; then bad "${fn}: ${code}, the function crashed or failed to boot (see Supabase > Edge Functions > Logs)"
  else bad "${fn}: ${code}, expected ${accepted//|/ or } (${why})"; fi
}

echo "Checking ${BASE}"
echo
echo "== Viva payments =="
body="$(curl -sS --max-time 20 "${BASE}/viva-webhook" 2>/dev/null || true)"
case "$body" in *'"Key"'*) ok "viva-webhook: answers Viva's verification request" ;; *) bad "viva-webhook: no webhook key in the answer (${body:0:60})" ;; esac
expect viva-renew 401 "locked: only the renewal cron may call it"
expect verify-viva-payment 400 "reachable; refuses an empty request"
expect create-viva-checkout "400|401" "refuses a request without plan and login"
expect create-book-checkout "400|401|403" "refuses an empty request"
expect create-online-checkout "400|401|403" "refuses an empty request"
expect change-plan "401" "needs a logged-in user"
expect cancel-subscription "401" "needs a logged-in user"
expect viva-health "401|403" "admin only"

echo
echo "== Viva Fiscal path =="
expect fiscal-issue-sale 401 "server-to-server only"
expect fiscal-sweep 401 "locked without the cron secret"
expect fiscal-email-worker 401 "locked without the cron secret"
expect fiscal-admin-actions "401|403" "admin only"

echo
echo "== Direct AADE myDATA path =="
expect mydata-issue 401 "server-to-server only"
expect mydata-admin "401|403" "admin only"

echo
echo "== Consent and engine =="
expect waiver-sweep 401 "locked without the cron secret"
expect fiscal-engine-admin "401|403" "admin only"

echo
echo "Result: ${PASS} ok, ${FAIL} failed."
if [ "$FAIL" -ne 0 ]; then
  echo "Fix the FAIL lines. A function that is locked (401) is GOOD; 404 means it was not deployed; 5xx means it crashed."
  exit 1
fi
echo "All functions are deployed and locked as intended. This is NOT proof that Viva, AADE or Resend are connected."
