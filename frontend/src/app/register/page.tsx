"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type RegistrationMode = "create" | "join";

export default function RegisterPage() {
  const router = useRouter();

  const [mode, setMode] = useState<RegistrationMode>("create");
  const [name, setName] = useState("");
  const [fullName, setFullName] = useState("");
  const [slug, setSlug] = useState("");
  const [country, setCountry] = useState("Tanzania");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function makeSlug(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanSlug = makeSlug(slug);

    if (mode === "create" && !name.trim()) {
      setError("Enter your organisation name.");
      setLoading(false);
      return;
    }

    if (!cleanSlug) {
      setError("Enter a valid organisation slug.");
      setLoading(false);
      return;
    }

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      setLoading(false);
      return;
    }

    const intent = mode === "create"
      ? {
          mode: "create",
          name: name.trim(),
          slug: cleanSlug,
          country: country.trim() || "Tanzania",
        }
      : {
          mode: "join",
          slug: cleanSlug,
        };

    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    ) {
      setError("Organisation registration is unavailable until the Supabase public configuration is provided.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            agricredit_registration_intent: intent,
          },
          emailRedirectTo:
            `${window.location.origin}/auth/callback?next=${encodeURIComponent("/register/complete")}`,
        },
      });

      if (signUpError) {
        console.error("Registration sign-up failed:", signUpError);
        setError("Unable to create your account. Check your details and try again. If you already registered, please sign in.");
        return;
      }

      if (data.session) {
        const result = mode === "create"
          ? await supabase.rpc("submit_organisation_application", {
              p_name: name.trim(),
              p_slug: cleanSlug,
              p_country: country.trim() || "Tanzania",
            })
          : await supabase.rpc("request_organisation_access", {
              p_slug: cleanSlug,
            });

        if (result.error) {
          console.error("Organisation registration request failed:", result.error);
          setError(
            mode === "create"
              ? "Unable to create your organisation. Please check the details and try again."
              : "Unable to submit your organisation access request. Please check the organisation slug and try again."
          );
          return;
        }

        // Clear the one-time registration intent after the RPC succeeds.
        await supabase.auth.updateUser({
          data: { agricredit_registration_intent: null },
        });

        if (mode === "create") {
          router.replace("/account/application");
          router.refresh();
          return;
        }

        router.replace("/account/access-request");
        router.refresh();
        return;
      }

      setMessage(
        "Your account has been created. Check your email and confirm your address. After confirmation, sign in to complete your organisation registration.",
      );
    } catch {
      setError("Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-5 py-12">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#172B25] text-xl font-bold text-white">
            A
          </div>
          <h1 className="text-2xl font-semibold text-[#172B25]">
            AgriCredit Pro
          </h1>
          <p className="mt-2 text-sm text-[#718078]">
            Create your account and connect to an organisation.
          </p>
        </div>

        <section className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold text-[#172B25]">
            Create your account
          </h2>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-[#F2F5F3] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("create");
                setError("");
                setMessage("");
              }}
              className={`rounded-lg px-3 py-3 text-sm font-semibold ${
                mode === "create"
                  ? "bg-white text-[#172B25] shadow-sm"
                  : "text-[#718078]"
              }`}
            >
              Create organisation
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("join");
                setError("");
                setMessage("");
              }}
              className={`rounded-lg px-3 py-3 text-sm font-semibold ${
                mode === "join"
                  ? "bg-white text-[#172B25] shadow-sm"
                  : "text-[#718078]"
              }`}
            >
              Join organisation
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {mode === "create" && (
              <>
                <label className="block text-sm font-medium text-[#34483F]">
                  Organisation name
                  <input
                    required
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      if (!slug) setSlug(makeSlug(event.target.value));
                    }}
                    placeholder="e.g. Kilimo Finance"
                    className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
                  />
                </label>

                <label className="block text-sm font-medium text-[#34483F]">
                  Country
                  <input
                    value={country}
                    onChange={(event) => setCountry(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
                  />
                </label>
              </>
            )}

            <label className="block text-sm font-medium text-[#34483F]">
              Organisation slug
              <input
                required
                value={slug}
                onChange={(event) => setSlug(makeSlug(event.target.value))}
                placeholder="e.g. kilimo-finance"
                className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
              />
              <span className="mt-1 block text-xs text-[#89968F]">
                {mode === "create"
                  ? "A unique identifier for your organisation."
                  : "Enter the exact slug provided by your organisation administrator."}
              </span>
            </label>

            <label className="block text-sm font-medium text-[#34483F]">
              Full name
              <input
                required
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="e.g. Amina Mwinyi"
                className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
              />
            </label>

            <label className="block text-sm font-medium text-[#34483F]">
              Email address
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
              />
            </label>

            <label className="block text-sm font-medium text-[#34483F]">
              Password
              <input
                required
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
              />
            </label>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {message && (
              <p role="status" className="rounded-lg bg-[#F0F6F1] px-3 py-3 text-sm leading-6 text-[#29463A]">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Creating account..."
                : mode === "create"
                  ? "Create account and apply for organisation approval"
                  : "Create account and request access"}
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-sm text-[#718078]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#527A65] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
