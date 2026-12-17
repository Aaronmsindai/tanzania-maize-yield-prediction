"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function checkRecoverySession() {
      try {
        const supabase = createClient();
        const { data, error: sessionError } = await supabase.auth.getUser();

        if (!active) return;

        setValidSession(!sessionError && !!data.user);
      } catch {
        if (active) setValidSession(false);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    checkRecoverySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError("Unable to update your password. Request a new reset link and try again.");
        return;
      }

      await supabase.auth.signOut();
      setMessage("Your password has been updated. Redirecting to login...");
      setTimeout(() => router.replace("/login"), 1800);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-5 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#172B25] text-xl font-bold text-white">
            A
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172B25]">
            AgriCredit Pro
          </h1>
          <p className="mt-2 text-sm text-[#718078]">
            Create a new account password
          </p>
        </div>

        <section className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-sm sm:p-8">
          <h2 className="mb-2 text-xl font-semibold text-[#172B25]">
            Reset your password
          </h2>

          {checkingSession ? (
            <p className="text-sm text-[#718078]">
              Verifying your recovery link...
            </p>
          ) : !validSession ? (
            <div className="space-y-4">
              <p className="text-sm text-red-700">
                This password-reset link is invalid or has expired.
              </p>
              <button
                type="button"
                onClick={() => router.replace("/login")}
                className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white hover:bg-[#29463A]"
              >
                Return to login
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-medium text-[#34483F]"
                >
                  New password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm text-[#172B25] outline-none focus:border-[#527A65] focus:ring-2 focus:ring-[#527A65]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-2 block text-sm font-medium text-[#34483F]"
                >
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Enter your new password again"
                  className="w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm text-[#172B25] outline-none focus:border-[#527A65] focus:ring-2 focus:ring-[#527A65]/15"
                />
              </div>

              {error && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}

              {message && (
                <p role="status" className="rounded-lg bg-[#F0F6F1] px-3 py-2 text-sm text-[#29463A]">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Updating password..." : "Update password"}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
