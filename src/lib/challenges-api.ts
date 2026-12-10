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
  /** Participant counts. `pending` is only sent to admins. */
  stats?: { participants: number; reviewed: number; pending?: number };
};

/** One row of the admin participants table (pending and reviewed). */
export type Participant = {
  id: string;
  user_id: string;
  display_name: string;
  status: "pending" | "reviewed";
  score: number | null;
  created_at: string;
  reviewed_at: string | null;
  reviewer_name: string | null;
};

/** Competition ranking: equal scores share a place (1, 1, 3 ...). Input must already be sorted by score, best first. */
export function withPlaces<T extends { score: number | null }>(sorted: T[]): Array<T & { place: number }> {
  let previousScore: number | null = null;
  let previousPlace = 0;
  return sorted.map((entry, index) => {
    const place = index > 0 && entry.score === previousScore ? previousPlace : index + 1;
    previousScore = entry.score;
    previousPlace = place;
    return { ...entry, place };
  });
}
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

export async function fetchParticipants(challengeId: string): Promise<Participant[]> {
  const data = await challengeAction<{ participants?: Participant[] }>({ action: "participants", challengeId });
  if (!Array.isArray(data.participants)) throw new Error("Unexpected participants response");
  return data.participants;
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


export async function fetchPending(challengeId: string): Promise<PendingSubmission[]> {
  const data = await challengeAction<unknown>({
    action: "review-list",
    challengeId,
  });

  const payload = data as Record<string, unknown> | null;

  // Υποστηρίζουμε τις πιθανές μορφές απάντησης χωρίς να
  // εμφανίζουμε ψευδώς μια κενή λίστα όταν αλλάξει το response shape.
  const rawItems = Array.isArray(data)
    ? data
    : Array.isArray(payload?.submissions)
      ? payload.submissions
      : Array.isArray(payload?.applications)
        ? payload.applications
        : null;

  if (!rawItems) {
    console.error("Unexpected review-list response:", data);
    throw new Error("Δεν ήταν δυνατή η ανάγνωση της λίστας αιτήσεων.");
  }

  return rawItems
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" && item !== null,
    )
    .filter((item) => typeof item.id === "string")
    .map((item) => ({
      id: String(item.id),
      display_name:
        typeof item.display_name === "string" && item.display_name.trim()
          ? item.display_name.trim()
          : typeof item.user_id === "string"
            ? `Member ${item.user_id.slice(0, 8)}`
            : "ΛURΛ Member",
      imageUrl:
        typeof item.imageUrl === "string"
          ? item.imageUrl
          : typeof item.image_url === "string"
            ? item.image_url
            : null,
      created_at:
        typeof item.created_at === "string" ? item.created_at : "",
    }));
}
