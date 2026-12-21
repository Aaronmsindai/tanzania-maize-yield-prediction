import Link from "next/link";
import { getMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";

export default function FarmerNav({ locale }: { locale: Locale }) {
  const copy = getMessages(locale);
  const links = [
    ["/farmer", copy.farmerPortalTitle],
    ["/farmer/profile", copy.farmerProfile],
    ["/farmer/farms", copy.farmerFarmsTitle],
    ["/farmer/apply", copy.farmerApply],
    ["/farmer/documents", copy.farmerDocuments],
    ["/farmer/links", copy.linkedLenders],
    ["/farmer/loans", copy.farmerLoansTitle],
    ["/farmer/passport", copy.creditPassport],
    ["/farmer/notifications", copy.notifications],
    ["/farmer/history", copy.farmerHistory],
    ["/farmer/activity", copy.farmerActivity],
    ["/account/security", copy.accountSecurity],
  ] as const;

  return (
    <nav className="border-b border-[#E5EBE7] bg-white px-5 py-3">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-2 text-sm font-semibold">
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="rounded-full border border-[#DCE5DF] bg-[#F6F8F7] px-3 py-1.5 text-[#29463A]"
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
