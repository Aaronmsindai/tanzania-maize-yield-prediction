"use client";

import {
  createContext,
  useContext,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, Loader2 } from "lucide-react";
import { selectOrganisation } from "@/lib/organisations/actions";

export type OrganisationMembership = {
  organisationId: string;
  organisationName: string;
  role: string;
};

type OrganisationContextValue = {
  memberships: OrganisationMembership[];
  organisationId: string;
  organisationName: string;
  role: string;
};

const OrganisationContext =
  createContext<OrganisationContextValue | null>(null);

export function useOrganisation() {
  const context = useContext(OrganisationContext);

  if (!context) {
    throw new Error(
      "useOrganisation must be used within OrganisationProvider.",
    );
  }

  return context;
}

export default function OrganisationProvider({
  children,
  memberships,
  organisationId,
  organisationName,
  role,
}: OrganisationContextValue & {
  children: ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleOrganisationChange = (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const nextOrganisationId = event.target.value;

    if (!nextOrganisationId || nextOrganisationId === organisationId) {
      return;
    }

    startTransition(async () => {
      try {
        await selectOrganisation(nextOrganisationId);
        router.refresh();
      } catch (error) {
        console.error("Organisation switch failed:", error);
        window.alert(
          "Unable to switch organisation. Please try again.",
        );
      }
    });
  };

  return (
    <OrganisationContext.Provider
      value={{
        memberships,
        organisationId,
        organisationName,
        role,
      }}
    >
      <div className="relative z-40 flex min-h-[58px] flex-wrap items-center justify-between gap-3 border-b border-[#E5ECE7] bg-white px-5 py-2.5 shadow-sm md:px-8">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#607568]">
          <Building2 size={16} className="text-[#16865B]" />
          <span>Active organisation</span>
        </div>

        <div className="relative flex min-w-0 items-center">
          <select
            aria-label="Select active organisation"
            value={organisationId}
            onChange={handleOrganisationChange}
            disabled={isPending || memberships.length < 2}
            className="max-w-[260px] appearance-none truncate rounded-lg border border-[#DDE8E0] bg-[#F8FBF9] py-2 pl-3 pr-9 text-xs font-semibold text-[#315542] outline-none transition focus:border-[#16865B] disabled:cursor-default disabled:opacity-100"
          >
            {memberships.map((membership) => (
              <option
                key={membership.organisationId}
                value={membership.organisationId}
              >
                {membership.organisationName}
              </option>
            ))}
          </select>

          {isPending ? (
            <Loader2
              size={14}
              className="pointer-events-none absolute right-3 animate-spin text-[#16865B]"
            />
          ) : (
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-3 text-[#718579]"
            />
          )}
        </div>
      </div>

      {children}
    </OrganisationContext.Provider>
  );
}
