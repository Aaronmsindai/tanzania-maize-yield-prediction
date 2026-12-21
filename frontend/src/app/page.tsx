import { Suspense } from "react";
import Link from "next/link";
import HeroVisual from "@/components/marketing/hero-visual";
import LandingNav from "@/components/marketing/landing-nav";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { getRequestLocale } from "@/lib/i18n/locale";
import LanguageSwitcher from "@/components/i18n/language-switcher";

type PublicPlan = {
  plan_id: string;
  name: string;
  currency: string;
  billing_interval: string;
  monthly_amount: number | null;
  annual_amount: number | null;
  trial_days: number | null;
  staff_seats: number | null;
  farmer_records: number | null;
};

const fallbackPlans: PublicPlan[] = [
  {
    plan_id: "STARTER",
    name: "Starter",
    currency: "TZS",
    billing_interval: "MONTHLY",
    monthly_amount: null,
    annual_amount: null,
    trial_days: null,
    staff_seats: null,
    farmer_records: null,
  },
  {
    plan_id: "PROFESSIONAL",
    name: "Professional",
    currency: "TZS",
    billing_interval: "MONTHLY",
    monthly_amount: null,
    annual_amount: null,
    trial_days: null,
    staff_seats: null,
    farmer_records: null,
  },
  {
    plan_id: "ENTERPRISE",
    name: "Enterprise",
    currency: "TZS",
    billing_interval: "MONTHLY",
    monthly_amount: null,
    annual_amount: null,
    trial_days: null,
    staff_seats: null,
    farmer_records: null,
  },
];

const planOrder = ["STARTER", "PROFESSIONAL", "ENTERPRISE"];

async function loadPlans(): Promise<{ plans: PublicPlan[]; limitsConnected: boolean } | null> {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  const supabase = await createClient();
  const catalogue = await supabase.rpc("list_public_plan_catalogue");

  if (!catalogue.error && Array.isArray(catalogue.data)) {
    return { plans: catalogue.data as PublicPlan[], limitsConnected: true };
  }

  const { data, error } = await supabase.rpc("list_public_subscription_plans");
  if (error || !Array.isArray(data)) {
    return null;
  }

  return {
    limitsConnected: false,
    plans: (data as PublicPlan[]).map((plan) => ({
      ...plan,
      staff_seats: null,
      farmer_records: null,
    })),
  };
}

function formatAmount(plan: PublicPlan, catalogueConnected: boolean) {
  if (!catalogueConnected) {
    return "Price is published from the platform catalogue when the backend is connected.";
  }

  if (plan.monthly_amount === null || plan.monthly_amount === undefined) {
    return "Amount configured by the platform administrator";
  }

  return `${plan.currency} ${Number(plan.monthly_amount).toLocaleString("en-TZ")} / ${plan.billing_interval.toLowerCase()}`;
}

function formatLimit(value: number | null, connected: boolean, label: string) {
  if (!connected) {
    return `${label} load from the platform catalogue`;
  }

  if (value === null) {
    return `No configured ${label.toLowerCase()} limit`;
  }

  return `${value.toLocaleString("en-TZ")} ${label.toLowerCase()}`;
}

export default function LandingPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f4ec] text-sm text-[#52645a]">
          AgriCredit Pro
        </main>
      }
    >
      <LandingContent />
    </Suspense>
  );
}

