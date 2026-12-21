"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Building2,
  Users,
  ShieldCheck,
  Clock3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  AlertCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useOrganisation } from "@/components/organisations/organisation-provider";

type Role =
  | "ORG_ADMIN"
  | "CREDIT_OFFICER"
  | "LOAN_MANAGER"
  | "FIELD_OFFICER"
  | "AUDITOR";

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type MemberRow = {
  id: string;
  organisation_id: string;
  user_id: string;
  role: Role;
  status: "ACTIVE" | "INVITED" | "SUSPENDED";
  created_at: string;
  full_name: string | null;
  email: string | null;
};

type JoinRequest = {
  id: string;
  organisation_id: string;
  user_id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requested_at: string;
  full_name: string | null;
  email: string | null;
};

const roleLabels: Record<Role, string> = {
  ORG_ADMIN: "Organisation Admin",
  CREDIT_OFFICER: "Credit Officer",
  LOAN_MANAGER: "Loan Manager",
  FIELD_OFFICER: "Field Officer",
  AUDITOR: "Auditor",
};

const statusLabels: Record<MemberRow["status"], string> = {
  ACTIVE: "Active",
  INVITED: "Invited",
  SUSPENDED: "Suspended",
};

function shortUserId(userId: string) {
  return `${userId.slice(0, 8)}…${userId.slice(-4)}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function OrganisationPage() {
  const supabase = createClient();
  const { organisationId, organisationName, role } = useOrganisation();

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [search, setSearch] = useState("");
  const [approvalRoles, setApprovalRoles] = useState<
    Record<string, Exclude<Role, "ORG_ADMIN">>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("CREDIT_OFFICER");
  const [invitations, setInvitations] = useState<
    Array<{ invitation_id: string; invited_email: string; role: string; status: string; expires_at: string }>
  >([]);
  const [profileName, setProfileName] = useState("");
  const [profileCountry, setProfileCountry] = useState("");
  const [profileSlug, setProfileSlug] = useState("");

  const isAdmin = role === "ORG_ADMIN";

  const loadData = useCallback(async (showRefresh = false) => {
    await Promise.resolve();
    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setMembers([]);
      setRequests([]);
    }

    setError("");

    try {
      if (!organisationId) {
        throw new Error("No active organisation is selected.");
      }

      if (!role) {
        throw new Error("Your organisation role could not be verified.");
      }

      const { data: organisationRow, error: organisationError } = await supabase
        .from("organisations")
        .select("name, slug, country")
        .eq("id", organisationId)
        .maybeSingle();

      if (organisationError) {
        throw organisationError;
      }

      setProfileName(organisationRow?.name ?? organisationName ?? "");
      setProfileSlug(organisationRow?.slug ?? "");
      setProfileCountry(organisationRow?.country ?? "");

      const { data: memberRows, error: membersError } = await supabase
        .from("organisation_members")
        .select("id, organisation_id, user_id, role, status, created_at")
        .eq("organisation_id", organisationId)
        .order("created_at", { ascending: false });

      if (membersError) {
        throw membersError;
      }

      let requestRows: JoinRequest[] = [];

      if (role === "ORG_ADMIN") {
        const { data, error: requestsError } = await supabase
          .from("organisation_join_requests")
          .select("id, organisation_id, user_id, status, requested_at")
          .eq("organisation_id", organisationId)
          .eq("status", "PENDING")
          .order("requested_at", { ascending: true });

        if (requestsError) {
          throw requestsError;
        }

        requestRows = (data ?? []).map((request) => ({
          ...request,
          full_name: null,
          email: null,
        })) as JoinRequest[];
      }

      const memberUserIds = (memberRows ?? []).map((row) => row.user_id);
      const requestUserIds = requestRows.map((request) => request.user_id);
      const profileUserIds = Array.from(
        new Set([...memberUserIds, ...requestUserIds]),
      );

      let profiles: Profile[] = [];

      if (profileUserIds.length > 0) {
        const { data: profileRows, error: profilesError } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", profileUserIds);

        if (profilesError) {
          throw profilesError;
        }

        profiles = (profileRows ?? []) as Profile[];
      }

      const profileById = new Map(
        profiles.map((profile) => [profile.id, profile]),
      );

      if (role === "ORG_ADMIN") {
        const { data: invitationRows, error: invitationError } = await supabase.rpc(
          "list_organisation_staff_invitations",
          { p_organisation_id: organisationId },
        );
        if (invitationError) {
          throw invitationError;
        }
        setInvitations(Array.isArray(invitationRows) ? invitationRows : []);
      } else {
        setInvitations([]);
      }

      setMembers(
        (memberRows ?? []).map((row) => {
          const profile = profileById.get(row.user_id);

          return {
            ...row,
            full_name: profile?.full_name ?? null,
            email: profile?.email ?? null,
          };
        }) as MemberRow[],
      );

      setRequests(
        requestRows.map((request) => {
          const profile = profileById.get(request.user_id);

          return {
            ...request,
            full_name: profile?.full_name ?? null,
            email: profile?.email ?? null,
          };
        }),
      );
    } catch (err) {
      console.error("Organisation data loading failed:", err);
      setError(
        "Unable to load organisation data. Please refresh and try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [supabase, organisationId, organisationName, role]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!organisationId) {
      setError("No active organisation is selected.");
      return;
    }

    const { error: profileError } = await supabase.rpc("update_organisation_profile", {
      p_organisation_id: organisationId,
      p_name: profileName,
      p_country: profileCountry,
    });

    if (profileError) {
      setError(profileError.message || "Unable to update the organisation profile.");
      return;
    }

    setNotice("The organisation profile was updated.");
    await loadData(true);
  }

  async function changeMemberRole(memberId: string, nextRole: Role) {
    setError("");
    setNotice("");

    const { error: roleError } = await supabase.rpc(
      "change_organisation_member_role",
      {
        p_member_id: memberId,
        p_role: nextRole,
      },
    );

    if (roleError) {
      setError(roleError.message || "Unable to change this staff role.");
      return;
    }

    setNotice("The staff role was updated.");
    await loadData(true);
  }

  async function reviewRequest(
    requestId: string,
    decision: "APPROVED" | "REJECTED",
  ) {
    setBusyRequestId(requestId);
    setError("");
    setNotice("");

    try {
      const selectedRole = approvalRoles[requestId] ?? "CREDIT_OFFICER";

      const { error: reviewError } = await supabase.rpc(
        "review_organisation_join_request",
        {
          p_request_id: requestId,
          p_decision: decision,
          p_role: selectedRole,
        },
      );

      if (reviewError) {
        throw reviewError;
      }

      setNotice(
        decision === "APPROVED"
          ? "The applicant has been approved and added to your organisation."
          : "The join request has been rejected.",
      );

      await loadData(true);
    } catch (err) {
      console.error("Join request review failed:", err);
      setError(
        "Unable to process this join request. Please verify the request and try again."
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  const filteredMembers = members.filter((member) => {
    const query = search.toLowerCase();

    return (
      (member.full_name ?? "").toLowerCase().includes(query) ||
      (member.email ?? "").toLowerCase().includes(query) ||
      member.user_id.toLowerCase().includes(query) ||
      roleLabels[member.role].toLowerCase().includes(query) ||
      statusLabels[member.status].toLowerCase().includes(query)
    );
  });

  const activeCount = members.filter(
    (member) => member.status === "ACTIVE",
  ).length;

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#718078]">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Loading organisation information...
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-[#718078]">
            <Building2 className="h-4 w-4" />
            Organisation settings
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#172B25]">
            {organisationName}
          </h1>

          <p className="mt-1 text-sm text-[#718078]">
            Manage organisation membership and access requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData(true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-sm font-semibold text-[#29463A] transition hover:bg-[#F6F8F7] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <section className="rounded-2xl border border-[#E3EAE5] bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-[#172B25]">Organisation profile</h2>
        <p className="mt-1 text-sm text-[#718078]">
          The organisation slug stays unchanged. Only an administrator can update the name and country.
        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[#718078]">Name</dt>
            <dd className="font-semibold text-[#172B25]">{profileName || organisationName}</dd>
          </div>
          <div>
            <dt className="text-[#718078]">Slug</dt>
            <dd className="font-semibold text-[#172B25]">{profileSlug || "—"}</dd>
          </div>
          <div>
            <dt className="text-[#718078]">Country</dt>
            <dd className="font-semibold text-[#172B25]">{profileCountry || "—"}</dd>
          </div>
        </dl>
        {isAdmin ? (
          <form className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => void saveProfile(event)}>
            <input
              value={profileName}
              onChange={(event) => setProfileName(event.target.value)}
              required
              minLength={2}
              maxLength={120}
              aria-label="Organisation name"
              className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm"
            />
            <input
              value={profileCountry}
              onChange={(event) => setProfileCountry(event.target.value)}
              required
              minLength={2}
              maxLength={80}
              aria-label="Country"
              className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm"
            />
            <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
              Save profile
            </button>
          </form>
        ) : null}
      </section>

      {isAdmin ? (
        <section className="rounded-2xl border border-[#E3EAE5] bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-[#172B25]">Invite organisation staff</h2>
          <p className="mt-1 text-sm text-[#718078]">
            The invited person must sign in with this email and accept the invitation. A farmer account cannot join as staff.
          </p>
          <form
            className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              void (async () => {
                if (!organisationId) return;
                setError("");
                setNotice("");
                const { data, error: inviteError } = await supabase.rpc(
                  "create_organisation_staff_invitation",
                  {
                    p_organisation_id: organisationId,
                    p_invited_email: inviteEmail,
                    p_role: inviteRole,
                    p_expires_in_hours: 72,
                  },
                );
                if (inviteError) {
                  setError(inviteError.message || "Unable to create a staff invitation.");
                  return;
                }
                const token = Array.isArray(data) ? data[0]?.invitation_token : null;
                setInviteEmail("");
                setNotice(
                  token
                    ? `Invitation created. Ask the invitee to sign in and open Staff invitations. If email delivery is unavailable, share this one-time token through a secure channel: ${token}`
                    : "Invitation created. The invitee must sign in and accept it.",
                );
                await loadData(true);
              })();
            }}
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="staff@organisation.example"
              className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm"
            />
            <select
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
              className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm"
            >
              <option value="CREDIT_OFFICER">Credit Officer</option>
              <option value="LOAN_MANAGER">Loan Manager</option>
              <option value="FIELD_OFFICER">Field Officer</option>
              <option value="AUDITOR">Auditor</option>
              <option value="ORG_ADMIN">Organisation Admin</option>
            </select>
            <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
              Send invitation
            </button>
          </form>
          <ul className="mt-4 space-y-2 text-sm">
            {invitations.map((invitation) => (
              <li key={invitation.invitation_id}>
                {invitation.invited_email} · {invitation.role} · {invitation.status}
              </li>
            ))}
            {invitations.length === 0 ? <li className="text-[#718078]">No staff invitations yet.</li> : null}
          </ul>
        </section>
      ) : null}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{notice}</p>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E3EAE5] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#718078]">
              Total members
            </span>
            <Users className="h-5 w-5 text-[#557765]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#172B25]">
            {members.length}
          </p>
          <p className="mt-1 text-xs text-[#87938C]">
            Registered organisation memberships
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3EAE5] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#718078]">
              Active members
            </span>
            <ShieldCheck className="h-5 w-5 text-[#557765]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#172B25]">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-[#87938C]">
            Members with active access
          </p>
        </div>

        <div className="rounded-2xl border border-[#E3EAE5] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#718078]">
              Pending requests
            </span>
            <Clock3 className="h-5 w-5 text-[#B17A35]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#172B25]">
            {isAdmin ? requests.length : "—"}
          </p>
          <p className="mt-1 text-xs text-[#87938C]">
            {isAdmin
              ? "Awaiting your review"
              : "Visible to organisation admins"}
          </p>
        </div>
      </section>

      {isAdmin && (
        <section className="overflow-hidden rounded-2xl border border-[#E3EAE5] bg-white shadow-sm">
          <div className="border-b border-[#E9EEEA] px-5 py-5 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F2]">
                <Clock3 className="h-5 w-5 text-[#557765]" />
              </div>
              <div>
                <h2 className="font-semibold text-[#172B25]">
                  Join requests
                </h2>
                <p className="mt-0.5 text-sm text-[#718078]">
                  Review people requesting access to this organisation.
                </p>
              </div>
            </div>
          </div>

          {requests.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#8A9B90]" />
              <p className="mt-3 font-medium text-[#29463A]">
                No pending requests
              </p>
              <p className="mt-1 text-sm text-[#87938C]">
                New requests will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E9EEEA]">
              {requests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col gap-4 px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172B25]">
                      {request.full_name || "Name not provided"}
                    </p>
                    <p className="mt-1 break-all text-sm text-[#52645A]">
                      {request.email || "Email unavailable"}
                    </p>
                    <p className="mt-1 text-xs text-[#87938C]">
                      Requested {formatDate(request.requested_at)}
                    </p>
                    <p className="mt-1 break-all text-xs text-[#A0AAA4]">
                      User ID: {shortUserId(request.user_id)}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select
                      aria-label="Role to assign on approval"
                      value={
                        approvalRoles[request.id] ?? "CREDIT_OFFICER"
                      }
                      onChange={(event) =>
                        setApprovalRoles((previous) => ({
                          ...previous,
                          [request.id]: event.target.value as Exclude<
                            Role,
                            "ORG_ADMIN"
                          >,
                        }))
                      }
                      disabled={busyRequestId === request.id}
                      className="rounded-lg border border-[#DCE5DF] bg-white px-3 py-2.5 text-sm text-[#29463A] outline-none focus:border-[#557765]"
                    >
                      <option value="CREDIT_OFFICER">Credit Officer</option>
                      <option value="LOAN_MANAGER">Loan Manager</option>
                      <option value="FIELD_OFFICER">Field Officer</option>
                      <option value="AUDITOR">Auditor</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        void reviewRequest(request.id, "APPROVED")
                      }
                      disabled={busyRequestId === request.id}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#172B25] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#29463A] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {busyRequestId === request.id
                        ? "Processing..."
                        : "Approve"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void reviewRequest(request.id, "REJECTED")
                      }
                      disabled={busyRequestId === request.id}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#E3EAE5] bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[#E9EEEA] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="font-semibold text-[#172B25]">
              Organisation members
            </h2>
            <p className="mt-1 text-sm text-[#718078]">
              Membership records and assigned access levels.
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#87938C]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search members..."
              className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2.5 pl-9 pr-3 text-sm text-[#29463A] outline-none placeholder:text-[#A0AAA4] focus:border-[#557765]"
            />
          </div>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#87938C]">
            {members.length === 0
              ? "No membership records were found."
              : "No members match your search."}
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] gap-4 bg-[#F8FAF8] px-6 py-3 text-xs font-semibold uppercase tracking-wide text-[#87938C] md:grid">
              <span>Member</span>
              <span>Role</span>
              <span>Status</span>
              <span>Joined</span>
            </div>

            <div className="divide-y divide-[#E9EEEA]">
              {filteredMembers.map((member) => (
                <div
                  key={member.id}
                  className="grid gap-3 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] md:items-center md:gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#29463A]">
                      {member.full_name || "Name not provided"}
                    </p>
                    <p className="mt-1 break-all text-sm text-[#52645A]">
                      {member.email || "Email unavailable"}
                    </p>
                    <p className="mt-1 break-all text-xs text-[#A0AAA4]">
                      User ID: {shortUserId(member.user_id)}
                    </p>
                  </div>

                  <div>
                    <span className="text-xs text-[#87938C] md:hidden">
                      Role:{" "}
                    </span>
                    {isAdmin && member.status === "ACTIVE" ? (
                      <select
                        aria-label={`Role for ${member.full_name || member.email || "member"}`}
                        value={member.role}
                        onChange={(event) =>
                          void changeMemberRole(member.id, event.target.value as Role)
                        }
                        className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-sm"
                      >
                        <option value="ORG_ADMIN">Organisation Admin</option>
                        <option value="CREDIT_OFFICER">Credit Officer</option>
                        <option value="LOAN_MANAGER">Loan Manager</option>
                        <option value="FIELD_OFFICER">Field Officer</option>
                        <option value="AUDITOR">Auditor</option>
                      </select>
                    ) : (
                      <span className="text-sm text-[#52645A]">
                        {roleLabels[member.role]}
                      </span>
                    )}
                  </div>

                  <div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                        member.status === "ACTIVE"
                          ? "bg-green-50 text-green-700"
                          : member.status === "SUSPENDED"
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {statusLabels[member.status]}
                    </span>
                  </div>

                  <div className="text-sm text-[#718078]">
                    {formatDate(member.created_at)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <p className="text-xs leading-5 text-[#87938C]">
        Member profile details are retrieved from the secured organisation
        directory. Profile visibility is enforced by Supabase row-level
        security and the organisation membership policies.
      </p>
    </main>
  );
}
