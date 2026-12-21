import type { Locale } from "@/lib/i18n/config";

export function formatTzs(amount: number, locale: Locale = "en") {
  const formatted = new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));

  return `TZS ${formatted}`;
}

export function formatPercent(value: number, locale: Locale = "en") {
  return new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDate(value: string | Date, locale: Locale = "en") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return locale === "sw" ? "Tarehe haijarekodiwa" : "Date not recorded";
  }

  return new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
