import { NextResponse, type NextRequest } from "next/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next");

  if (!hasSupabasePublicConfig()) {
    return NextResponse.redirect(
      new URL("/login?setup=required", requestUrl.origin),
    );
  }

  let safeNext = "/continue";

  if (next && next.startsWith("/") && !next.startsWith("//")) {
    try {
      const candidate = new URL(next, requestUrl.origin);

      if (candidate.origin === requestUrl.origin) {
        safeNext = candidate.pathname + candidate.search + candidate.hash;
      }
    } catch {
      safeNext = "/continue";
    }
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(new URL(safeNext, requestUrl.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/login?error=auth_callback_failed", requestUrl.origin),
  );
}
