import { afterEach, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import {
  paymentWebhookSecretConfigured,
  verifyPaymentWebhookSignature,
} from "./webhook";

const originalSecret = process.env.PAYMENT_WEBHOOK_SECRET;

afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
  } else {
    process.env.PAYMENT_WEBHOOK_SECRET = originalSecret;
  }
});

describe("subscription webhook verification", () => {
  it("treats a missing secret as unconfigured", () => {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
    expect(paymentWebhookSecretConfigured()).toBe(false);
    expect(verifyPaymentWebhookSignature("{}", "abc")).toBe(false);
  });

  it("accepts only a matching HMAC signature", () => {
    process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
    const body = '{"id":"evt_1"}';
    const signature = createHmac("sha256", "test-secret").update(body).digest("hex");

    expect(verifyPaymentWebhookSignature(body, signature)).toBe(true);
    expect(verifyPaymentWebhookSignature(body, `sha256=${signature}`)).toBe(true);
    expect(verifyPaymentWebhookSignature(body, "00")).toBe(false);
    expect(verifyPaymentWebhookSignature('{"id":"evt_2"}', signature)).toBe(false);
  });
});
