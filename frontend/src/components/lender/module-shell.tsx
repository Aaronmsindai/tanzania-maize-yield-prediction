import type { ReactNode } from "react";
import Link from "next/link";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { getMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";

export default function ModuleShell({
  locale,
  title,
  children,
}: {
  locale: Locale;
  title: string;
  children: ReactNode;
}) {
  const copy = getMessages(locale);
  const links = [
    ["/workspace", copy.navOverview],
    ["/farmers", copy.navFarmers],
    ["/farms", copy.navFarms],
    ["/applications", copy.navApplications],
    ["/intelligence", copy.navAssessment],
    ["/loans", copy.navPortfolio],
    ["/repayments", copy.navRepayments],
    ["/documents", copy.navDocuments],
    ["/risk", copy.navRisk],
    ["/stress-test", copy.navStressTest],
    ["/seasonal", copy.navSeasonal],
    ["/integrations", copy.navIntegrations],
    ["/monitoring", copy.navMonitoring],
    ["/reports", copy.navReports],
    ["/notifications", copy.navNotifications],
    ["/activity", copy.navActivity],
    ["/billing", copy.navBilling],
    ["/organisation", copy.navSettings],
  ] as const;

  return (
    <main className="min-h-screen bg-[#f7f4ec] text-[#14352b]">
      <header className="border-b border-[#e0e7e1] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-[#1f7a52]">{copy.brand}</p>
            <h1 className="text-2xl font-semibold">{title}</h1>
          </div>
          <LanguageSwitcher locale={locale} />
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-2 px-5 pb-4 text-sm font-semibold">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="whitespace-nowrap rounded-full border border-[#d5e0d8] bg-[#f7f4ec] px-3 py-1.5">
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-8">{children}</div>
    </main>
  );
}
