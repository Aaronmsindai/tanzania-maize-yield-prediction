import type { Metadata } from "next";
import "./globals.css";
import HtmlLang from "@/components/i18n/html-lang";

export const metadata: Metadata = {
  title: "AgriCredit Pro | Agricultural Finance",
  description:
    "Agricultural lending for Tanzania. Farmer consent, farm assessment, loan management, and organisation subscriptions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <HtmlLang />
        {children}
      </body>
    </html>
  );
}
