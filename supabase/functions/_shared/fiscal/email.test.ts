// node --experimental-strip-types --test supabase/functions/_shared/fiscal/email.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, retryDelaySeconds } from "./email.ts";

describe("fiscal email helpers", () => {
  test("HTML-escapes every special character in customer-controlled values", () => {
    assert.equal(
      escapeHtml(`A&B <company> "quoted" 'single'`),
      "A&amp;B &lt;company&gt; &quot;quoted&quot; &#39;single&#39;",
    );
  });

  test("does not double-escape already safe text except literal ampersands", () => {
    assert.equal(escapeHtml("AURA Academy"), "AURA Academy");
    assert.equal(escapeHtml("A &amp; B"), "A &amp;amp; B");
  });

  test("email retry backoff is bounded", () => {
    assert.equal(retryDelaySeconds(1), 120);
    assert.equal(retryDelaySeconds(2), 240);
    assert.equal(retryDelaySeconds(20), 21600);
  });
});
