#!/usr/bin/env bash
# =====================================================================
# AURA ACADEMY: Viva payments + Viva Fiscal setup (DEMO and LIVE kept apart)
#
# Run from the PROJECT ROOT (the folder that contains supabase/config.toml), after
#   * installing the Supabase CLI and running `supabase login`
#   * applying the SQL migrations (see docs/VIVA_FISCAL_AADE_SETUP.md, section 6)
#
#   scripts/viva-setup.sh               interactive setup
#   scripts/viva-setup.sh --dry-run     shows what it would do; changes NOTHING, calls nothing
#   scripts/viva-setup.sh --status      read-only: which secrets exist (names only) + live checks
#   scripts/viva-setup.sh --deploy-only deploy the functions and run the checks, touch no secret
#
# How DEMO and LIVE stay apart
#   * Viva payment credentials live under different secret names:
#       DEMO -> VIVA_SANDBOX_*      LIVE -> VIVA_PRODUCTION_*
#     Storing one set NEVER reads, changes or deletes the other.
#   * Which environment the SITE uses is a separate, explicit step ("activate"): it sets VIVA_ENV and
#     FISCAL_ENVIRONMENT together, plus the fiscal values (AFM, series, case codes, VAT) of that environment only.
#   * The non-secret fiscal values of each environment are kept in .aura-setup/fiscal-demo.profile and
#     .aura-setup/fiscal-live.profile (local, chmod 600, git-ignored). Secrets are never written to files
#     except a temporary env-file that is deleted at once.
#   * Activating LIVE needs: a complete LIVE profile, the typed words LIVE and ACCOUNTANT-CONFIRMED.
#
# It prints NO secret. It never creates a payment and never sends a fiscal document.
# =====================================================================
set -euo pipefail

DRY=0; STATUS_ONLY=0; DEPLOY_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY=1 ;;
    --status) STATUS_ONLY=1 ;;
    --deploy-only) DEPLOY_ONLY=1 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (use --help)"; exit 2 ;;
  esac
done

die() { echo "ERROR: $*" >&2; exit 1; }
say() { echo "$*"; }
dry() { echo "[dry-run] $*"; }

ask() { # ask "Prompt" VAR default
  local prompt="$1" var="$2" def="${3:-}" ans
  if [ -n "$def" ]; then read -rp "$prompt [$def]: " ans; ans="${ans:-$def}"; else read -rp "$prompt: " ans; fi
  printf -v "$var" '%s' "$ans"
}
ask_secret() { local prompt="$1" var="$2" ans; read -rsp "$prompt (hidden): " ans; echo; printf -v "$var" '%s' "$ans"; }

safe_value() { # reject empty / quote / newline / space-only values
  case "$1" in ""|*"'"*|*$'\n'*|*$'\r'*) return 1 ;; esac
  [ -n "${1//[[:space:]]/}" ]
}

for tool in curl sed awk; do command -v "$tool" >/dev/null 2>&1 || die "Missing tool: $tool"; done
if [ "$DRY" = "0" ]; then command -v supabase >/dev/null 2>&1 || die "Missing tool: supabase (brew install supabase/tap/supabase)"; fi
[ -f supabase/config.toml ] || die "Run this from the project root (supabase/config.toml not found)."

PROJECT_REF="$(sed -n 's/^project_id[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' supabase/config.toml | head -1)"
[ -n "$PROJECT_REF" ] || die "Could not read project_id from supabase/config.toml"
BASE_URL="https://${PROJECT_REF}.supabase.co/functions/v1"
say "Supabase project: ${PROJECT_REF}"
[ "$DRY" = "1" ] && say "DRY-RUN: nothing will be changed or called."

PROFILE_DIR=".aura-setup"
umask 077
mkdir -p "$PROFILE_DIR"
if [ -f .gitignore ] && ! grep -qx "$PROFILE_DIR/" .gitignore 2>/dev/null && ! grep -qx "$PROFILE_DIR" .gitignore 2>/dev/null; then
  say "WARNING: add '$PROFILE_DIR/' to .gitignore (it holds your fiscal profiles)."
fi

