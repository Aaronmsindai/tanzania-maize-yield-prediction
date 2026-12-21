import type { Locale } from "./config";

export function uiText(locale: Locale, english: string, swahili: string) {
  return locale === "sw" ? swahili : english;
}
