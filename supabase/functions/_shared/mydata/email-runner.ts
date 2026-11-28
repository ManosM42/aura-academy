// Sends queued document emails. Database and mailer are injected, so the retry and safety rules are unit-tested.
//
// Per delivery: load the transmitted document -> refuse to render if anything is missing -> send -> record.
// A delivery is only recorded as 'sent' when Resend returned a message id. Rendering problems are permanent
// failures (visible to the admin); network and 5xx/429 problems are retried with backoff.

import { receiptProblems, renderReceiptEmail } from "./receipt-email.ts";
import type { ReceiptData, ReceiptEmail } from "./receipt-email.ts";

export interface ClaimedDelivery {
  deliveryId: string;
  invoiceId: string;
  environment: "demo" | "live";
  toEmail: string;
  idempotencyKey: string;
  attempts: number;
  maxAttempts: number;
}

export type MailResult =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "retry"; httpStatus: number | null; message: string }
  | { kind: "failed"; httpStatus: number; message: string };

export interface EmailStore {
  claim(limit: number): Promise<ClaimedDelivery[]>;
  loadReceipt(invoiceId: string): Promise<ReceiptData | null>;
  complete(deliveryId: string, providerMessageId: string): Promise<void>;
  fail(deliveryId: string, message: string, retry: boolean, delaySeconds: number): Promise<void>;
}

export interface EmailBatchSummary {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
}

/** 2, 4, 8 ... minutes, capped at 6 hours (same schedule as the Viva fiscal emails). */
export function emailRetryDelaySeconds(attempt: number): number {
  return Math.min(6 * 60 * 60, 2 ** Math.max(1, attempt) * 60);
}

export async function runEmailBatch(
  deps: { store: EmailStore; send: (email: ReceiptEmail) => Promise<MailResult>; log?: (event: string, fields: Record<string, unknown>) => void },
  limit = 10,
): Promise<EmailBatchSummary> {
  const summary: EmailBatchSummary = { claimed: 0, sent: 0, retried: 0, failed: 0 };
  const claimed = await deps.store.claim(limit);
  summary.claimed = claimed.length;

  for (const d of claimed) {
    try {
      const receipt = await deps.store.loadReceipt(d.invoiceId);
      if (!receipt) {
        await deps.store.fail(d.deliveryId, "the document is not transmitted or no longer exists", false, 0);
        summary.failed++;
        continue;
      }
      // The recipient comes from the delivery row, never from the document: DEMO documents go to the admin address only.
      const problems = receiptProblems(receipt);
      if (problems.length > 0) {
        await deps.store.fail(d.deliveryId, `cannot render: ${problems.join("; ")}`, false, 0);
        summary.failed++;
        continue;
      }
      if (receipt.environment !== d.environment) {
        await deps.store.fail(d.deliveryId, "environment of the delivery and the document differ", false, 0);
        summary.failed++;
        continue;
      }

      const email = renderReceiptEmail(receipt, { to: d.toEmail, idempotencyKey: d.idempotencyKey });
      const result = await deps.send(email);

      if (result.kind === "sent") {
        await deps.store.complete(d.deliveryId, result.providerMessageId);
        summary.sent++;
      } else if (result.kind === "retry") {
        await deps.store.fail(d.deliveryId, result.message, true, emailRetryDelaySeconds(d.attempts));
        summary.retried++;
      } else {
        await deps.store.fail(d.deliveryId, result.message, false, 0);
        summary.failed++;
      }
    } catch (err) {
      // An unexpected error must not strand the delivery in 'sending': hand it back for a retry.
      const message = err instanceof Error ? err.message : String(err);
      deps.log?.("email_unexpected_error", { deliveryId: d.deliveryId, message: message.slice(0, 200) });
      try {
        await deps.store.fail(d.deliveryId, `unexpected error: ${message}`.slice(0, 480), true, emailRetryDelaySeconds(d.attempts));
        summary.retried++;
      } catch {
        // The lock expires on its own and the delivery is claimed again.
      }
    }
  }
  return summary;
}