# ---------------------------------------------------------------- environment mapping
env_prefix()   { case "$1" in demo) echo "VIVA_SANDBOX_" ;; live) echo "VIVA_PRODUCTION_" ;; esac; }
env_viva()     { case "$1" in demo) echo "sandbox" ;; live) echo "production" ;; esac; }
env_host()     { case "$1" in demo) echo "https://demo.vivapayments.com" ;; live) echo "https://www.vivapayments.com" ;; esac; }
env_label()    { case "$1" in demo) echo "DEMO (test payments)" ;; live) echo "LIVE (REAL MONEY, real fiscal documents)" ;; esac; }
profile_path() { echo "$PROFILE_DIR/fiscal-$1.profile"; }

secret_names() {
  [ "$DRY" = "1" ] && return 0
  supabase secrets list --project-ref "$PROJECT_REF" 2>/dev/null | grep -oE '\b[A-Z][A-Z0-9_]{3,}\b' | sort -u || true
}

have_secret() { printf '%s\n' "$SECRET_NAMES" | grep -qx "$1"; }
SECRET_NAMES="$(secret_names)"

show_status() {
  say; say "== Secrets present in Supabase (names only) =="
  local e p name missing
  for e in demo live; do
    p="$(env_prefix "$e")"; missing=""
    for name in CLIENT_ID CLIENT_SECRET SOURCE_CODE WEBHOOK_KEY MERCHANT_ID API_KEY; do
      have_secret "${p}${name}" || missing="$missing ${p}${name}"
    done
    if [ -z "$missing" ]; then say "  $(env_label "$e") payment credentials: complete"
    else say "  $(env_label "$e") payment credentials: MISSING:$missing"; fi
    if [ -f "$(profile_path "$e")" ]; then say "  $(env_label "$e") fiscal profile: saved locally"
    else say "  $(env_label "$e") fiscal profile: not created yet"; fi
  done
  for name in VIVA_ENV FISCAL_ENVIRONMENT FISCAL_MERCHANT_VAT FISCAL_SERIES FISCAL_SALE_ACCEPTED_FT_STATES \
              FISCAL_SALE_RECEIPT_CASE FISCAL_INVOICE_RECEIPT_CASE FISCAL_PAY_ITEM_CASE FISCAL_CRON_SECRET FISCAL_ISSUE_SINCE \
              RESEND_API_KEY RESEND_FROM_EMAIL CRON_SECRET WAIVER_REQUIRED; do
    have_secret "$name" && say "  set:     $name" || say "  MISSING: $name"
  done
}

run_checks() {
  say; say "== Checking the deployment (read-only calls) =="
  local fail=0 wh code
  wh="$(curl -sS "${BASE_URL}/viva-webhook" || true)"
  case "$wh" in *'"Key":"'?*) say "  OK: viva-webhook answers Viva's verification request." ;; *) say "  NOT OK: viva-webhook did not return a key (${wh:0:60})."; fail=1 ;; esac
  code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${BASE_URL}/viva-renew" || true)"
  [ "$code" = "401" ] && say "  OK: viva-renew is locked (401)." || { say "  NOT OK: viva-renew answered $code (expected 401)."; fail=1; }
  code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "${BASE_URL}/verify-viva-payment" || true)"
  [ "$code" = "400" ] && say "  OK: verify-viva-payment reachable (400 on empty body)." || { say "  NOT OK: verify-viva-payment answered $code (expected 400)."; fail=1; }
  for fn in fiscal-email-worker fiscal-sweep waiver-sweep; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${BASE_URL}/${fn}" || true)"
    [ "$code" = "401" ] && say "  OK: $fn is locked without the cron secret (401)." || { say "  NOT OK: $fn answered $code (expected 401; not deployed?)."; fail=1; }
  done
  for fn in fiscal-issue-sale mydata-issue; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "${BASE_URL}/${fn}" || true)"
    case "$code" in 401) say "  OK: $fn rejects callers without the service key (401)." ;; *) say "  NOT OK: $fn answered $code (expected 401)."; fail=1 ;; esac
  done
  for fn in fiscal-admin-actions mydata-admin fiscal-engine-admin; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "${BASE_URL}/${fn}" || true)"
    case "$code" in 401|403) say "  OK: $fn rejects anonymous callers ($code)." ;; *) say "  NOT OK: $fn answered $code (expected 401/403)."; fail=1 ;; esac
  done
  return $fail
}

