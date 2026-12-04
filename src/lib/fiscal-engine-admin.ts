// Client for the admin-only Edge Function `fiscal-engine-admin`. The user's JWT is attached by supabase.functions.invoke and the function
// re-checks it against public.fiscal_admins. Nothing here can issue a document or move money.
import { supabase } from "@/lib/supabase";

export type Product = "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "DOWNGRADE_ADJUSTMENT" | "BOOK" | "SEMINAR";
export const PRODUCTS: readonly Product[] = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "DOWNGRADE_ADJUSTMENT", "BOOK", "SEMINAR"];

export interface EngineOverview {
  registry_version: string;
  rules_version: string;
  active_config_version: string | null;
  active_config_approved_at: string | null;
  counts: { decisions: number; decisions_review_required: number; corrections_planned: number; refunds: number; consents: number };
}

export interface RegistryEntry {
  key: string; mydataCode: string; titleEl: string; titleEn: string; category: string; nature: string;
  segments: string[]; requiresCustomerIdentity: boolean; requiresCorrelation: boolean; creditedByKey: string | null;
  automatable: boolean; verification: string; note?: string;
}

export interface VatDecisionView {
  status: "DETERMINED" | "REVIEW_REQUIRED";
  segment: string | null;
  vat: { kind: string; rateBp?: number; reason?: string; exemptionKey?: string; destinationCountry?: string; oss?: boolean } | null;
  documentKey: string | null;
  reasons: string[];
  reviewReasons: string[];
  evidenceRequired: string[];
  rulesVersion: string;
  configVersion: string;
  registryVersion: string;
}

export interface SimulationInput {
  product: Product;
  transactionDate?: string;
  goodsShipped?: boolean;
  specialTerritory?: boolean;
  customer: { country: string; kind: "INDIVIDUAL" | "BUSINESS"; vatId?: string; vatIdStatus: "NOT_PROVIDED" | "VALID" | "INVALID" | "UNVERIFIED"; businessEvidence?: boolean };
}

async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("fiscal-engine-admin", { body: { action, ...params } });
  if (error) {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      try {
        const payload = (await res.json()) as { message?: string; error?: string; problems?: string[] };
        const detail = payload.problems?.length ? `${payload.error}: ${payload.problems.join("; ")}` : payload.message || payload.error;
        if (detail) throw new Error(detail);
      } catch (e) {
        if (e instanceof Error && e.message) throw e;
      }
    }
    throw new Error(error.message || "Request failed");
  }
  return data as T;
}

export const getEngineOverview = () => call<EngineOverview>("overview");
export const getRegistry = () => call<{ registry_version: string; rules_version: string; documents: RegistryEntry[] }>("registry");
export const getVatConfig = () =>
  call<{ active: { version: string; approved_at: string; config: unknown } | null; versions: Record<string, string | null>[] }>("get_vat_config");
export const saveVatConfig = (config: unknown, confirm: string) => call<{ ok: true; version: string }>("save_vat_config", { config, confirm });
export const simulate = (input: SimulationInput) => call<{ input: unknown; decision: VatDecisionView }>("simulate", { input });
export const listDecisions = (status?: string) => call<{ decisions: Record<string, unknown>[] }>("list_decisions", { status });
export const listCorrections = (status?: string) => call<{ corrections: Record<string, unknown>[] }>("list_corrections", { status });
export const listRefunds = () => call<{ refunds: Record<string, unknown>[] }>("list_refunds");
export const listConsents = () => call<{ consents: Record<string, unknown>[] }>("list_consents");
