import { NextResponse } from "next/server";
import {
  paymentWebhookSecretConfigured,
  verifyPaymentWebhookSignature,
} from "@/lib/billing/webhook";

export async function POST(request: Request) {
  if (!paymentWebhookSecretConfigured()) {
    return NextResponse.json(
      {
        accepted: false,
        status: "UNCONFIGURED",
        message:
          "Payment webhooks are rejected until a provider secret is configured. No subscription payment is marked successful from this endpoint.",
      },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-agricredit-signature");

  if (!verifyPaymentWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      {
        accepted: false,
        status: "REJECTED",
        message: "The webhook signature was not accepted. No subscription payment was recorded.",
      },
      { status: 401 },
    );
  }

  return NextResponse.json(
    {
      accepted: false,
      status: "PROVIDER_NOT_ENABLED",
      message:
        "The signature was accepted, but payment-provider processing is not enabled. No subscription payment is marked successful from this endpoint.",
    },
    { status: 503 },
  );
}