if [ "$STATUS_ONLY" = "1" ]; then
  show_status
  if [ "$DRY" = "1" ]; then dry "would run the live checks"; else run_checks || true; fi
  exit 0
fi

echo
if [ "$DRY" = "0" ]; then
  read -rp "Is '${PROJECT_REF}' the right Supabase project? (y/N): " OKREF
  [ "$OKREF" = "y" ] || die "Cancelled."
fi

ENV_FILE=""
cleanup() { [ -n "$ENV_FILE" ] && rm -f "$ENV_FILE"; true; }
trap cleanup EXIT
new_env_file() { ENV_FILE="$(mktemp)"; chmod 600 "$ENV_FILE"; }
push_env_file() {
  if [ "$DRY" = "1" ]; then dry "would run: supabase secrets set --env-file <temp file with $(grep -c . "$ENV_FILE") values> --project-ref $PROJECT_REF"
  else supabase secrets set --env-file "$ENV_FILE" --project-ref "$PROJECT_REF"; fi
  rm -f "$ENV_FILE"; ENV_FILE=""
}
emit() { printf "%s='%s'\n" "$1" "$2" >> "$ENV_FILE"; }

# ---------------------------------------------------------------- 1. payment credentials, per environment
store_payment_credentials() {
  local e="$1" p host merchant apikey client_id client_secret source_code key_json webhook_key
  p="$(env_prefix "$e")"; host="$(env_host "$e")"
  say; say "== Viva PAYMENT credentials for $(env_label "$e") =="
  say "   Stored under ${p}* only. The other environment is not touched."
  if [ "$e" = "live" ]; then
    read -rp "These are REAL credentials of the PRODUCTION Viva account. Type LIVE to continue: " a
    [ "$a" = "LIVE" ] || { say "Skipped."; return 0; }
  fi
  ask "Merchant ID" merchant
  ask_secret "API key" apikey
  ask "Smart Checkout Client ID" client_id
  ask_secret "Smart Checkout Client Secret" client_secret
  ask "Payment source code" source_code
  for v in "$merchant" "$apikey" "$client_id" "$client_secret" "$source_code"; do
    safe_value "$v" || die "A value is empty or contains a quote / line break."
  done
  if [ "$DRY" = "1" ]; then
    dry "would ask ${host} for the webhook key (proves the credentials belong to the $e account) and save ${p}CLIENT_ID, _CLIENT_SECRET, _SOURCE_CODE, _WEBHOOK_KEY, _MERCHANT_ID, _API_KEY"
    return 0
  fi
  say "  asking Viva (${host}) for the webhook key..."
  key_json="$(curl -sS -f -u "${merchant}:${apikey}" "${host}/api/messages/config/token")" \
    || die "Viva refused the request. These Merchant ID / API key do not belong to the $e account."
  webhook_key="$(printf '%s' "$key_json" | sed -n 's/.*"Key"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
  [ -n "$webhook_key" ] || die "Unexpected answer from Viva (no Key found)."
  new_env_file
  emit "${p}CLIENT_ID" "$client_id"; emit "${p}CLIENT_SECRET" "$client_secret"; emit "${p}SOURCE_CODE" "$source_code"
  emit "${p}WEBHOOK_KEY" "$webhook_key"; emit "${p}MERCHANT_ID" "$merchant"; emit "${p}API_KEY" "$apikey"
  push_env_file
  say "  saved (values not shown)."
}

# ---------------------------------------------------------------- 2. fiscal profile (non-secret), per environment
PROFILE_KEYS="FISCAL_MERCHANT_VAT FISCAL_SERIES FISCAL_SALE_ACCEPTED_FT_STATES FISCAL_SALE_RECEIPT_CASE FISCAL_INVOICE_RECEIPT_CASE FISCAL_PAY_ITEM_CASE FISCAL_VAT_RATE_SUBSCRIPTION FISCAL_CHARGE_CASE_SUBSCRIPTION FISCAL_VAT_RATE_RENEWAL FISCAL_CHARGE_CASE_RENEWAL FISCAL_VAT_RATE_UPGRADE FISCAL_CHARGE_CASE_UPGRADE FISCAL_VAT_RATE_BOOK FISCAL_CHARGE_CASE_BOOK FISCAL_VAT_RATE_SEMINAR FISCAL_CHARGE_CASE_SEMINAR FISCAL_ISSUER_LEGAL_NAME FISCAL_ISSUER_ADDRESS FISCAL_ISSUER_TAX_OFFICE"

