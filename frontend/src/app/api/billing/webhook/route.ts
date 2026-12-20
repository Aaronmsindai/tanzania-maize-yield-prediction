import { NextResponse } from "next/server";

export async function POST() {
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
