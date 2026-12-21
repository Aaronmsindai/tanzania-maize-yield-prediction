import "server-only";
import { cookies } from "next/headers";
import { resolveLocale, type Locale } from "./config";

export const LOCALE_COOKIE = "agricredit_locale";

export async function getRequestLocale(): Promise<Locale> {
  const store = await cookies();
  return resolveLocale(store.get(LOCALE_COOKIE)?.value);
}
