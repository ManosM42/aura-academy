// src/lib/useSubscription.ts
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import { isPlanId, type PlanId } from "@/lib/plans";
import { tNow } from "@/lib/i18n";

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan_id: PlanId;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
}

const ACTIVE_STATUSES = ["active", "trialing"] as const;
const NON_CANCELLABLE_STATUSES = ["canceled", "incomplete_expired"] as const;
const COLUMNS =
  "id, user_id, plan_id, status, current_period_end, cancel_at_period_end, created_at";

export function isActiveStatus(status: string): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(status);
}

export function isCancellableStatus(status: string): boolean {
  return !(NON_CANCELLABLE_STATUSES as readonly string[]).includes(status);
}

export interface UseSubscriptionOptions {
  includeInactive?: boolean;
}

export interface SubscriptionState {
  subscription: SubscriptionRow | null;
  hasAccess: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useSubscription(
  userId: string | undefined,
  options: UseSubscriptionOptions = {},
): SubscriptionState {
  const includeInactive = options.includeInactive ?? false;

  const [subscription, setSubscription] = useState<SubscriptionRow | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(userId));
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let active = true;

    if (!userId) {
      setSubscription(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    let query = db.from("subscriptions").select(COLUMNS).eq("user_id", userId);

    if (!includeInactive) {
      query = query.in("status", ACTIVE_STATUSES as unknown as string[]);
    }

    void query
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;

        if (queryError) {
          setError(queryError.message);
          setSubscription(null);
        } else if (data && isPlanId((data as SubscriptionRow).plan_id)) {
          setSubscription(data as SubscriptionRow);
        } else {
          if (data) {
            console.error("subscriptions row with unknown plan_id", data);
            setError(tNow("lm10.1"));
          }
          setSubscription(null);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, includeInactive, tick]);

  return {
    subscription,
    hasAccess: subscription !== null && isActiveStatus(subscription.status),
    loading,
    error,
    refresh,
  };
}