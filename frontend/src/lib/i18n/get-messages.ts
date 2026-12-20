import { DEFAULT_LOCALE, resolveLocale, type Locale } from "./config";
import { getMessages, type MessageKey } from "./messages";

export function getUiMessages(locale?: string | null) {
  return getMessages(resolveLocale(locale ?? DEFAULT_LOCALE));
}

export function translate(
  key: MessageKey,
  locale?: string | null,
) {
  return getUiMessages(locale)[key];
}

export type { Locale, MessageKey };
