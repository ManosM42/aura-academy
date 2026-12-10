import {
  DeleteObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
} from "npm:@aws-sdk/client-s3@^3";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@^3";
import { createClient } from "npm:@supabase/supabase-js@^2";
import { authenticateCaller } from "../_shared/auth.ts";
import { b2Client, loadB2Config } from "../_shared/b2.ts";
import { json, preflight } from "../_shared/cors.ts";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ADMIN_ROLES = new Set(["admin", "super_admin"]);

type Auth = Extract<Awaited<ReturnType<typeof authenticateCaller>>, { ok: true }>;

function fail(message: string, status: number, origin: string | null) {
  return json({ error: message }, status, origin);
}

async function eliteCheck(req: Request): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const client = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.rpc("is_elite_member");
  if (error) {
    console.error("Elite authorization RPC failed", error);
    throw new Error("Could not verify Elite access");
  }
  return data === true;
}

function isAdmin(auth: Auth) {
  return !!auth.caller.role && ADMIN_ROLES.has(auth.caller.role);
}

function displayName(user: { user_metadata?: Record<string, unknown>; email?: string }) {
  const meta = user.user_metadata ?? {};
  const raw = meta.display_name ?? meta.full_name ?? meta.name;
  if (typeof raw === "string" && raw.trim()) return raw.trim().slice(0, 80);
  return (user.email?.split("@")[0] || "ΛURΛ Member").slice(0, 80);
}

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  const origin = req.headers.get("Origin");
  if (req.method !== "POST") return fail("Method not allowed", 405, origin);

  const auth = await authenticateCaller(req);
  if (!auth.ok) return fail(auth.error, auth.status, origin);

  let body: Record<string, unknown> = {};
  let uploadFile: File | null = null;
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    body = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, unknown>;
    const candidate = form.get("file");
    uploadFile = candidate instanceof File ? candidate : null;
  } else {
    try { body = await req.json(); } catch { return fail("Invalid request body", 400, origin); }
  }

  const action = body.action;
  const adminAction = ["create", "close", "delete", "review-list", "score", "participants"].includes(String(action));
  if (adminAction && !isAdmin(auth)) return fail("Admin permissions required", 403, origin);

  if (action === "list") {
    // Admins may use the same list endpoint from the admin console without an Elite subscription.
    if (!isAdmin(auth)) {
      let elite = false;
      try { elite = await eliteCheck(req); } catch { return fail("Could not verify Elite access", 503, origin); }
      if (!elite) return fail("Elite membership required", 403, origin);
    }
    const { data: challenges, error } = await auth.admin
      .from("aura_challenges").select("*").order("created_at", { ascending: false });
    if (error) return fail("Could not load challenges", 500, origin);
    // One query for every submission (instead of two per challenge), grouped in memory.
    const ids = (challenges ?? []).map((c: { id: string }) => c.id);
    const { data: all, error: subError } = ids.length
      ? await auth.admin
          .from("aura_challenge_submissions")
          .select("id,challenge_id,user_id,display_name,status,score,created_at,reviewed_at")
          .in("challenge_id", ids)
          .limit(10000)
      : { data: [], error: null };
    if (subError) return fail("Could not load challenges", 500, origin);
    const admin = isAdmin(auth);
    const rows = (challenges ?? []).map((challenge: { id: string }) => {
      const subs = (all ?? []).filter((x: { challenge_id: string }) => x.challenge_id === challenge.id);
      const reviewed = subs
        .filter((x: { status: string }) => x.status === "reviewed")
        .sort(
          (x: { score: number; reviewed_at: string }, y: { score: number; reviewed_at: string }) =>
            (y.score ?? 0) - (x.score ?? 0) || String(x.reviewed_at).localeCompare(String(y.reviewed_at)),
        );
      const mine = subs.find((x: { user_id: string }) => x.user_id === auth.caller.userId) ?? null;
      return {
        ...challenge,
        leaderboard: reviewed.map((x: Record<string, unknown>) => ({
          id: x.id, user_id: x.user_id, display_name: x.display_name, status: x.status, score: x.score, created_at: x.created_at,
        })),
        mySubmission: mine ? { id: mine.id, status: mine.status, score: mine.score, created_at: mine.created_at } : null,
        stats: {
          participants: subs.length,
          reviewed: reviewed.length,
          ...(admin ? { pending: subs.length - reviewed.length } : {}),
        },
      };
    });
    return json({ challenges: rows }, 200, origin);
  }

  if (action === "create") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const endsAt = typeof body.endsAt === "string" ? new Date(body.endsAt) : null;
    if (name.length < 2 || name.length > 100) return fail("Name must be 2–100 characters", 400, origin);
    if (description.length < 2 || description.length > 2000) return fail("Description must be 2–2000 characters", 400, origin);
    if (!endsAt || Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= Date.now()) return fail("Expiry date must be in the future", 400, origin);
    const { data, error } = await auth.admin.from("aura_challenges")
      .insert({ name, description, ends_at: endsAt.toISOString(), created_by: auth.caller.userId })
      .select("*").single();
    if (error) return fail("Could not create challenge", 500, origin);
    return json({ challenge: data }, 200, origin);
  }

  if (action === "close") {
    const id = String(body.challengeId ?? "");
    const { data, error } = await auth.admin.from("aura_challenges")
      .update({ is_closed: true, updated_at: new Date().toISOString() })
      .eq("id", id).select("id,is_closed").maybeSingle();
    if (error) return fail("Could not close challenge", 500, origin);
    if (!data) return fail("Challenge not found", 404, origin);
    return json({ ok: true }, 200, origin);
  }

  if (action === "delete") {
    const id = String(body.challengeId ?? "");
    const { data: pending, error: loadError } = await auth.admin.from("aura_challenge_submissions")
      .select("id,storage_key").eq("challenge_id", id);
    if (loadError) return fail("Could not load challenge submissions", 500, origin);
    const hasImages = (pending ?? []).some((row: { storage_key: string | null }) => !!row.storage_key);
    // Storage is only needed when there are still images to remove.
    const b2Config = loadB2Config();
    if (hasImages && !b2Config) return fail("Storage is not configured; challenge was not deleted", 500, origin);
    const s3 = b2Config ? b2Client(b2Config) : null;
    for (const row of pending ?? []) {
      if (row.storage_key && s3 && b2Config) {
        try { await s3.send(new DeleteObjectCommand({ Bucket: b2Config.bucket, Key: row.storage_key })); }
        catch (e) { console.error("Challenge image deletion failed", e); return fail("Could not remove all challenge images; challenge was not deleted", 502, origin); }
      }
    }
    const { error } = await auth.admin.from("aura_challenges").delete().eq("id", id);
    if (error) return fail("Could not delete challenge", 500, origin);
    return json({ ok: true }, 200, origin);
  }

  if (action === "review-list") {
    const challengeId = String(body.challengeId ?? "");
    const { data, error } = await auth.admin.from("aura_challenge_submissions")
      .select("id,challenge_id,user_id,display_name,storage_key,mime_type,file_size_bytes,status,created_at")
      .eq("challenge_id", challengeId).eq("status", "pending").order("created_at", { ascending: true });
    if (error) return fail("Could not load submissions", 500, origin);

    // The review queue must remain available even if image storage is temporarily
    // unconfigured. Return every pending application; images are optional UI data.
    const b2Config = loadB2Config();
    const s3 = b2Config ? b2Client(b2Config) : null;
    const submissions = [];
    for (const row of data ?? []) {
      let imageUrl: string | null = null;
      if (row.storage_key && s3 && b2Config) {
        try {
          imageUrl = await getSignedUrl(
            s3,
            new GetObjectCommand({ Bucket: b2Config.bucket, Key: row.storage_key }),
            { expiresIn: 900 },
          );
        } catch (e) {
          console.error("Challenge image signing failed", e);
        }
      }
      submissions.push({ ...row, imageUrl });
    }
    return json({ submissions }, 200, origin);
  }

  if (action === "participants") {
    const challengeId = String(body.challengeId ?? "");
    const { data, error } = await auth.admin
      .from("aura_challenge_submissions")
      .select("id,user_id,display_name,status,score,created_at,reviewed_at,reviewed_by")
      .eq("challenge_id", challengeId)
      .order("created_at", { ascending: true })
      .limit(10000);
    if (error) return fail("Could not load participants", 500, origin);
    // Reviewer names are a convenience: never fail the table because of them.
    const reviewerIds = [...new Set((data ?? []).map((r: { reviewed_by: string | null }) => r.reviewed_by).filter(Boolean))] as string[];
    const names: Record<string, string> = {};
    if (reviewerIds.length) {
      const { data: profs } = await auth.admin.from("profiles").select("id,full_name").in("id", reviewerIds);
      for (const p of profs ?? []) names[p.id] = p.full_name ?? "";
    }
    return json({
      participants: (data ?? []).map((r: Record<string, unknown>) => ({
        id: r.id, user_id: r.user_id, display_name: r.display_name, status: r.status, score: r.score,
        created_at: r.created_at, reviewed_at: r.reviewed_at,
        reviewer_name: r.reviewed_by ? names[String(r.reviewed_by)] || null : null,
      })),
    }, 200, origin);
  }

  if (action === "score") {
    const b2Config = loadB2Config();
    if (!b2Config) return fail("Storage is not configured; score was not saved", 500, origin);
    const s3 = b2Client(b2Config);
    const submissionId = String(body.submissionId ?? "");
    const score = Number(body.score);
    if (!Number.isInteger(score) || score < 1 || score > 100) return fail("Score must be an integer from 1 to 100", 400, origin);
    const { data: row, error: loadError } = await auth.admin.from("aura_challenge_submissions")
      .select("id,storage_key,status").eq("id", submissionId).maybeSingle();
    if (loadError || !row) return fail("Submission not found", 404, origin);
    if (row.status !== "pending") return fail("Submission has already been reviewed", 409, origin);
    if (row.storage_key) {
      try { await s3.send(new DeleteObjectCommand({ Bucket: b2Config.bucket, Key: row.storage_key })); }
      catch (e) { console.error("Reviewed image deletion failed", e); return fail("Could not delete original image; score was not saved", 502, origin); }
    }
    const { data: updated, error } = await auth.admin.from("aura_challenge_submissions").update({
      score, status: "reviewed", reviewed_by: auth.caller.userId,
      reviewed_at: new Date().toISOString(), storage_key: null,
    }).eq("id", submissionId).eq("status", "pending").select("id").maybeSingle();
    if (error || !updated) return fail("Image deleted or already reviewed; refresh the queue before retrying.", 409, origin);
    return json({ ok: true }, 200, origin);
  }

  if (action === "submit") {
    const b2Config = loadB2Config();
    if (!b2Config) return fail("Storage is not configured", 500, origin);
    const s3 = b2Client(b2Config);
    let elite = false;
    try { elite = await eliteCheck(req); } catch { return fail("Could not verify Elite access", 503, origin); }
    if (!elite) return fail("Elite membership required", 403, origin);
    if (!uploadFile) return fail("Select a photo first", 400, origin);
    if (uploadFile.size < 1 || uploadFile.size > MAX_IMAGE_BYTES) return fail("Photo must be 8 MiB or smaller", 413, origin);
    if (!ALLOWED_MIME.has(uploadFile.type)) return fail("Only JPEG, PNG and WebP images are accepted", 415, origin);
    const bytes = new Uint8Array(await uploadFile.arrayBuffer());
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v);
    const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
    if (!(isJpeg || isPng || isWebp)) return fail("The uploaded file is not a valid JPEG, PNG or WebP image", 415, origin);
    const challengeId = String(body.challengeId ?? "");
    const { data: challenge, error: challengeError } = await auth.admin.from("aura_challenges")
      .select("id,ends_at,is_closed").eq("id", challengeId).maybeSingle();
    if (challengeError || !challenge) return fail("Challenge not found", 404, origin);
    if (challenge.is_closed || new Date(challenge.ends_at).getTime() <= Date.now()) return fail("This challenge is closed", 409, origin);
    const { data: existing } = await auth.admin.from("aura_challenge_submissions")
      .select("id").eq("challenge_id", challengeId).eq("user_id", auth.caller.userId).maybeSingle();
    if (existing) return fail("You have already submitted to this challenge", 409, origin);
    const ext = uploadFile.type === "image/png" ? "png" : uploadFile.type === "image/webp" ? "webp" : "jpg";
    const key = `challenges/${challengeId}/${auth.caller.userId}/${crypto.randomUUID()}.${ext}`;
    try {
      await s3.send(new PutObjectCommand({
        Bucket: b2Config.bucket, Key: key, Body: bytes,
        ContentType: uploadFile.type, ContentLength: uploadFile.size,
      }));
    } catch (e) { console.error("Challenge image upload failed", e); return fail("Photo upload failed", 502, origin); }
    const { data: userData } = await auth.admin.auth.admin.getUserById(auth.caller.userId);
    const { error: insertError } = await auth.admin.from("aura_challenge_submissions").insert({
      challenge_id: challengeId, user_id: auth.caller.userId,
      display_name: displayName(userData.user ?? {}), storage_key: key,
      mime_type: uploadFile.type, file_size_bytes: uploadFile.size,
    });
    if (insertError) {
      try { await s3.send(new DeleteObjectCommand({ Bucket: b2Config.bucket, Key: key })); } catch (e) { console.error("Upload rollback failed", e); }
      if (insertError.code === "23505") return fail("You have already submitted to this challenge", 409, origin);
      return fail("Could not save submission", 500, origin);
    }
    return json({ ok: true }, 200, origin);
  }

  return fail("Unknown action", 400, origin);
});
