import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claims: { data: { claims: { sub: "admin-1" } } as { claims: { sub: string } | null }, error: null as unknown },
  isPlatformAdmin: { data: true as boolean | null, error: null as unknown },
  review: { data: "APPROVED", error: null as unknown },
  listing: { data: [] as unknown[], error: { message: "missing function" } as unknown },
  applications: { data: [] as unknown[], error: null as unknown },
  createClient: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

import {
  listOrganisationApplicationsForReview,
  reviewOrganisationApplication,
} from "./applications";

describe("platform application review", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.claims = {
      data: { claims: { sub: "admin-1" } },
      error: null,
    };
    mocks.isPlatformAdmin = { data: true, error: null };
    mocks.review = { data: "APPROVED", error: null };
    mocks.listing = {
      data: [],
      error: { message: "missing function" },
    };
    mocks.applications = {
      data: [
        {
          id: "app-1",
          applicant_user_id: "user-1",
          proposed_name: "Kilimo Finance",
          proposed_slug: "kilimo-finance",
          proposed_country: "Tanzania",
          status: "PENDING",
          created_at: "2026-12-20T00:00:00Z",
        },
      ],
      error: null,
    };

    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`REDIRECT:${path}`);
    });

    mocks.createClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockImplementation(async () => mocks.claims),
      },
      rpc: vi.fn(async (fn: string) => {
        if (fn === "is_platform_admin") {
          return mocks.isPlatformAdmin;
        }

        if (fn === "review_organisation_application") {
          return mocks.review;
        }

        if (fn === "list_organisation_applications_for_review") {
          return mocks.listing;
        }

        return { data: null, error: { message: "unknown rpc" } };
      }),
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          order: vi.fn(async () => mocks.applications),
        })),
      })),
    });
  });

  it("redirects unauthenticated reviewers to login", async () => {
    mocks.claims = { data: { claims: null }, error: null };

    await expect(
      reviewOrganisationApplication("app-1", "APPROVED"),
    ).rejects.toThrow("REDIRECT:/login");
  });

  it("blocks organisation staff from reviewing applications", async () => {
    mocks.isPlatformAdmin = { data: false, error: null };

    await expect(
      reviewOrganisationApplication("app-1", "APPROVED"),
    ).rejects.toThrow("REDIRECT:/continue");
  });

  it("allows a platform administrator to approve an application", async () => {
    await expect(
      reviewOrganisationApplication("app-1", "APPROVED"),
    ).resolves.toEqual({ success: true });

    expect(mocks.revalidatePath).toHaveBeenCalledWith("/platform");
  });

  it("lists applications without lender financial tables", async () => {
    const applications = await listOrganisationApplicationsForReview();

    expect(applications).toHaveLength(1);
    expect(applications[0]?.proposed_slug).toBe("kilimo-finance");
    expect(applications[0]).not.toHaveProperty("loan_amount");
  });
});
