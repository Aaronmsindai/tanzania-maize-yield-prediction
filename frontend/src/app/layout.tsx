
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgriCredit Pro | Agricultural Finance",
  description:
    "Intelligent agricultural credit assessment and portfolio management platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
