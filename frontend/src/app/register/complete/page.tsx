"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type RegistrationIntent =
  | {
      mode: "create";
      name: string;
      slug: string;
      country: string;
    }
  | {
      mode: "join";
      slug: string;
    };

function readIntent(value: unknown): RegistrationIntent | null {
  if (!value || typeof value !== "object") return null;

  const intent = value as Record<string, unknown>;

  if (
    intent.mode === "create" &&
    typeof intent.name === "string" &&
    typeof intent.slug === "string" &&
    typeof intent.country === "string"
  ) {
    return {
      mode: "create",
      name: intent.name,
      slug: intent.slug,
      country: intent.country,
    };
  }

  if (
    intent.mode === "join" &&
    typeof intent.slug === "string"
  ) {
    return {
      mode: "join",
      slug: intent.slug,
    };
  }

  return null;
}

export default function CompleteRegistrationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function completeRegistration() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        setError("Your confirmation session could not be verified. Please sign in.");
        return;
      }

      const intent = readIntent(
        userData.user.user_metadata?.agricredit_registration_intent,
      );

      if (!intent) {
        setError(
          "Registration details were not found. Please return to registration and try again.",
        );
        return;
      }

      const result = intent.mode === "create"
        ? await supabase.rpc("submit_organisation_application", {
            p_name: intent.name,
            p_slug: intent.slug,
            p_country: intent.country,
          })
        : await supabase.rpc("request_organisation_access", {
            p_slug: intent.slug,
          });

      if (result.error) {
        console.error("Registration completion failed:", result.error);
        setError(
          intent.mode === "create"
            ? "Unable to create your organisation. Please try again."
            : "Unable to submit your organisation access request. Please try again."
        );
        return;
      }

      // Clear the one-time registration intent after the RPC succeeds.
      // Cleanup failure must not invalidate a successful registration.
      await supabase.auth.updateUser({
        data: { agricredit_registration_intent: null },
      });

      if (intent.mode === "create") {
        router.replace("/account/application");
        router.refresh();
        return;
      }

      router.replace("/account/access-request");
      router.refresh();
      return;
    } catch {
      setError("Unable to complete registration. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-[#E5EBE7] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-[#172B25]">
          Complete registration
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#718078]">
          Your email confirmation has been received. Continue to complete your organisation registration.
        </p>

        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mt-5 rounded-lg bg-[#F0F6F1] px-3 py-3 text-sm leading-6 text-[#29463A]">
            {message}
          </p>
        )}

        {!message && (
          <button
            type="button"
            onClick={completeRegistration}
            disabled={loading}
            className="mt-7 w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white hover:bg-[#29463A] disabled:opacity-60"
          >
            {loading ? "Completing..." : "Complete registration"}
          </button>
        )}

        <p className="mt-6 text-center text-sm text-[#718078]">
          <Link href="/login" className="font-semibold text-[#527A65] hover:underline">
            Return to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
