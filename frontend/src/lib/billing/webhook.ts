import { createHmac, timingSafeEqual } from "node:crypto";

export function paymentWebhookSecretConfigured() {
  return Boolean(process.env.PAYMENT_WEBHOOK_SECRET);
}

export function verifyPaymentWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) {
    return false;
  }

  const provided = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");

  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(expected, "utf8"));
}