async function LandingContent() {
  const locale = await getRequestLocale();
  const catalogue = await loadPlans();
  const plans = catalogue?.plans ?? null;
  const catalogueConnected = plans !== null;
  const limitsConnected = catalogue?.limitsConnected === true;
  const displayedPlans = [...(plans ?? fallbackPlans)].sort(
    (left, right) => planOrder.indexOf(left.plan_id) - planOrder.indexOf(right.plan_id),
  );

  return (
    <main className="min-h-screen bg-[#f7f4ec] text-[#14352b]">
      <LandingNav />
      <div className="mx-auto flex max-w-6xl justify-end px-5 pt-4">
        <LanguageSwitcher locale={locale} />
      </div>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[1.8px] text-[#1f7a52]">
            Agricultural lending for Tanzania
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">
            Farm credit, consent, and repayment on one lending record.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[#4d6157] md:text-lg">
            AgriCredit Pro is the operating platform for lenders who finance
            farmers. It keeps farmer accounts independent, records consent before
            a lender can see a farm, and separates yield assessment from the
            credit decision.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/register/farmer"
              className="rounded-full bg-[#14352b] px-5 py-3 text-center text-sm font-semibold text-white"
            >
              Create a farmer account
            </Link>
            <Link
              href="/register"
              className="rounded-full border border-[#c9d5cc] bg-white px-5 py-3 text-center text-sm font-semibold"
            >
              Register a lending organisation
            </Link>
          </div>
          <p className="mt-4 text-sm text-[#5d7167]">
            Farmer registration and organisation registration are separate.
            A farmer account is free.
          </p>
        </div>
        <HeroVisual />
      </section>

      <section className="border-y border-[#e0e7e1] bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 md:grid-cols-3">
          {[
            ["Independent farmer accounts", "Farmers keep their own credentials and approve each lender link."],
            ["Consent before access", "Profile, farm, loan, and repayment details open only for the scopes the farmer grants."],
            ["Separate money records", "Subscription invoices stay apart from loan disbursements and farmer repayments."],
          ].map(([title, detail]) => (
            <article key={title}>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#52645a]">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="farmers" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-16">
        <p className="text-sm font-semibold uppercase tracking-[1.6px] text-[#1f7a52]">Farmer services</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight">A farmer account that stays under the farmer&apos;s control.</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {[
            ["Register independently", "Create a farmer account without joining a lender first. Organisation staff use a different registration path."],
            ["Review lender invitations", "See the organisation and the information requested before approving or rejecting the relationship."],
            ["Keep farm records", "Record farms and crops, then choose whether a linked lender may read farm details."],
            ["Apply and follow loans", "Submit an application only to an approved lender, then follow application status, loans, and repayments that consent allows."],
          ].map(([title, detail]) => (
            <article key={title} className="rounded-3xl border border-[#e0e7e1] bg-white p-6">
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#52645a]">{detail}</p>
            </article>
          ))}
        </div>
        <Link href="/register/farmer" className="mt-6 inline-flex rounded-full bg-[#14352b] px-5 py-3 text-sm font-semibold text-white">
          Start farmer registration
        </Link>
      </section>

      <section id="lenders" className="scroll-mt-24 bg-[#14352b] text-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="text-sm font-semibold uppercase tracking-[1.6px] text-[#e7c77a]">Lender services</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight">A workspace for credit officers, loan managers, and auditors.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ["Organisation workspace", "Review applications, farmer records, authorised farms, and the loan portfolio for the active organisation."],
              ["Role-based work", "Credit officers review applications. Loan managers authorise loans and record repayments. Auditors read without changing records."],
              ["Subscription access", "Organisations choose Starter, Professional, or Enterprise. Plan invoices are platform fees, not farmer loan balances."],
            ].map(([title, detail]) => (
              <article key={title} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#d5e4db]">{detail}</p>
              </article>
            ))}
          </div>
          <Link href="/register" className="mt-6 inline-flex rounded-full bg-[#e7c77a] px-5 py-3 text-sm font-semibold text-[#14352b]">
            Register a lending organisation
          </Link>
        </div>
      </section>

      <section id="risk" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-16">
        <p className="text-sm font-semibold uppercase tracking-[1.6px] text-[#1f7a52]">Agricultural risk assessment</p>
        <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight">Yield class, production risk, affordability, and the lending decision stay separate.</h2>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-[#52645a]">
          The maize model estimates whether a field is likely to reach at least
          1.0 ton per hectare. That yield-class probability is not a repayment
          probability, and it does not approve or reject a loan. Affordability
          uses recorded farm income and the simple-interest repayment. A credit
          officer still makes the decision.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Yield assessment", "Officers enter season, area, GPS, and administrative codes. The result is stored as an underwriting note, hidden from the farmer portal."],
            ["Affordability", "Net farm income is compared with estimated repayment. Coverage is a lending input, not a model score."],
            ["Human review", "Supporting documents, field notes, and officer comments sit beside the figures. The platform does not replace the credit decision."],
          ].map(([title, detail]) => (
            <article key={title} className="rounded-3xl border border-[#e0e7e1] bg-white p-6">
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#52645a]">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="loans" className="scroll-mt-24 border-y border-[#e0e7e1] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="text-sm font-semibold uppercase tracking-[1.6px] text-[#1f7a52]">Loan management</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight">From application to repayment, on the organisation ledger.</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              ["1", "Application", "A linked farmer or authorised officer records the request, purpose, and farm figures."],
              ["2", "Review", "A credit officer approves, rejects, or asks for more information. Documents can be attached to the application."],
              ["3", "Authorisation", "A loan manager creates the loan and monthly schedule after approval."],
              ["4", "Repayment", "Payments reduce the schedule. Overdue instalments appear in risk monitoring."],
            ].map(([step, title, detail]) => (
              <li key={step} className="rounded-3xl bg-[#f7f4ec] p-5">
                <p className="text-sm font-semibold text-[#1f7a52]">{step}</p>
                <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#52645a]">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="consent" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-16">
        <p className="text-sm font-semibold uppercase tracking-[1.6px] text-[#1f7a52]">Consent and privacy</p>
        <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight">How farmer access works</h2>
        <ol className="mt-6 max-w-3xl space-y-4 text-sm leading-7 text-[#52645a]">
          <li>1. A farmer registers independently and keeps their own credentials.</li>
          <li>2. A lender sends an invitation. The farmer reviews the organisation and the information requested.</li>
          <li>3. The relationship starts only after the farmer approves it.</li>
          <li>4. Yield estimates, production risk, affordability, and the lending decision stay separate.</li>
        </ol>
        <p className="mt-6 max-w-3xl text-sm leading-7 text-[#52645a]">
          Consent can cover profile, farm details, application status, loan
          details, repayment history, and the credit passport. Underwriting notes,
          including yield-class results, stay in the lender workspace. Revoking a
          link stops further authorised reads. Subscription billing never charges
          the farmer account.
        </p>
      </section>

      <section id="plans" className="scroll-mt-24 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-3xl font-semibold tracking-tight">Organisation plans</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#52645a]">
            Lending organisations pay for platform access. Farmer accounts are free.
            Amounts below come from the platform catalogue and are not invented on
            this page. Subscription invoices are separate from loan disbursements
            and farmer repayments.
          </p>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {displayedPlans.map((plan) => (
              <article
                key={plan.plan_id}
                className={`rounded-[28px] border p-6 ${
                  plan.plan_id === "PROFESSIONAL"
                    ? "border-[#14352b] bg-[#14352b] text-white"
                    : "border-[#e0e7e1] bg-[#f7f4ec]"
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-[1.5px] opacity-70">{plan.plan_id}</p>
                <h3 className="mt-2 text-2xl font-semibold">{plan.name}</h3>
                <p className="mt-4 text-sm leading-6 opacity-80">{formatAmount(plan, catalogueConnected)}</p>
                {plan.trial_days ? (
                  <p className="mt-2 text-sm opacity-80">{plan.trial_days}-day trial, where configured.</p>
                ) : null}
                <ul className="mt-5 space-y-2 text-sm leading-6">
                  <li>{formatLimit(plan.staff_seats, limitsConnected, "staff seats")}</li>
                  <li>{formatLimit(plan.farmer_records, limitsConnected, "farmer records")}</li>
                  <li>Farmer portal access for linked farmers</li>
                </ul>
                <Link
                  href="/register"
                  className={`mt-6 inline-flex rounded-full px-4 py-2 text-sm font-semibold ${
                    plan.plan_id === "PROFESSIONAL"
                      ? "bg-[#e7c77a] text-[#14352b]"
                      : "bg-[#14352b] text-white"
                  }`}
                >
                  Register an organisation
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-[#10261f] text-[#d5e4db]">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-[1.2fr_0.8fr_0.8fr]">
          <div>
            <p className="text-lg font-semibold text-white">AgriCredit Pro</p>
            <p className="mt-3 max-w-sm text-sm leading-6">
              Agricultural finance software for lenders and the farmers they serve
              in Tanzania. Farmer consent stays required before a lender relationship begins.
            </p>
          </div>
          <div className="text-sm">
            <p className="font-semibold text-white">Accounts</p>
            <div className="mt-3 flex flex-col gap-2">
              <Link href="/register/farmer">Farmer registration</Link>
              <Link href="/register">Organisation registration</Link>
              <Link href="/login">Sign in</Link>
            </div>
          </div>
          <div className="text-sm">
            <p className="font-semibold text-white">Support</p>
            <p className="mt-3 leading-6">
              Lending questions go to the organisation administrator. Account
              access starts from sign in.
            </p>
            <a href="#consent" className="mt-3 inline-block font-semibold text-white">
              Read the consent explanation
            </a>
            <div className="mt-3 flex flex-col gap-2">
              <Link href="/terms">Terms of use</Link>
              <Link href="/privacy">Privacy notice</Link>
              <Link href="/verify-email">Email confirmation</Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
