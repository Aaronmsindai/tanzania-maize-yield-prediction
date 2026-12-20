"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";

const links = [
  { href: "#farmers", label: "Farmers" },
  { href: "#lenders", label: "Lenders" },
  { href: "#risk", label: "Risk assessment" },
  { href: "#loans", label: "Loan management" },
  { href: "#plans", label: "Plans" },
  { href: "#consent", label: "Consent" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#d9e3dc] bg-[#f7f4ec]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="flex shrink-0 items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#14352b] text-[#e7c77a]">
            <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
              <path
                d="M16 26c0-8 4.5-13 11-15-1 8-5 13-11 15Z"
                fill="currentColor"
              />
              <path
                d="M16 26C16 18 11.5 13 5 11c1 8 5 13 11 15Z"
                fill="#8fbf9a"
              />
              <path d="M16 26V8" stroke="#f7f4ec" strokeWidth="1.6" />
            </svg>
          </span>
          <span>
            <span className="block text-[15px] font-semibold tracking-tight text-[#14352b]">
              AgriCredit Pro
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[1.6px] text-[#6d7f74]">
              Agricultural finance
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-4 text-sm font-medium text-[#355044] xl:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="whitespace-nowrap hover:text-[#14352b]">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          <Link
            href="/login"
            className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-[#14352b]"
          >
            Sign in
          </Link>
          <Link
            href="/register/farmer"
            className="whitespace-nowrap rounded-full border border-[#c9d5cc] bg-white px-4 py-2 text-sm font-semibold text-[#14352b]"
          >
            Farmer registration
          </Link>
          <Link
            href="/register"
            className="whitespace-nowrap rounded-full bg-[#14352b] px-4 py-2 text-sm font-semibold text-white"
          >
            Organisation registration
          </Link>
        </div>

        <button
          type="button"
          className="rounded-xl border border-[#d5e0d8] bg-white p-2 text-[#14352b] xl:hidden"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-[#e4ebe6] bg-[#f7f4ec] px-5 py-4 xl:hidden">
          <nav className="flex flex-col gap-3 text-sm font-semibold text-[#14352b]">
            {links.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
                {link.label}
              </a>
            ))}
            <Link href="/login" onClick={() => setOpen(false)}>
              Sign in
            </Link>
            <Link
              href="/register/farmer"
              className="rounded-full border border-[#c9d5cc] bg-white px-4 py-3 text-center"
              onClick={() => setOpen(false)}
            >
              Farmer registration
            </Link>
            <Link
              href="/register"
              className="rounded-full bg-[#14352b] px-4 py-3 text-center text-white"
              onClick={() => setOpen(false)}
            >
              Organisation registration
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
