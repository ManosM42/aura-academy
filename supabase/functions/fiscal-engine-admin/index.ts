// ADMIN ONLY. The accountant's window onto the fiscal engine: registry, VAT configuration, decision simulator and records.
//
// Actions (POST { action, ... }):
//   overview             versions in use, whether an approved configuration exists, counts of decisions / corrections / refunds / consents
//   registry             the document registry (read only)
//   get_vat_config       the active (latest approved) configuration, and the list of versions
//   save_vat_config      { config, confirm: "CONFIRMED BY ACCOUNTANT" }  validates strictly, then stores a NEW immutable version
//   simulate             { input }  runs the VAT decision engine against the active configuration. Stores NOTHING, issues NOTHING.
//   list_decisions       { status?, limit? }
//   list_corrections     { status?, limit? }
//   list_refunds         { limit? }
//   list_consents        { limit? }
//
// Authorization: requireFiscalAdmin() (JWT + public.fiscal_is_admin()). The service-role client never leaves this function.
// A stored configuration is never edited: a change is a new version, and every save is written to mydata_audit_log.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireFiscalAdmin, fiscalCors, FiscalAdminAuthError } from "../_shared/fiscal/auth.ts";
import { errorResponse, HttpError, jsonResponse, logEvent, readJsonObject } from "../_shared/fiscal/util.ts";
import { DOCUMENT_TYPES, REGISTRY_VERSION } from "../_shared/fiscal-engine/registry.ts";
import { RULES_VERSION, decideVat } from "../_shared/fiscal-engine/vat-engine.ts";
import type { CustomerKind, Product, VatConfig, VatIdStatus, VatInput } from "../_shared/fiscal-engine/vat-engine.ts";
import { PRODUCTS, validateVatConfig } from "../_shared/fiscal-engine/config-validation.ts";
import { athensDate } from "../_shared/mydata/issue.ts";

const ACTIONS = ["overview", "registry", "get_vat_config", "save_vat_config", "simulate", "list_decisions", "list_corrections", "list_refunds", "list_consents"] as const;
type Action = (typeof ACTIONS)[number];
const CONFIRM_SAVE = "CONFIRMED BY ACCOUNTANT";
const VAT_STATUSES: readonly VatIdStatus[] = ["NOT_PROVIDED", "VALID", "INVALID", "UNVERIFIED"];
const KINDS: readonly CustomerKind[] = ["INDIVIDUAL", "BUSINESS"];

