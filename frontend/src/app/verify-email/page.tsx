import Link from "next/link";
import AccountShell from "@/components/auth/account-shell";

export default function VerifyEmailPage() {
  return (
    <AccountShell title="Confirm your email" showLogout={false} links={[{ href: "/login", label: "Sign in" }]}>
      <div className="space-y-4 text-sm leading-7 text-[#52645A]">
        <p>
          If email confirmation is required, open the message sent to the address
          you registered. The confirmation link returns to AgriCredit Pro and then
          asks you to sign in or finish the account setup.
        </p>
        <p>
          A farmer account is created only after the confirmed login is signed in.
          An organisation application continues on the registration completion page.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/login" className="rounded-xl bg-[#172B25] px-4 py-2 font-semibold text-white">Sign in</Link>
          <Link href="/register/complete" className="rounded-xl border px-4 py-2 font-semibold">Finish organisation registration</Link>
          <Link href="/register/farmer" className="rounded-xl border px-4 py-2 font-semibold">Farmer registration</Link>
          <Link href="/register/farmer/complete" className="rounded-xl border px-4 py-2 font-semibold">Finish farmer registration</Link>
        </div>
      </div>
    </AccountShell>
  );
}
