#!/usr/bin/env python3
"""Phase 8: wires the withdrawal-waiver consent into create-viva-checkout and change-plan.

Exact find-and-replace of snippets taken from the files as pasted by the owner. If a snippet is not found exactly once,
that FILE is left completely untouched. Safe to run twice.

The server only ENFORCES the consent when the secret WAIVER_REQUIRED is "true". Until the frontend sends `waiver`
(src/components/aura/WaiverConsent.tsx), leave it unset: with it unset the checkout behaves exactly as before, and a
valid consent that IS sent is recorded.

    python3 scripts/apply-phase8-patches.py --check
    python3 scripts/apply-phase8-patches.py
"""
import re
import sys
from pathlib import Path

CHECK = "--check" in sys.argv
ROOT = Path(__file__).resolve().parent.parent

PATCHES = {}

PATCHES["supabase/functions/create-viva-checkout/index.ts"] = [
    ("_shared/waiver/consent.ts", 'import { createClient } from "npm:@supabase/supabase-js@^2";\n',
     'import { createClient } from "npm:@supabase/supabase-js@^2";\nimport { precheckWaiver, recordWaiver } from "../_shared/waiver/consent.ts";\nimport { createWaiverStore } from "../_shared/waiver/store.ts";\n', 1),
    ("waiverInput = parsed?.waiver;", '  let planId: unknown;\n  try {\n    planId = (JSON.parse(await req.text()) as { planId?: unknown })?.planId;\n  } catch {',
     '  let planId: unknown;\n  let waiverInput: unknown;\n  try {\n    const parsed = JSON.parse(await req.text()) as { planId?: unknown; waiver?: unknown };\n    planId = parsed?.planId;\n    waiverInput = parsed?.waiver;\n  } catch {', 1),
    ("const waiverEnforced", '  if (!isPlanId(planId)) return json({ error: "Unknown plan" }, 400);\n',
     '''  if (!isPlanId(planId)) return json({ error: "Unknown plan" }, 400);

  // Waiver of the right of withdrawal (digital content). Enforced only when WAIVER_REQUIRED=true, so deploying this before the
  // frontend sends `waiver` cannot break checkout. Rejected here, BEFORE any order exists.
  const waiverEnforced = Deno.env.get("WAIVER_REQUIRED") === "true";
  if (waiverEnforced) {
    const pre = precheckWaiver(waiverInput as never);
    if (pre) return json({ error: pre, code: pre }, 400);
  }
''', 1),
    ("const recordForOrder", '  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });\n\n  try {\n    // 3. Is this user allowed to use Viva right now? (feature flag / pilot)',
     '''  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  /** Stores the consent for this order. Returns a Response only when enforced and the consent could not be stored. */
  const recordForOrder = async (orderId: string): Promise<Response | null> => {
    if (precheckWaiver(waiverInput as never)) return null; // nothing valid was sent (and not enforced, or we would have stopped above)
    try {
      const r = await recordWaiver(createWaiverStore(admin), { userId: user.id, sourceType: "billing_order", sourceId: orderId }, waiverInput as never);
      if (!r.ok && waiverEnforced) return json({ error: r.error, code: r.error }, 400);
    } catch (err) {
      console.error("waiver not recorded:", err instanceof Error ? err.message : "unknown");
      if (waiverEnforced) return json({ error: "Could not record your consent." }, 500);
    }
    return null;
  };

  try {
    // 3. Is this user allowed to use Viva right now? (feature flag / pilot)''', 1),
    ("const gate = await recordForOrder(String(reusable.id));", '    if (reusable?.viva_order_code) {\n      return json({\n        redirectUrl: checkoutRedirectUrl(cfg, String(reusable.viva_order_code)),',
     '    if (reusable?.viva_order_code) {\n      const gate = await recordForOrder(String(reusable.id));\n      if (gate) return gate;\n      return json({\n        redirectUrl: checkoutRedirectUrl(cfg, String(reusable.viva_order_code)),', 1),
    ("waiver_not_recorded", '    // 8. Ask Viva for a payment order (amount = the database price).\n',
     '''    {
      const gate = await recordForOrder(String(order.id));
      if (gate) {
        await admin.from("billing_orders").update({ status: "failed", failure_reason: "waiver_not_recorded" }).eq("id", order.id);
        return gate;
      }
    }

    // 8. Ask Viva for a payment order (amount = the database price).
''', 1),
]

