import { db } from "@/lib/db";

export type ChallengeEntry = {
  id: string;
  user_id: string;
  display_name: string;
  score: number;
  created_at: string;
};
export type Challenge = {
  id: string;
  name: string;
  description: string;
  ends_at: string;
  is_closed: boolean;
  created_at: string;
  leaderboard: ChallengeEntry[];
  mySubmission: { id: string; status: "pending" | "reviewed"; score: number | null; created_at: string } | null;
};
export type PendingSubmission = {
  id: string;
  display_name: string;
  imageUrl: string | null;
  created_at: string;
};

export async function challengeAction<T = Record<string, unknown>>(body: Record<string, unknown>) {
  const { data, error } = await db.functions.invoke("aura-challenges", { body });
  if (error) throw new Error(error.message || "Challenge request failed");
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export async function fetchChallenges() {
  const data = await challengeAction<{ challenges: Challenge[] }>({ action: "list" });
  return data.challenges;
}

export async function uploadChallengePhoto(challengeId: string, file: File) {
  const form = new FormData();
  form.set("action", "submit");
  form.set("challengeId", challengeId);
  form.set("file", file);
  const { data, error } = await db.functions.invoke("aura-challenges", { body: form });
  if (error) throw new Error(error.message || "Upload failed");
  if (data?.error) throw new Error(String(data.error));
  return data;
}

export async function fetchPending(challengeId: string) {
  const data = await challengeAction<{ submissions: PendingSubmission[] }>({ action: "review-list", challengeId });
  return data.submissions;
}
