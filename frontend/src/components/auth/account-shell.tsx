"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import LogoutButton from "@/components/auth/logout-button";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { getUiMessages } from "@/lib/i18n/get-messages";
import { resolveLocale, type Locale } from "@/lib/i18n/config";
import { useSyncExternalStore } from "react";

function readLocaleCookie(): Locale {
  const match = document.cookie.match(/(?:^|; )agricredit_locale=([^;]+)/);
  return resolveLocale(match?.[1]);
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("agricredit-locale", onStoreChange);
  return () => window.removeEventListener("agricredit-locale", onStoreChange);
}

export default function AccountShell({
  title,
  children,
  links = [],
  showLogout = true,
}: {
  title: string;
  children: ReactNode;
  links?: Array<{ href: string; label: string }>;
  showLogout?: boolean;
}) {
  const locale = useSyncExternalStore(subscribe, readLocaleCookie, () => "en" as Locale);
  const copy = getUiMessages(locale);

  return (
    <main className="min-h-screen bg-[#F6F8F7] px-5 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#527A65]">{copy.brand}</p>
            <h1 className="mt-1 text-2xl font-semibold text-[#172B25]">
              {title}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm font-semibold text-[#34483F]"
              >
                {link.label}
              </Link>
            ))}
            <LanguageSwitcher locale={locale} />
            {showLogout ? <LogoutButton /> : null}
          </div>
        </div>
        <section className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-sm">
          {children}
        </section>
      </div>
    </main>
  );
}
