"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/client";

export default function FarmerRegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [language, setLanguage] = useState("en");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (
        !process.env.NEXT_PUBLIC_SUPABASE_URL ||
        !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      ) {
        setError("Farmer registration is unavailable until the Supabase public configuration is provided.");
        return;
      }

      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            agricredit_farmer_registration: {
              full_name: fullName.trim(),
              phone: phone.trim(),
              preferred_language: language,
            },
          },
          emailRedirectTo:
            `${window.location.origin}/auth/callback?next=${encodeURIComponent("/register/farmer/complete")}`,
        },
      });

      if (signUpError) {
        setError("Unable to create the farmer login. Please try again.");
        return;
      }

      if (!data.session) {
        setMessage(
          "Your farmer login was created. Confirm your email to finish creating the farmer account.",
        );
        return;
      }

      const { error: registerError } = await supabase.rpc(
        "register_farmer_account",
        {
          p_full_name: fullName.trim(),
          p_phone: phone.trim(),
          p_preferred_language: language,
        },
      );

      if (registerError) {
        setError("Unable to create the farmer account.");
        return;
      }

      router.replace("/farmer");
      router.refresh();
    } catch {
      setError("Farmer registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccountShell title="Register as a farmer" showLogout={false}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Create an independent farmer account. This account is separate from
        lender organisation memberships. A lender relationship starts only
        after you authenticate and approve an invitation.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-medium text-[#34483F]">
          Full name
          <input required value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm" />
        </label>
        <label className="block text-sm font-medium text-[#34483F]">
          Phone number
          <input value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm" />
        </label>
        <label className="block text-sm font-medium text-[#34483F]">
          Email address
          <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm" />
        </label>
        <label className="block text-sm font-medium text-[#34483F]">
          Password
          <input required type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm" />
        </label>
        <label className="block text-sm font-medium text-[#34483F]">
          Preferred language
          <select value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm">
            <option value="en">English</option>
            <option value="sw">Swahili</option>
          </select>
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="text-sm text-[#29463A]">{message}</p>}
        <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
          {loading ? "Creating account..." : "Create farmer account"}
        </button>
      </form>
    </AccountShell>
  );
}
