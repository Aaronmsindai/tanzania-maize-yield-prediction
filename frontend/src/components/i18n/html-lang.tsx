"use client";

import { useEffect } from "react";
import { resolveLocale } from "@/lib/i18n/config";

function readLocale() {
  const match = document.cookie.match(/(?:^|; )agricredit_locale=([^;]+)/);
  return resolveLocale(match?.[1]);
}

export default function HtmlLang() {
  useEffect(() => {
    const apply = () => {
      document.documentElement.lang = readLocale();
    };
    apply();
    window.addEventListener("agricredit-locale", apply);
    return () => window.removeEventListener("agricredit-locale", apply);
  }, []);

  return null;
}