profile_get() { [ -f "$(profile_path "$1")" ] && sed -n "s/^$2='\(.*\)'\$/\1/p" "$(profile_path "$1")" | head -1 || true; }

edit_fiscal_profile() {
  local e="$1" file key cur val
  file="$(profile_path "$e")"
  say; say "== Fiscal profile for $(env_label "$e") (non-secret, saved in $file) =="
  say "   Defaults shown in [brackets] come from Viva's published samples. They are SUGGESTIONS:"
  say "   VAT rate and case codes per product MUST be confirmed with your accountant (docs/VIVA_FISCAL_AADE_SETUP.md, section 8)."
  : > "$file"; chmod 600 "$file"
  for key in $PROFILE_KEYS; do
    cur="$(profile_get "$e" "$key")"
    case "$key" in
      FISCAL_SALE_ACCEPTED_FT_STATES) [ -n "$cur" ] || cur="0" ;;
      FISCAL_SALE_RECEIPT_CASE)       [ -n "$cur" ] || cur="5139205309155770369" ;;
      FISCAL_INVOICE_RECEIPT_CASE)    [ -n "$cur" ] || cur="5139205309155774466" ;;
      FISCAL_PAY_ITEM_CASE)           [ -n "$cur" ] || cur="5139205309155246082" ;;
    esac
    case "$key" in
      FISCAL_MERCHANT_VAT) ask "AFM of the business (9 digits)${e:+ for $e}" val "$cur"; [[ "$val" =~ ^[0-9]{9}$ ]] || die "AFM must be 9 digits." ;;
      FISCAL_SERIES)       ask "Document series (1-20 of A-Z a-z 0-9 _ -)" val "$cur"; [[ "$val" =~ ^[A-Za-z0-9_-]{1,20}$ ]] || die "Invalid series." ;;
      FISCAL_VAT_RATE_*)   ask "$key (hundredths of a percent, 2400 = 24%)" val "$cur"; [[ "$val" =~ ^[0-9]{1,5}$ ]] || die "Must be a whole number." ;;
      FISCAL_*CASE*|FISCAL_SALE_ACCEPTED_FT_STATES)
                           ask "$key" val "$cur"; [[ "$val" =~ ^[0-9,]+$ ]] || die "Digits only." ;;
      *)                   ask "$key" val "$cur" ;;
    esac
    safe_value "$val" || die "Empty values or quotes are not allowed."
    printf "%s='%s'\n" "$key" "$val" >> "$file"
  done
  say "  profile saved."
}

profile_complete() { local k; for k in $PROFILE_KEYS; do [ -n "$(profile_get "$1" "$k")" ] || { echo "$k"; return 1; }; done; return 0; }

