// Supabase-backed WaiverStore (service-role client). Not unit-tested here (needs a database).
// deno-lint-ignore no-explicit-any
type Db = any;
import type { StoredWaiver, WaiverStore } from "./consent.ts";

export function createWaiverStore(db: Db): WaiverStore {
  return {
    async record(a) {
      const { data, error } = await db.rpc("waiver_record_consent", {
        p_user_id: a.userId, p_source_type: a.sourceType, p_source_id: a.sourceId, p_text_version: a.version, p_text_sha256: a.sha256,
      });
      if (error) throw new Error(`waiver_record_consent failed: ${error.message}`);
      const row = Array.isArray(data) ? data[0] : data;
      return {
        id: String(row.id), textVersion: String(row.text_version), textSha256: String(row.text_sha256),
        acceptedAt: new Date(row.accepted_at), confirmationSentAt: row.confirmation_sent_at ? new Date(row.confirmation_sent_at) : null,
      } satisfies StoredWaiver;
    },
    async markConfirmationSent(sourceType, sourceId) {
      const { data, error } = await db.rpc("waiver_mark_confirmation_sent", { p_source_type: sourceType, p_source_id: sourceId });
      if (error) throw new Error(`waiver_mark_confirmation_sent failed: ${error.message}`);
      return data === true;
    },
  };
}
