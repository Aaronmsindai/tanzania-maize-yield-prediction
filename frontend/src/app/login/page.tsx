"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (signInError) {
        setError("Unable to sign in. Check your email and password.");
        return;
      }

      router.replace("/");
      router.refresh();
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
            Agricultural finance and credit management
          </p>
        </div>

        <section className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-sm sm:p-8">
          <div className="mb-7">
            <h2 className="text-xl font-semibold text-[#172B25]">
              Welcome back
            </h2>

            <p className="mt-1 text-sm text-[#718078]">
              Sign in to access your organisation workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-[#34483F]"
              >
                Email address
              </label>

              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@organisation.com"
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-3 text-sm text-[#172B25] outline-none transition placeholder:text-[#A0ACA5] focus:border-[#527A65] focus:ring-2 focus:ring-[#527A65]/15"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium text-[#34483F]"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-3 text-sm text-[#172B25] outline-none transition placeholder:text-[#A0ACA5] focus:border-[#527A65] focus:ring-2 focus:ring-[#527A65]/15"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-xs text-[#89968F]">
          Secure access for authorised AgriCredit Pro users.
        </p>
      </div>
    </main>
  );
}