PATCHES["supabase/functions/change-plan/index.ts"] = [
    ("_shared/waiver/consent.ts", 'import { invoicePaymentIntentId, recordInvoice, syncSubscription } from "../_shared/billing.ts";\n',
     'import { invoicePaymentIntentId, recordInvoice, syncSubscription } from "../_shared/billing.ts";\nimport { precheckWaiver, recordWaiver } from "../_shared/waiver/consent.ts";\nimport { createWaiverStore } from "../_shared/waiver/store.ts";\n', 1),
    ("waiver?: unknown }", '  let body: { planId?: unknown; preview?: unknown };\n',
     '  let body: { planId?: unknown; preview?: unknown; waiver?: unknown };\n', 1),
    ('sourceType: "plan_upgrade"', '    if (RANK[targetPlanId] <= RANK[currentPlanId]) {\n      return json({ error: "You can only upgrade to a higher plan." }, 400);\n    }\n',
     '''    if (RANK[targetPlanId] <= RANK[currentPlanId]) {
      return json({ error: "You can only upgrade to a higher plan." }, 400);
    }

    // Waiver of the right of withdrawal (digital content). A preview changes nothing, so it needs no consent. Enforced only when
    // WAIVER_REQUIRED=true. The upgrade order is created inside _shared/viva-upgrade.ts (or Stripe), so the consent is keyed by
    // its own request id (source_type "plan_upgrade") and stored BEFORE any money moves.
    if (!previewOnly) {
      const waiverEnforced = Deno.env.get("WAIVER_REQUIRED") === "true";
      const pre = precheckWaiver(body.waiver as never);
      if (pre && waiverEnforced) return json({ error: pre, code: pre }, 400);
      if (!pre) {
        try {
          const r = await recordWaiver(
            createWaiverStore(admin),
            { userId: user.id, sourceType: "plan_upgrade", sourceId: crypto.randomUUID() },
            body.waiver as never,
          );
          if (!r.ok && waiverEnforced) return json({ error: r.error, code: r.error }, 400);
        } catch (err) {
          console.error("waiver not recorded:", err instanceof Error ? err.message : "unknown");
          if (waiverEnforced) return json({ error: "Could not record your consent." }, 500);
        }
      }
    }
''', 1),
]


def convert_eol(s: str, crlf: bool) -> str:
    return s.replace("\n", "\r\n") if crlf else s


def apply_file(rel: str, patches) -> bool:
    path = ROOT / rel
    if not path.exists():
        print(f"  MISSING FILE {rel}")
        return False
    raw = path.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw
    ok = True
    changed = 0
    for marker, old, new, count in patches:
        marker_c = convert_eol(marker, crlf)
        if marker_c in text:
            print(f"  already applied: {marker[:48]!r}")
            continue
        new_c = convert_eol(new, crlf)
        if isinstance(old, tuple):  # regex patch
            matches = list(re.finditer(old[1], text, flags=re.S))
            if len(matches) != 1:
                print(f"  NOT FOUND (regex matched {len(matches)}x): {marker[:60]!r}")
                ok = False
                continue
            m = matches[0]
            text = text[: m.start()] + new_c + text[m.end():]
            changed += 1
            continue
        old_c = convert_eol(old, crlf)
        found = text.count(old_c)
        if found != count:
            print(f"  NOT FOUND (expected {count}x, found {found}x): {old.strip().splitlines()[0][:80]!r}")
            ok = False
            continue
        text = text.replace(old_c, new_c)
        changed += 1
    if not ok:
        print(f"  -> {rel}: left UNTOUCHED (an anchor did not match)")
        return False
    if changed and not CHECK:
        path.write_bytes(text.encode("utf-8"))
    print(f"  -> {rel}: {'would change' if CHECK else 'changed'} {changed} edit(s)" if changed else f"  -> {rel}: nothing to do")
    return True


def main() -> int:
    failed = []
    for rel, patches in PATCHES.items():
        print(rel)
        if not apply_file(rel, patches):
            failed.append(rel)
    if failed:
        print("\nFAILED files (not modified):", ", ".join(failed))
        print("The repository file differs from the version the patch was written against. Send me that file.")
        return 1
    print("\nAll edits " + ("verified." if CHECK else "applied."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
