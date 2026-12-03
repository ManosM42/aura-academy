import { db } from "@/lib/db";
import type { TourCompletionMap, TourId } from "./types";

/**
 * Where tour progress lives
 * -------------------------
 * 1. `profiles.preferences.onboarding.tours` (Supabase, existing jsonb column that
 *    the signed-in user is already allowed to update) — shared across browsers.
 * 2. localStorage, keyed by user id — instant, and the safety net when the remote
 *    read/write is unavailable.
 * Each tour is stored independently, so finishing one never completes another.
 */

const LOCAL_PREFIX = "aura:tours:v1:";

function readLocal(userId: string): TourCompletionMap {
  try {
    const raw = window.localStorage.getItem(LOCAL_PREFIX + userId);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as TourCompletionMap) : {};
  } catch {
    return {};
  }
}

function writeLocal(userId: string, map: TourCompletionMap) {
  try {
    window.localStorage.setItem(LOCAL_PREFIX + userId, JSON.stringify(map));
  } catch {
    /* storage unavailable (private mode) — remote copy still applies */
  }
}

interface PreferencesRow {
  preferences: Record<string, unknown> | null;
}

async function readRemote(userId: string): Promise<{ ok: boolean; map: TourCompletionMap }> {
  try {
    const { data, error } = await db
      .from("profiles")
      .select("preferences")
      .eq("id", userId)
      .maybeSingle<PreferencesRow>();
    if (error) return { ok: false, map: {} };
    const onboarding = (data?.preferences?.["onboarding"] ?? {}) as { tours?: TourCompletionMap };
    return { ok: true, map: onboarding.tours ?? {} };
  } catch {
    return { ok: false, map: {} };
  }
}

/** Merge one tour into the remote preferences without touching any other preference. */
async function writeRemote(userId: string, tourId: TourId, value: TourCompletionMap[TourId]) {
  try {
    const { data, error } = await db
      .from("profiles")
      .select("preferences")
      .eq("id", userId)
      .maybeSingle<PreferencesRow>();
    if (error || !data) return;
    const prefs = { ...(data.preferences ?? {}) } as Record<string, unknown>;
    const onboarding = { ...((prefs["onboarding"] as Record<string, unknown> | undefined) ?? {}) };
    const tours = { ...((onboarding["tours"] as TourCompletionMap | undefined) ?? {}), [tourId]: value };
    await db
      .from("profiles")
      .update({ preferences: { ...prefs, onboarding: { ...onboarding, tours } } })
      .eq("id", userId);
  } catch {
    /* local copy already saved */
  }
}

export async function loadCompletion(userId: string): Promise<TourCompletionMap> {
  const local = readLocal(userId);
  const remote = await readRemote(userId);
  // A tour counts as done if either copy says so (also back-fills the other copy).
  const merged: TourCompletionMap = { ...remote.map, ...local };
  for (const [id, v] of Object.entries(remote.map)) {
    if (v?.done) merged[id as TourId] = v;
  }
  writeLocal(userId, merged);
  return merged;
}

export async function saveCompletion(userId: string, tourId: TourId, skipped: boolean) {
  const value = { done: true, skipped, at: new Date().toISOString() };
  writeLocal(userId, { ...readLocal(userId), [tourId]: value });
  await writeRemote(userId, tourId, value);
}