# ---------------------------------------------------------------- 3. activate an environment
activate_environment() {
  local e="$1" k v since missing p cron_new=0
  p="$(env_prefix "$e")"
  missing="$(profile_complete "$e" || true)"
  [ -z "$missing" ] || die "The $e fiscal profile is incomplete ($missing). Create it first."
  for k in CLIENT_ID CLIENT_SECRET SOURCE_CODE WEBHOOK_KEY MERCHANT_ID; do
    [ "$DRY" = "1" ] || have_secret "${p}${k}" || die "${p}${k} is not stored. Store the $e payment credentials first."
  done
  if [ "$e" = "live" ]; then
    say; say "!!! LIVE: customers will really be charged and REAL fiscal documents will be sent to AADE. !!!"
    say "    Only continue when (1) the accountant confirmed the VAT/case values in the LIVE profile,"
    say "    (2) Viva Fiscal is enabled for the production account and the Start Receipt was sent,"
    say "    (3) the gov.gr authorisation and the AADE provider declaration are done."
    read -rp "Type LIVE: " a1; [ "$a1" = "LIVE" ] || die "Cancelled."
    read -rp "Type ACCOUNTANT-CONFIRMED: " a2; [ "$a2" = "ACCOUNTANT-CONFIRMED" ] || die "Cancelled."
    ask "First payment date to fiscalise in LIVE (YYYY-MM-DD, nothing older is issued)" since ""
  else
    ask "First payment date to fiscalise in DEMO (YYYY-MM-DD)" since "$(date -u +%Y-%m-%d)"
  fi
  [[ "$since" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || die "Date must look like 2026-12-01."

  new_env_file
  emit VIVA_ENV "$(env_viva "$e")"
  emit FISCAL_ENVIRONMENT "$e"
  for k in $PROFILE_KEYS; do v="$(profile_get "$e" "$k")"; emit "$k" "$v"; done
  emit FISCAL_ISSUE_SINCE "${since}T00:00:00Z"
  if [ "$DRY" = "0" ] && have_secret FISCAL_CRON_SECRET; then :; else
    emit FISCAL_CRON_SECRET "$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"; cron_new=1
  fi
  if [ "$DRY" = "0" ] && have_secret CRON_SECRET; then :; else
    emit CRON_SECRET "$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  fi
  push_env_file
  say "  $(env_label "$e") is now the ACTIVE environment for payments and fiscal documents."
  [ "$cron_new" = "1" ] && say "  A new FISCAL_CRON_SECRET was created: regenerate fiscal-cron.sql (menu option 6)."
  return 0
}

# ---------------------------------------------------------------- 4. Resend
configure_resend() {
  local key from name
  say; say "== Resend (customer email) =="
  say "   Without a verified domain Resend only delivers to YOUR OWN account address (from onboarding@resend.dev)."
  say "   Customers will NOT receive anything until a domain is verified. See docs/EMAIL_RECEIPTS.md."
  ask_secret "RESEND_API_KEY (re_...)" key
  ask "RESEND_FROM_EMAIL (an address on your VERIFIED domain, e.g. receipts@yourdomain.gr)" from ""
  ask "RESEND_FROM_NAME" name "AURA Academy"
  for v in "$key" "$from" "$name"; do safe_value "$v" || die "Empty values or quotes are not allowed."; done
  case "$from" in *@resend.dev) say "  NOTE: resend.dev works only for emails to your own Resend account address." ;; esac
  new_env_file; emit RESEND_API_KEY "$key"; emit RESEND_FROM_EMAIL "$from"; emit RESEND_FROM_NAME "$name"; push_env_file
  say "  saved (values not shown)."
}

# ---------------------------------------------------------------- 5. deploy
deploy_all() {
  say; say "== Deploying functions =="
  local fn
  for fn in create-viva-checkout viva-webhook viva-renew verify-viva-payment viva-health create-book-checkout create-online-checkout \
            fiscal-issue-sale fiscal-email-worker fiscal-sweep waiver-sweep mydata-issue; do
    if [ ! -d "supabase/functions/$fn" ]; then say "  skipped $fn (folder not found)"; continue; fi
    if [ "$DRY" = "1" ]; then dry "would deploy $fn (--no-verify-jwt: it authenticates callers itself)"; else
      supabase functions deploy "$fn" --no-verify-jwt --project-ref "$PROJECT_REF"; fi
  done
  for fn in change-plan cancel-subscription fiscal-admin-actions mydata-admin fiscal-engine-admin; do
    if [ ! -d "supabase/functions/$fn" ]; then say "  skipped $fn (folder not found)"; continue; fi
    if [ "$DRY" = "1" ]; then dry "would deploy $fn (JWT verification ON)"; else
      supabase functions deploy "$fn" --project-ref "$PROJECT_REF"; fi
  done
}

# ---------------------------------------------------------------- 6. cron SQL (contains a secret)
write_cron_sql() {
  local secret
  say; say "== Scheduling file =="
  if [ "$DRY" = "1" ]; then dry "would write ./fiscal-cron.sql (fiscal-sweep + fiscal-email-worker + waiver-sweep every minute)"; return 0; fi
  say "  Supabase never shows secret values, so the FISCAL_CRON_SECRET must be typed here to build the schedule."
  say "  (If you did not just create it, set a new one: supabase secrets set FISCAL_CRON_SECRET=<new> and type the same value.)"
  ask_secret "FISCAL_CRON_SECRET" secret
  safe_value "$secret" || die "Empty or unsafe value."
  ( umask 077; cat > ./fiscal-cron.sql <<SQL
-- Run ONCE in the Supabase SQL editor, then DELETE this file (it contains a secret).
-- Needs the pg_cron and pg_net extensions (Dashboard > Database > Extensions).
select cron.schedule('fiscal-sweep', '* * * * *', \$\$
  select net.http_post(url := '${BASE_URL}/fiscal-sweep',
    headers := jsonb_build_object('Content-Type','application/json','x-fiscal-cron-secret','${secret}'),
    body := '{}'::jsonb, timeout_milliseconds := 55000);
\$\$);
select cron.schedule('fiscal-email-worker', '* * * * *', \$\$
  select net.http_post(url := '${BASE_URL}/fiscal-email-worker',
    headers := jsonb_build_object('Content-Type','application/json','x-fiscal-cron-secret','${secret}'),
    body := '{}'::jsonb, timeout_milliseconds := 55000);
\$\$);
select cron.schedule('waiver-sweep', '* * * * *', \$\$
  select net.http_post(url := '${BASE_URL}/waiver-sweep',
    headers := jsonb_build_object('Content-Type','application/json','x-fiscal-cron-secret','${secret}'),
    body := '{}'::jsonb, timeout_milliseconds := 55000);
\$\$);
-- Stop everything fiscal at any time:
--   select cron.unschedule('fiscal-sweep'); select cron.unschedule('fiscal-email-worker'); select cron.unschedule('waiver-sweep');
SQL
  )
  say "  wrote ./fiscal-cron.sql. Run it in the SQL editor, then delete it."
}

# ================================================================= main flow
if [ "$DEPLOY_ONLY" = "0" ]; then
  say; say "What do you want to do? (you can run this script again for the other environment)"
  while true; do
    say
    say "  1) Store Viva PAYMENT credentials   2) Edit fiscal profile   3) ACTIVATE an environment"
    say "  4) Resend email settings            5) Deploy functions + checks   6) Write cron file   7) Status   q) Quit"
    read -rp "Choose: " choice
    case "$choice" in
      1) ask "Which environment? (demo/live)" ENVSEL ""; case "$ENVSEL" in demo|live) store_payment_credentials "$ENVSEL" ;; *) say "Type demo or live." ;; esac ;;
      2) ask "Which environment? (demo/live)" ENVSEL ""; case "$ENVSEL" in demo|live) edit_fiscal_profile "$ENVSEL" ;; *) say "Type demo or live." ;; esac ;;
      3) ask "Activate which environment? (demo/live)" ENVSEL ""; case "$ENVSEL" in demo|live) activate_environment "$ENVSEL" ;; *) say "Type demo or live." ;; esac ;;
      4) configure_resend ;;
      5) deploy_all; if [ "$DRY" = "1" ]; then dry "would run the live checks"; else run_checks || say "Some checks failed: read the messages above."; fi ;;
      6) write_cron_sql ;;
      7) show_status ;;
      q|Q) break ;;
      *) say "Choose 1-7 or q." ;;
    esac
    [ "$DRY" = "1" ] && [ "${DRYONCE:-}" = "1" ] && break
  done
else
  deploy_all
  if [ "$DRY" = "1" ]; then dry "would run the live checks"; else run_checks || say "Some checks failed."; fi
fi

cat <<DONE

Finished. Next steps are in docs/VIVA_FISCAL_AADE_SETUP.md:
  - Viva dashboard: success/failure URLs, webhook, "Allow recurring payments via API".
  - Viva Fiscal: AllowFiscalization role, Start Receipt, Zero Receipt, gov.gr + AADE provider declaration (LIVE).
  - Run ./fiscal-cron.sql once in the SQL editor if you created it, then delete it.
DONE
