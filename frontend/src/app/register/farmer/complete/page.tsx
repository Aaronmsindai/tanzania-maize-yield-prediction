"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/client";

type FarmerRegistration = {
  full_name: string;
  phone: string;
  preferred_language: string;
};

function readFarmerRegistration(value: unknown): FarmerRegistration | null {
  if (!value || typeof value !== "object") return null;
  const intent = value as Record<string, unknown>;
  if (typeof intent.full_name !== "string" || intent.full_name.trim().length < 2) {
    return null;
  }
  return {
    full_name: intent.full_name,
    phone: typeof intent.phone === "string" ? intent.phone : "",
    preferred_language: intent.preferred_language === "sw" ? "sw" : "en",
  };
}

export default function CompleteFarmerRegistrationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function completeRegistration() {
    setLoading(true);
    setError("");

    try {
      if (
        !process.env.NEXT_PUBLIC_SUPABASE_URL ||
        !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      ) {
        setError("Farmer registration is unavailable until the Supabase public configuration is provided.");
        return;
      }

      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setError("Confirm your email, or sign in, before finishing the farmer account.");
        return;
      }

      const existing = await supabase
        .from("farmer_accounts")
        .select("id")
        .eq("user_id", userData.user.id)
        .maybeSingle();

      if (existing.data?.id) {
        router.replace("/farmer");
        router.refresh();
        return;
      }

      const intent = readFarmerRegistration(
        userData.user.user_metadata?.agricredit_farmer_registration,
      );
      if (!intent) {
        setError("Farmer registration details were not found. Register again after signing out, or sign in if the account already exists.");
        return;
      }

      const { error: registerError } = await supabase.rpc("register_farmer_account", {
        p_full_name: intent.full_name,
        p_phone: intent.phone,
        p_preferred_language: intent.preferred_language,
      });

      if (registerError) {
        setError(registerError.message || "Unable to create the farmer account.");
        return;
      }

      await supabase.auth.updateUser({
        data: { agricredit_farmer_registration: null },
      });

      router.replace("/farmer");
      router.refresh();
    } catch {
      setError("Unable to finish farmer registration. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccountShell
      title="Finish farmer registration"
      showLogout={false}
      links={[{ href: "/login", label: "Sign in" }, { href: "/verify-email", label: "Email confirmation" }]}
    >
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        After the confirmation link signs you in, create the independent farmer
        account. A lender still cannot link this account until you approve an invitation.
      </p>
      {error ? <p role="alert" className="mb-4 text-sm text-red-700">{error}</p> : null}
      <button
        type="button"
        disabled={loading}
        onClick={() => void completeRegistration()}
        className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {loading ? "Creating farmer account..." : "Create farmer account"}
      </button>
    </AccountShell>
  );
}
