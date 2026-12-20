"use client";

import { useState, type FormEvent } from "react";
import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/client";

export default function AccountSecurityPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (updateError) {
      setError("Unable to update your password. Sign in again and try once more.");
      return;
    }

    setPassword("");
    setConfirmPassword("");
    setNotice("Your password has been updated.");
  }

  return (
    <AccountShell title="Account security" links={[{ href: "/continue", label: "Continue" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Change the password for the account you are signed in with. This does not change another user&apos;s session on a shared device until they sign out.
      </p>
      <form onSubmit={(event) => void handleSubmit(event)} className="grid max-w-md gap-4">
        <label className="text-sm">
          New password
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full rounded-xl border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Confirm password
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="mt-2 w-full rounded-xl border px-3 py-2"
          />
        </label>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {notice ? <p className="text-sm text-[#29463A]">{notice}</p> : null}
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Saving..." : "Update password"}
        </button>
      </form>
    </AccountShell>
  );
}
