import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

type PublicPlan = {
  plan_id: string;
  name: string;
  currency: string;
  billing_interval: string;
  monthly_amount: number | null;
  annual_amount: number | null;
  trial_days: number | null;
};

async function loadPlans(): Promise<PublicPlan[] | null> {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_public_subscription_plans");

  if (error || !Array.isArray(data)) {
    return null;
  }

  return data as PublicPlan[];
}

function formatAmount(plan: PublicPlan) {
  if (plan.monthly_amount === null || plan.monthly_amount === undefined) {
    return "Amount configured by the platform administrator";
  }

  return `${plan.currency} ${Number(plan.monthly_amount).toLocaleString("en-TZ")} / ${plan.billing_interval.toLowerCase()}`;
}

export default async function LandingPage() {
  const plans = await loadPlans();

  return (
    <main className="min-h-screen bg-[#F6F8F7] text-[#172B25]">
      <header className="border-b border-[#E5EBE7] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold tracking-wide text-[#527A65]">AgriCredit Pro</p>
          <nav className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Link href="/login" className="rounded-xl px-3 py-2 text-[#34483F]">Sign in</Link>
            <Link href="/register/farmer" className="rounded-xl border border-[#DCE5DF] px-3 py-2">Farmer registration</Link>
            <Link href="/register" className="rounded-xl bg-[#172B25] px-3 py-2 text-white">Organisation registration</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[1.5px] text-[#527A65]">Agricultural lending for Tanzania</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight md:text-5xl">
            Assess farms, consent, and loan repayment from one lending record.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[#52645A]">
            AgriCredit Pro helps lending organisations review farmer applications,
            agricultural production, affordability, disbursement, and repayments.
            Farmers keep an independent account and approve every lender relationship.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register/farmer" className="rounded-xl bg-[#172B25] px-5 py-3 text-sm font-semibold text-white">
              Create a farmer account
            </Link>
            <Link href="/register" className="rounded-xl border border-[#DCE5DF] bg-white px-5 py-3 text-sm font-semibold">
              Register a lending organisation
            </Link>
          </div>
        </div>
        <div className="rounded-3xl border border-[#E5EBE7] bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">How access works</h2>
          <ol className="mt-4 space-y-4 text-sm leading-6 text-[#52645A]">
            <li>1. A farmer registers independently and keeps their own credentials.</li>
            <li>2. A lender sends an invitation. The farmer reviews the organisation and the information requested.</li>
            <li>3. The relationship starts only after the farmer approves it.</li>
            <li>4. Yield estimates, production risk, affordability, and the lending decision stay separate.</li>
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="text-2xl font-semibold">Organisation plans</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#52645A]">
          Lending organisations pay for platform access. Farmer accounts are free.
          Subscription invoices are separate from loan disbursements and farmer repayments.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(plans ?? [
            { plan_id: "STARTER", name: "Starter", currency: "TZS", billing_interval: "MONTHLY", monthly_amount: null, annual_amount: null, trial_days: null },
            { plan_id: "PROFESSIONAL", name: "Professional", currency: "TZS", billing_interval: "MONTHLY", monthly_amount: null, annual_amount: null, trial_days: null },
            { plan_id: "ENTERPRISE", name: "Enterprise", currency: "TZS", billing_interval: "MONTHLY", monthly_amount: null, annual_amount: null, trial_days: null },
          ]).map((plan) => (
            <article key={plan.plan_id} className="rounded-2xl border border-[#E5EBE7] bg-white p-5">
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              <p className="mt-2 text-sm text-[#52645A]">
                {plans ? formatAmount(plan) : "Configured amounts load from the platform catalogue when the backend is connected."}
              </p>
              {plan.trial_days ? (
                <p className="mt-2 text-sm text-[#52645A]">{plan.trial_days}-day trial, where configured.</p>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-[#E5EBE7] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-[#52645A] md:flex-row md:items-center md:justify-between">
          <p>Support: use the organisation administrator for lending questions, or sign in to open your account.</p>
          <Link href="/login" className="font-semibold text-[#172B25]">Go to sign in</Link>
        </div>
      </section>
    </main>
  );
}
