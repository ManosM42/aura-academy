// Refund policy for AURA products. Pure and deterministic. It DECIDES NOTHING FINAL: it returns a recommendation that an
// administrator sees, and it never triggers a payment refund or a fiscal document.
//
// Business rule given by the owner: no refund once access to digital content (videos) has been granted.
// That rule is only defensible when the legal conditions for losing the right of withdrawal are EVIDENCED (see below),
// so this module refuses to "deny" a request unless the evidence exists; otherwise a human must review.
//
// LEGAL REFERENCE POINTS (for the lawyer/accountant to confirm for Greece; this is not legal advice):
//   EU Consumer Rights Directive 2011/83/EU, art. 16(m): no withdrawal right for digital content not supplied on a tangible
//   medium IF performance began with the consumer's PRIOR EXPRESS CONSENT and ACKNOWLEDGEMENT that the right is lost;
//   art. 8(7): the trader must send CONFIRMATION of that consent/acknowledgement on a durable medium.
//   Physical goods (the AURA books) keep the withdrawal right. Live, dated online events and recurring subscriptions need
//   their own legal review: nothing here assumes they are covered.

export type Product = "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "DOWNGRADE_ADJUSTMENT" | "BOOK" | "SEMINAR";
export type ContentKind = "DIGITAL_CONTENT" | "ONLINE_SERVICE" | "PHYSICAL_GOODS" | "LIVE_EVENT";
export type RefundReason =
  | "CUSTOMER_WITHDRAWAL"
  | "DUPLICATE_CHARGE"
  | "TECHNICAL_FAILURE_NO_ACCESS"
  | "LEGAL_OBLIGATION"
  | "GOODWILL";

export interface ProductRefundConfig {
  content: ContentKind;
  /** The owner's rule: no refund after access is granted (only enforced when the waiver is evidenced). */
  noRefundAfterAccess: boolean;
}

export interface RefundPolicyConfig {
  version: string;
  /** Wording version the customer saw. A consent is only valid for the wording it was given to. */
  products: Partial<Record<Product, ProductRefundConfig>>;
}

export interface WaiverConsent {
  /** When the customer ticked the box. */
  acceptedAt: Date;
  /** Version of the wording shown (must be a version that contains BOTH the consent and the acknowledgement). */
  textVersion: string;
  /** The wording contained both the express consent to immediate performance AND the acknowledgement of losing the right. */
  coversConsentAndAcknowledgement: boolean;
  /** When the confirmation was sent to the customer on a durable medium (email). */
  confirmationSentAt: Date | null;
}

export interface RefundContext {
  product: Product;
  reason: RefundReason;
  /** When access to the digital content/service was actually granted. Null if never. */
  accessGrantedAt: Date | null;
  consent: WaiverConsent | null;
  /** Wording versions the business considers legally sufficient. */
  validTextVersions: readonly string[];
}

export type RefundRecommendation =
  | { outcome: "ALLOWED"; reasons: string[]; policyVersion: string }
  | { outcome: "DENIED_WITHDRAWAL_WAIVED"; reasons: string[]; policyVersion: string }
  | { outcome: "REVIEW_REQUIRED"; reasons: string[]; policyVersion: string };

export function recommendRefund(ctx: RefundContext, config: RefundPolicyConfig): RefundRecommendation {
  const v = config.version;
  const review = (...reasons: string[]): RefundRecommendation => ({ outcome: "REVIEW_REQUIRED", reasons, policyVersion: v });
  const allowed = (...reasons: string[]): RefundRecommendation => ({ outcome: "ALLOWED", reasons, policyVersion: v });
  const denied = (...reasons: string[]): RefundRecommendation => ({ outcome: "DENIED_WITHDRAWAL_WAIVED", reasons, policyVersion: v });

  const product = config.products[ctx.product];
  if (!product) return review(`no refund policy is configured for ${ctx.product}`);

  // Money taken in error is never "kept" by a no-refund rule.
  if (ctx.reason === "DUPLICATE_CHARGE") return allowed("a duplicate charge is not owed: the second payment is returned");
  if (ctx.reason === "TECHNICAL_FAILURE_NO_ACCESS") {
    return ctx.accessGrantedAt === null
      ? allowed("the customer paid but never received access")
      : review("the customer reports a technical failure although access was granted: check what was delivered");
  }
  if (ctx.reason === "LEGAL_OBLIGATION") return review("a legal obligation to refund: an administrator must decide");
  if (ctx.reason === "GOODWILL") return review("goodwill refunds are an administrator's decision");

  // CUSTOMER_WITHDRAWAL
  switch (product.content) {
    case "PHYSICAL_GOODS":
      return review("physical goods keep the withdrawal right: check the delivery date and the return conditions; no automatic refusal");
    case "LIVE_EVENT":
      return review("dated online events: whether a withdrawal exception applies needs legal review");
    case "DIGITAL_CONTENT":
    case "ONLINE_SERVICE":
      break;
  }

  if (!product.noRefundAfterAccess) return review("this product is not configured as non-refundable after access");
  if (ctx.accessGrantedAt === null) return allowed("no access was granted yet, so the right of withdrawal is intact");

  // Access was granted. The refusal is only defensible with evidence of the waiver.
  const c = ctx.consent;
  if (!c) return review("access was granted but there is NO record of the customer's consent and acknowledgement: refusing could be unlawful");
  const problems: string[] = [];
  if (!c.coversConsentAndAcknowledgement) problems.push("the wording shown did not contain both the express consent and the acknowledgement of losing the right");
  if (!ctx.validTextVersions.includes(c.textVersion)) problems.push(`wording version ${c.textVersion} is not one the business considers sufficient`);
  if (c.acceptedAt.getTime() > ctx.accessGrantedAt.getTime()) problems.push("the consent was given AFTER access had already been granted");
  if (c.confirmationSentAt === null) problems.push("no confirmation was sent to the customer on a durable medium");
  if (problems.length > 0) return review(...problems.map((p) => `waiver not evidenced: ${p}`));

  return denied(
    "digital content: access was granted after the customer's prior express consent and acknowledgement, confirmed on a durable medium",
    `consent wording ${c.textVersion}, accepted ${c.acceptedAt.toISOString()}, access ${ctx.accessGrantedAt.toISOString()}, confirmation ${c.confirmationSentAt?.toISOString()}`,
  );
}
