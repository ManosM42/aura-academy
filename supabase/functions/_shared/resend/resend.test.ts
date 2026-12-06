// node --experimental-strip-types --test supabase/functions/_shared/resend/resend.test.ts
// The signature reference is computed with node:crypto, independently of the code under test.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifySvix } from "./svix.ts";
import { mayReplace, needsAttention, statusForEvent } from "./events.ts";

const SECRET_BYTES = Buffer.from("0123456789abcdef0123456789abcdef");
const SECRET = `whsec_${SECRET_BYTES.toString("base64")}`;
const NOW = 1_800_000_000_000; // ms
const TS = String(NOW / 1000);
const BODY = JSON.stringify({ type: "email.delivered", created_at: "2026-12-01T10:00:00Z", data: { email_id: "re_abc" } });
const sign = (id: string, ts: string, body: string, key: Buffer = SECRET_BYTES) => createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
const input = (over: Record<string, unknown> = {}) => ({
  secret: SECRET, id: "msg_1", timestamp: TS, signature: `v1,${sign("msg_1", TS, BODY)}`, body: BODY, nowMs: NOW, ...over,
}) as Parameters<typeof verifySvix>[0];

describe("Svix signature verification", () => {
  test("accepts a correctly signed delivery", async () => {
    assert.deepEqual(await verifySvix(input()), { ok: true });
  });
  test("accepts when any one of several signatures matches, and ignores other versions", async () => {
    const good = `v1,${sign("msg_1", TS, BODY)}`;
    assert.equal((await verifySvix(input({ signature: `v1,${sign("msg_1", TS, BODY, Buffer.from("other-secret-other-secret-other-"))} ${good}` }))).ok, true);
    assert.equal((await verifySvix(input({ signature: `v2,${sign("msg_1", TS, BODY)}` }))).ok, false);
    assert.equal((await verifySvix(input({ signature: `v2,xxx ${good}` }))).ok, true);
  });
  test("rejects a tampered body, a different id, a different timestamp and a wrong secret", async () => {
    assert.equal((await verifySvix(input({ body: BODY.replace("delivered", "bounced") }))).ok, false);
    assert.equal((await verifySvix(input({ id: "msg_2" }))).ok, false);
    const ts2 = String(NOW / 1000 + 1);
    assert.equal((await verifySvix(input({ timestamp: ts2 }))).ok, false);
    const otherSecret = `whsec_${Buffer.from("fedcba9876543210fedcba9876543210").toString("base64")}`;
    assert.deepEqual(await verifySvix(input({ secret: otherSecret })), { ok: false, reason: "no_match" });
  });
  test("rejects stale and future timestamps (replay protection), accepts inside the window", async () => {
    for (const offset of [-301, 301, -86400]) {
      const ts = String(NOW / 1000 + offset);
      const r = await verifySvix(input({ timestamp: ts, signature: `v1,${sign("msg_1", ts, BODY)}` }));
      assert.deepEqual(r, { ok: false, reason: "stale" }, String(offset));
    }
    for (const offset of [-299, 0, 299]) {
      const ts = String(NOW / 1000 + offset);
      assert.equal((await verifySvix(input({ timestamp: ts, signature: `v1,${sign("msg_1", ts, BODY)}` }))).ok, true, String(offset));
    }
  });
  test("missing headers, malformed timestamp and unusable secrets are refused with a reason", async () => {
    for (const k of ["id", "timestamp", "signature"]) assert.deepEqual(await verifySvix(input({ [k]: null })), { ok: false, reason: "missing_headers" });
    assert.deepEqual(await verifySvix(input({ timestamp: "abc" })), { ok: false, reason: "bad_timestamp" });
    assert.deepEqual(await verifySvix(input({ timestamp: "-5" })), { ok: false, reason: "bad_timestamp" });
    for (const secret of ["", "whsec_", "whsec_!!!notbase64", "not base64 at all"]) assert.deepEqual(await verifySvix(input({ secret })), { ok: false, reason: "bad_secret" }, secret);
  });
  test("garbage signatures never match", async () => {
    for (const signature of ["", "v1", "v1,", "v1,AAAA", ",", "garbage", "v1,v1,v1"]) assert.equal((await verifySvix(input({ signature }))).ok, false, signature);
  });
  test("a secret without the whsec_ prefix is still decoded", async () => {
    assert.equal((await verifySvix(input({ secret: SECRET_BYTES.toString("base64") }))).ok, true);
  });
});

describe("delivery status from events", () => {
  test("only the lifecycle events we care about map to a status", () => {
    assert.equal(statusForEvent("email.delivered"), "delivered");
    assert.equal(statusForEvent("email.delivery_delayed"), "delayed");
    assert.equal(statusForEvent("email.bounced"), "bounced");
    assert.equal(statusForEvent("email.complained"), "complained");
    assert.equal(statusForEvent("email.failed"), "failed");
    assert.equal(statusForEvent("email.suppressed"), "suppressed");
    for (const t of ["email.sent", "email.opened", "email.clicked", "email.received", "contact.created", "", "__proto__", "constructor"]) assert.equal(statusForEvent(t), null, t);
  });
  test("status only moves up: a late 'delivered' never hides a bounce or complaint", () => {
    assert.equal(mayReplace(null, "delayed"), true);
    assert.equal(mayReplace("delayed", "delivered"), true);
    assert.equal(mayReplace("delivered", "complained"), true);
    assert.equal(mayReplace("bounced", "delivered"), false);
    assert.equal(mayReplace("complained", "delivered"), false);
    assert.equal(mayReplace("delivered", "delayed"), false);
    assert.equal(mayReplace("delivered", "delivered"), true); // repeated event is harmless
  });
  test("what needs an administrator's attention", () => {
    for (const s of ["bounced", "complained", "failed", "suppressed"] as const) assert.equal(needsAttention(s), true, s);
    for (const s of ["delivered", "delayed", null] as const) assert.equal(needsAttention(s), false, String(s));
  });
});
