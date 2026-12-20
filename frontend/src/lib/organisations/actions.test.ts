import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claims: { data: { claims: { sub: "user-1" } } as { claims: { sub: string } | null } | null, error: null as unknown },
  membership: { data: { organisation_id: "org-a" } as { organisation_id: string } | null, error: null as unknown },
  organisation: { data: { id: "org-a" } as { id: string } | null, error: null as unknown },
  createClient: vi.fn(),
  cookies: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  cookieSet: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

import { selectOrganisation } from "./actions";

describe("selectOrganisation", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.claims = {
      data: { claims: { sub: "user-1" } },
      error: null,
    };

    mocks.membership = {
      data: { organisation_id: "org-a" },
      error: null,
    };

    mocks.organisation = {
      data: { id: "org-a" },
      error: null,
    };

    mocks.cookies.mockResolvedValue({
      set: mocks.cookieSet,
    });

    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`REDIRECT:${path}`);
    });

    mocks.createClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockImplementation(async () => mocks.claims),
      },
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () =>
                  table === "organisation_members"
                    ? mocks.membership
                    : mocks.organisation
                ),
              })),
              maybeSingle: vi.fn(async () =>
                table === "organisation_members"
                  ? mocks.membership
                  : mocks.organisation
              ),
            })),
            maybeSingle: vi.fn(async () =>
              table === "organisation_members"
                ? mocks.membership
                : mocks.organisation
            ),
          })),
        })),
      })),
    });
  });

  it("rejects an empty organisation ID", async () => {
    await expect(selectOrganisation("")).rejects.toThrow(
      "A valid organisation must be selected."
    );

    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users to login", async () => {
    mocks.claims = {
      data: { claims: null },
      error: null,
    };

    await expect(selectOrganisation("org-a")).rejects.toThrow(
      "REDIRECT:/login"
    );

    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });

  it("rejects users without active organisation membership", async () => {
    mocks.membership = { data: null, error: null };

    await expect(selectOrganisation("org-a")).rejects.toThrow(
      "You do not have active membership in that organisation."
    );

    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });

  it("rejects inactive organisations", async () => {
    mocks.organisation = { data: null, error: null };

    await expect(selectOrganisation("org-a")).rejects.toThrow(
      "That organisation is not active."
    );

    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });

  it("sets a secure organisation cookie after successful verification", async () => {
    await expect(selectOrganisation("org-a")).resolves.toEqual({
      success: true,
    });

    expect(mocks.cookieSet).toHaveBeenCalledWith(
      "agri_active_organisation",
      "org-a",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      })
    );

    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });
});
