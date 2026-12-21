"use server";

import { cookies } from "next/headers";
import { resolveLocale } from "./config";

const LOCALE_COOKIE = "agricredit_locale";

export async function setRequestLocale(locale: string) {
  const store = await cookies();
  store.set(LOCALE_COOKIE, resolveLocale(locale), {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
