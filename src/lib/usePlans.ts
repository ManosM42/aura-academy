// src/lib/usePlans.ts
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { db } from "@/lib/db";
import {
  formatEuro,
  getLivePlans,
  isPlanId,
  setLivePlans,
  subscribePlans,
  type AuraPlan,
} from "@/lib/plans";

// `plans` is not in the generated types, so use an untyped client.
const sb = db as unknown as SupabaseClient;

interface PlanRowDb {
  id: string;
  name: string;
  slogan: string | null;
  tagline: string | null;
  badge: string | null;
  price_cents: number;
  currency: string | null;
  features: unknown;
  highlight: boolean;
  sort_order: number;
  /** Present once the discount migration has run. */
  original_price_cents?: number | null;
  discount_ends_at?: string | null;
}

export function rowToPlan(row: PlanRowDb): AuraPlan | null {
  if (!isPlanId(row.id)) return null;
  const features = Array.isArray(row.features)
    ? row.features.filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    : [];
  // Discount: `price_cents` is the price that is charged; `original_price_cents` the regular one.
  const original = typeof row.original_price_cents === "number" ? row.original_price_cents : null;
  const endsMs = row.discount_ends_at ? Date.parse(row.discount_ends_at) : null;
  const ended = endsMs !== null && endsMs <= Date.now();
  const discounted = original !== null && original > row.price_cents && !ended;
  // An ended discount that the database has not reverted yet is shown (and treated) as the regular price.
  const priceCents = original !== null && ended ? original : row.price_cents;
  const plan: AuraPlan = {
    id: row.id,
    name: row.name,
    slogan: row.slogan ?? "",
    tagline: row.tagline ?? "",
    badge: row.badge?.trim() ? row.badge : undefined,
    priceLabel: formatEuro(priceCents),
    amountCents: priceCents,
    currency: "eur",
    interval: "month",
    features,
    highlight: row.highlight,
  };
  if (discounted && original !== null) {
    plan.originalAmountCents = original;
    plan.originalPriceLabel = formatEuro(original);
    plan.discountEndsAt = row.discount_ends_at ?? null;
    plan.discountPercent = Math.max(1, Math.round((1 - row.price_cents / original) * 100));
  }
  return plan;
}

let loaded = false;
let inflight: Promise<void> | null = null;

const BASE_COLUMNS = "id, name, slogan, tagline, badge, price_cents, currency, features, highlight, sort_order";

async function fetchPlans(): Promise<void> {
  // Let the database revert any discount whose end date has passed, so what is shown is what is charged.
  try {
    await sb.rpc("expire_plan_discounts");
  } catch {
    /* function not installed yet: nothing to expire */
  }

  const query = (columns: string) =>
    sb.from("plans").select(columns).eq("active", true).order("sort_order", { ascending: true });

  let { data, error } = await query(`${BASE_COLUMNS}, original_price_cents, discount_ends_at`);
  if (error && /original_price_cents|discount_ends_at/.test(error.message)) {
    // The discount columns do not exist yet (migration not run): keep working with plain prices.
    ({ data, error } = await query(BASE_COLUMNS));
  }

  if (error) throw new Error(error.message);

  const plans = ((data ?? []) as unknown as PlanRowDb[])
    .map(rowToPlan)
    .filter((p): p is AuraPlan => p !== null);

  // An empty table must never leave the site without plans: keep the defaults.
  if (plans.length > 0) setLivePlans(plans);
}

/** Re-read the plans now (used when a discount runs out while a page is open). */
export async function reloadPlans(): Promise<void> {
  try {
    await fetchPlans();
  } catch {
    /* keep showing what we have */
  }
}

/** Call after an admin saves, so public pages re-fetch the new prices. */
export function invalidatePlans(): void {
  loaded = false;
  inflight = null;
  setLivePlans(null);
}

/**
 * The plans to show. Defaults first, replaced by the admin-edited ones as soon
 * as the database answers. `loading` is true until the first answer, so pricing
 * and checkout can avoid flashing a stale price.
 */
export function usePlans(): {
  plans: AuraPlan[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
} {
  const plans = useSyncExternalStore(subscribePlans, getLivePlans, getLivePlans);
  const [loading, setLoading] = useState(!loaded);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      inflight = inflight ?? fetchPlans();
      await inflight;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load plans.");
    } finally {
      inflight = null;
      loaded = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loaded) void refresh();
  }, [refresh]);

  return { plans, loading, error, refresh };
}