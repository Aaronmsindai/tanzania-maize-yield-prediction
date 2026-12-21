#!/usr/bin/env python3
"""Report whether AgriCredit Pro Testing public configuration is present.

The script never prints secret values.
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def present(value: str | None) -> bool:
    if not value:
        return False
    lowered = value.lower()
    return "your_project" not in lowered and "your_supabase" not in lowered


def main() -> None:
    web = load_env(ROOT / "frontend" / ".env.local")
    mobile = load_env(ROOT / "mobile" / ".env")
    web_url = web.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    web_key = (
        web.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
        or web.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        or os.environ.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
        or os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    )
    mobile_url = mobile.get("EXPO_PUBLIC_SUPABASE_URL") or os.environ.get("EXPO_PUBLIC_SUPABASE_URL")
    mobile_key = mobile.get("EXPO_PUBLIC_SUPABASE_ANON_KEY") or os.environ.get("EXPO_PUBLIC_SUPABASE_ANON_KEY")

    print(f"frontend/.env.local: {'present' if (ROOT / 'frontend' / '.env.local').exists() else 'missing'}")
    print(f"mobile/.env: {'present' if (ROOT / 'mobile' / '.env').exists() else 'missing'}")
    print(f"web public URL: {'set' if present(web_url) else 'missing'}")
    print(f"web public key: {'set' if present(web_key) else 'missing'}")
    print(f"mobile public URL: {'set' if present(mobile_url) else 'missing'}")
    print(f"mobile public key: {'set' if present(mobile_key) else 'missing'}")
    if present(web_url) and present(mobile_url):
        print(f"web and mobile URLs match: {'yes' if web_url == mobile_url else 'no'}")
    else:
        print("web and mobile URLs match: unchecked")


if __name__ == "__main__":
    main()
