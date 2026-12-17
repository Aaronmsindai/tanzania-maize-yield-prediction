
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AccessDeniedPage() {
  const router = useRouter();

  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function makeSlug(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  async function handleRequestAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const cleanSlug = makeSlug(slug);

    if (!cleanSlug) {
      setError("Enter a valid organisation slug.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { error: requestError } = await supabase.rpc(
        "request_organisation_access",
        { p_slug: cleanSlug },
      );

      if (requestError) {
        setError(
          requestError.message.includes("unique")
            ? "You already have a pending organisation access request."
            : requestError.message,
        );
        return;
      }

      setSlug("");
      setMessage(
        "Your access request has been submitted. An organisation administrator must approve it before you can access the dashboard.",
      );
    } catch {
      setError("Unable to submit your request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();

      if (signOutError) {
        setError("Unable to sign out. Please try again.");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-[#E5EBE7] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF1E8] text-2xl text-[#A65B2B]">
          !
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-[#172B25]">
          Access not authorised
        </h1>

        <p className="mt-3 text-sm leading-6 text-[#718078]">
          Your account is signed in, but it does not currently have an active
          membership in an AgriCredit Pro organisation.
        </p>

        <div className="mt-7 border-t border-[#E5EBE7] pt-6 text-left">
          <h2 className="text-base font-semibold text-[#172B25]">
            Request organisation access
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#718078]">
            Enter the organisation slug provided by your administrator.
            Your request will need administrator approval.
          </p>

          <form onSubmit={handleRequestAccess} className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-[#34483F]">
              Organisation slug
              <input
                required
                value={slug}
                onChange={(event) => setSlug(makeSlug(event.target.value))}
                placeholder="e.g. agricredit-pro-demo"
                className="mt-2 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm outline-none focus:border-[#527A65]"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            {message && (
              <p
                role="status"
                className="rounded-lg bg-[#F0F6F1] px-3 py-3 text-sm leading-6 text-[#29463A]"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Submitting request..." : "Request access"}
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut || loading}
          className="mt-5 w-full rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm font-semibold text-[#34483F] transition hover:bg-[#F6F8F7] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
      </section>
    </main>
  );
}
