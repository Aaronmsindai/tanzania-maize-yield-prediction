"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    setLoading(true);
    setError("");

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
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleSignOut}
        disabled={loading}
        aria-label="Sign out"
        className="inline-flex items-center gap-2 rounded-xl border border-[#E5ECE8] px-3 py-2 text-sm font-medium text-[#52665A] transition hover:bg-[#F2F6F3] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogOut size={16} />
        <span>{loading ? "Signing out..." : "Sign out"}</span>
      </button>

      {error && (
        <span role="alert" className="max-w-40 text-xs text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}
