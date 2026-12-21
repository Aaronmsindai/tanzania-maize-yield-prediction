"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { setRequestLocale } from "@/lib/i18n/locale-actions";
import { resolveLocale, type Locale } from "@/lib/i18n/config";

function readLocaleCookie(): Locale {
  const match = document.cookie.match(/(?:^|; )agricredit_locale=([^;]+)/);
  return resolveLocale(match?.[1]);
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("agricredit-locale", onStoreChange);
  return () => window.removeEventListener("agricredit-locale", onStoreChange);
}

export default function LanguageSwitcher({ locale }: { locale?: Locale }) {
  const router = useRouter();
  const cookieLocale = useSyncExternalStore(subscribe, readLocaleCookie, () => "en" as Locale);
  const current = locale ?? cookieLocale;

  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-[#14352b]">
      <span>{current === "sw" ? "Lugha" : "Language"}</span>
      <select
        className="rounded-full border border-[#c9d5cc] bg-white px-3 py-1.5"
        value={current}
        onChange={(event) => {
          const next = resolveLocale(event.target.value);
          void setRequestLocale(next).then(() => {
            window.dispatchEvent(new Event("agricredit-locale"));
            router.refresh();
          });
        }}
      >
        <option value="en">English</option>
        <option value="sw">Kiswahili</option>
      </select>
    </label>
  );
}