function oneOf<T extends string>(value: unknown, allowed: readonly T[], key: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new HttpError(400, "validation", `${key} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function limitOf(body: Record<string, unknown>): number {
  return typeof body.limit === "number" && Number.isInteger(body.limit) ? Math.min(200, Math.max(1, body.limit)) : 50;
}

/** Latest APPROVED configuration for the rules and registry versions that are deployed. Older rule versions need re-approval. */
async function activeConfig(db: SupabaseClient): Promise<{ config: VatConfig; version: string; approvedAt: string } | null> {
  const { data, error } = await db.from("fiscal_engine_versions").select("config_version,config,approved_at")
    .eq("registry_version", REGISTRY_VERSION).eq("rules_version", RULES_VERSION).not("approved_at", "is", null)
    .order("approved_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("fiscal_engine_versions select failed");
  if (!data) return null;
  const checked = validateVatConfig(data.config);
  if (!checked.ok) return null; // a stored configuration that no longer validates is never used
  return { config: checked.config, version: String(data.config_version), approvedAt: String(data.approved_at) };
}

async function count(db: SupabaseClient, table: string, filter?: [string, string]): Promise<number> {
  let q = db.from(table).select("id", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: n, error } = await q;
  if (error) throw new Error(`${table} count failed`);
  return n ?? 0;
}

async function list(db: SupabaseClient, table: string, columns: string, body: Record<string, unknown>, order: string, statuses?: readonly string[]) {
  let q = db.from(table).select(columns).order(order, { ascending: false }).limit(limitOf(body));
  if (statuses && body.status !== undefined) q = q.eq("status", oneOf(body.status, statuses, "status"));
  const { data, error } = await q;
  if (error) throw new Error(`${table} list failed`);
  return data;
}

function simulationInput(raw: unknown): VatInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new HttpError(400, "validation", "input must be an object");
  const i = raw as Record<string, unknown>;
  const c = (typeof i.customer === "object" && i.customer !== null ? i.customer : {}) as Record<string, unknown>;
  const today = athensDate(new Date());
  const date = i.transactionDate === undefined ? today : i.transactionDate;
  if (typeof date !== "string") throw new HttpError(400, "validation", "transactionDate must be YYYY-MM-DD");
  const bool = (v: unknown, key: string): boolean | undefined => {
    if (v === undefined) return undefined;
    if (typeof v !== "boolean") throw new HttpError(400, "validation", `${key} must be true or false`);
    return v;
  };
  return {
    product: oneOf<Product>(i.product, PRODUCTS, "product"),
    transactionDate: date,
    today,
    goodsShipped: bool(i.goodsShipped, "goodsShipped"),
    specialTerritory: bool(i.specialTerritory, "specialTerritory"),
    customer: {
      country: typeof c.country === "string" ? c.country.slice(0, 8) : "",
      kind: oneOf<CustomerKind>(c.kind, KINDS, "customer.kind"),
      vatId: typeof c.vatId === "string" ? c.vatId.slice(0, 30) : undefined,
      vatIdStatus: oneOf<VatIdStatus>(c.vatIdStatus, VAT_STATUSES, "customer.vatIdStatus"),
      businessEvidence: bool(c.businessEvidence, "customer.businessEvidence"),
    },
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const cors = fiscalCors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" }, cors);

  let admin: { userId: string };
  try {
    admin = await requireFiscalAdmin(req);
  } catch (err) {
    return errorResponse(err, cors);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return jsonResponse(500, { error: "config", message: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing" }, cors);
  const db = createClient(url, key, { auth: { persistSession: false } });

  try {
    const body = await readJsonObject(req);
    const action = oneOf<Action>(body.action, ACTIONS, "action");

    switch (action) {
      case "overview": {
        const active = await activeConfig(db);
        return jsonResponse(200, {
          registry_version: REGISTRY_VERSION,
          rules_version: RULES_VERSION,
          active_config_version: active?.version ?? null,
          active_config_approved_at: active?.approvedAt ?? null,
          counts: {
            decisions: await count(db, "fiscal_tax_decisions"),
            decisions_review_required: await count(db, "fiscal_tax_decisions", ["status", "REVIEW_REQUIRED"]),
            corrections_planned: await count(db, "fiscal_corrections", ["status", "planned"]),
            refunds: await count(db, "fiscal_payment_refunds"),
            consents: await count(db, "withdrawal_waiver_consents"),
          },
        }, cors);
      }

      case "registry":
        return jsonResponse(200, { registry_version: REGISTRY_VERSION, rules_version: RULES_VERSION, documents: DOCUMENT_TYPES }, cors);

      case "get_vat_config": {
        const active = await activeConfig(db);
        const versions = await list(db, "fiscal_engine_versions", "config_version,registry_version,rules_version,approved_by,approved_at,created_at", { limit: 50 }, "created_at");
        return jsonResponse(200, { active: active ? { version: active.version, approved_at: active.approvedAt, config: active.config } : null, versions }, cors);
      }

      case "save_vat_config": {
        if (body.confirm !== CONFIRM_SAVE) throw new HttpError(400, "confirmation_required", `Send confirm: "${CONFIRM_SAVE}" only after your accountant approved this configuration`);
        const checked = validateVatConfig(body.config);
        if (!checked.ok) return jsonResponse(422, { error: "invalid_configuration", problems: checked.problems }, cors);
        const { error } = await db.from("fiscal_engine_versions").insert({
          registry_version: REGISTRY_VERSION, rules_version: RULES_VERSION, config_version: checked.config.version,
          config: checked.config, approved_by: admin.userId, approved_at: new Date().toISOString(),
        });
        if (error) {
          if (error.code === "23505") throw new HttpError(409, "version_exists", "This configuration version already exists: a change needs a new version label");
          throw new Error("could not store the configuration");
        }
        await db.from("mydata_audit_log").insert({ actor_id: admin.userId, action: "vat_config_saved", details: { config_version: checked.config.version } });
        return jsonResponse(200, { ok: true, version: checked.config.version }, cors);
      }

      case "simulate": {
        const input = simulationInput(body.input);
        const active = await activeConfig(db);
        if (!active) return jsonResponse(409, { error: "no_approved_configuration", message: "Save an approved VAT configuration first" }, cors);
        // Pure computation. Nothing is stored and nothing is issued.
        return jsonResponse(200, { input, decision: decideVat(input, active.config) }, cors);
      }

      case "list_decisions":
        return jsonResponse(200, { decisions: await list(db, "fiscal_tax_decisions",
          "id,source_type,source_id,decision_seq,status,segment,document_type_key,vat,reasons,review_reasons,evidence_required,registry_version,rules_version,config_version,decided_at",
          body, "decided_at", ["DETERMINED", "REVIEW_REQUIRED"]) }, cors);

      case "list_corrections":
        return jsonResponse(200, { corrections: await list(db, "fiscal_corrections",
          "id,original_invoice_id,refund_id,action,credit_document_type_key,amount_cents,is_partial,reasons,status,approved_at,issued_invoice_id,created_at",
          body, "created_at", ["planned", "approved", "rejected", "issued"]) }, cors);

      case "list_refunds":
        return jsonResponse(200, { refunds: await list(db, "fiscal_payment_refunds",
          "id,source_type,source_id,environment,refund_reference,amount_cents,reason,recorded_at", body, "recorded_at") }, cors);

      case "list_consents":
        return jsonResponse(200, { consents: await list(db, "withdrawal_waiver_consents",
          "id,user_id,source_type,source_id,text_version,accepted_at,confirmation_sent_at", body, "accepted_at") }, cors);
    }
  } catch (err) {
    if (!(err instanceof HttpError) && !(err instanceof FiscalAdminAuthError)) logEvent("fiscal_engine_admin_error", { message: String(err).slice(0, 200) });
    return errorResponse(err, cors);
  }
});
