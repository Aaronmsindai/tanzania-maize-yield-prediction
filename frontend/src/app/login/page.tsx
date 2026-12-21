"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { getMessages } from "@/lib/i18n/messages";
import { resolveLocale, type Locale } from "@/lib/i18n/config";
import { useSyncExternalStore } from "react";

function readLocaleCookie(): Locale {
  const match = document.cookie.match(/(?:^|; )agricredit_locale=([^;]+)/);
  return resolveLocale(match?.[1]);
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("agricredit-locale", onStoreChange);
  return () => window.removeEventListener("agricredit-locale", onStoreChange);
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const locale = useSyncExternalStore(subscribe, readLocaleCookie, () => "en" as Locale);
  const copy = getMessages(locale);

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
        setError("Sign-in is unavailable until the Supabase public configuration is provided.");
        return;
      }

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

      router.replace("/continue");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordReset() {
    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }

    setResetLoading(true);

    try {
      if (
        !process.env.NEXT_PUBLIC_SUPABASE_URL ||
        !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      ) {
        setError("Password reset is unavailable until the Supabase public configuration is provided.");
        return;
      }

      const supabase = createClient();
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });

      if (resetError) {
        setError("Unable to send a password reset email. Please try again later.");
        return;
      }

      setMessage(
        "If an account exists for this email, a password-reset link will be sent. Check your inbox.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setResetLoading(false);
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
            {locale === "sw" ? "Fedha na usimamizi wa mikopo ya kilimo" : "Agricultural finance and credit management"}
          </p>
          <div className="mt-4 flex justify-center">
            <LanguageSwitcher locale={locale} />
          </div>
        </div>

        <section className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-sm sm:p-8">
          <div className="mb-7">
            <h2 className="text-xl font-semibold text-[#172B25]">
              {copy.welcomeBack}
            </h2>
            <p className="mt-1 text-sm text-[#718078]">
              {locale === "sw" ? "Ingia ili kufungua akaunti yako ya AgriCredit Pro." : "Sign in to access your AgriCredit Pro account."}
            </p>
          </div>

          {!process.env.NEXT_PUBLIC_SUPABASE_URL ||
          !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ? (
            <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {locale === "sw" ? "Kurasa zilizolindwa zinahitaji URL ya umma ya Supabase na ufunguo wa kuchapisha kabla ya kuingia." : "Protected pages need the Supabase public URL and publishable key before sign-in can work."}
            </p>
          ) : null}
          <p className="mb-5 rounded-xl bg-[#F6F8F7] px-3 py-2 text-sm text-[#52645A]">
            {locale === "sw" ? "Ingia kwa akaunti yako ya AgriCredit Pro. Wafanyakazi wa mkopeshaji hawawezi kuingia kama mkulima." : "Sign in with your own AgriCredit Pro account. Lender staff cannot sign in as a farmer."}
          </p>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-[#34483F]"
              >
                {copy.emailAddress}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={locale === "sw" ? "wewe@mfano.com" : "you@organisation.com"}
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-3 text-sm text-[#172B25] outline-none transition placeholder:text-[#A0ACA5] focus:border-[#527A65] focus:ring-2 focus:ring-[#527A65]/15"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-[#34483F]"
                >
                  {copy.password}
                </label>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={resetLoading}
                  className="text-xs font-semibold text-[#527A65] transition hover:text-[#29463A] disabled:opacity-60"
                >
                  {resetLoading ? (locale === "sw" ? "Inatuma..." : "Sending...") : copy.forgotPassword}
                </button>
              </div>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={locale === "sw" ? "Weka nenosiri" : "Enter your password"}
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

            {message && (
              <p
                role="status"
                className="rounded-lg bg-[#F0F6F1] px-3 py-2 text-sm text-[#29463A]"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (locale === "sw" ? "Inaingia..." : "Signing in...") : copy.signIn}
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-xs text-[#89968F]">
          {locale === "sw" ? "Ufikiaji salama kwa watumiaji walioidhinishwa wa AgriCredit Pro." : "Secure access for authorised AgriCredit Pro users."}
        </p>
      </div>
    </main>
  );
}
