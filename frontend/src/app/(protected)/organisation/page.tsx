"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Building2,
  Users,
  ShieldCheck,
  UserPlus,
  Search,
  MoreHorizontal,
  Mail,
  MapPin,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  Settings,
  Trash2,
} from "lucide-react";

type Role =
  | "Organisation Admin"
  | "Credit Officer"
  | "Loan Manager"
  | "Auditor";

type Member = {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: "Active" | "Pending" | "Suspended";
  initials: string;
};

const initialMembers: Member[] = [
  {
    id: 1,
    name: "System Administrator",
    email: "admin@demo-agricredit.co.tz",
    role: "Organisation Admin",
    status: "Active",
    initials: "SA",
  },
  {
    id: 2,
    name: "Grace Mwakalinga",
    email: "grace@demo-agricredit.co.tz",
    role: "Credit Officer",
    status: "Active",
    initials: "GM",
  },
  {
    id: 3,
    name: "David Joseph",
    email: "david@demo-agricredit.co.tz",
    role: "Loan Manager",
    status: "Active",
    initials: "DJ",
  },
  {
    id: 4,
    name: "Neema Peter",
    email: "neema@demo-agricredit.co.tz",
    role: "Auditor",
    status: "Pending",
    initials: "NP",
  },
];

const roles: Role[] = [
  "Organisation Admin",
  "Credit Officer",
  "Loan Manager",
  "Auditor",
];

export default function OrganisationPage() {
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [search, setSearch] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Credit Officer");
  const [notice, setNotice] = useState("");

  const filteredMembers = members.filter((member) =>
    `${member.name} ${member.email} ${member.role}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const activeCount = members.filter(
    (member) => member.status === "Active",
  ).length;

  function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail) return;

    if (members.some((member) => member.email.toLowerCase() === cleanEmail)) {
      setNotice("This email address is already in the team list.");
      return;
    }

    const initials = cleanName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");

    setMembers((current) => [
      ...current,
      {
        id: Math.max(0, ...current.map((member) => member.id)) + 1,
        name: cleanName,
        email: cleanEmail,
        role,
        status: "Pending",
        initials,
      },
    ]);

    setName("");
    setEmail("");
    setRole("Credit Officer");
    setShowInvite(false);
    setNotice("Demo team member added. No email invitation was sent.");
  }

  function updateRole(id: number, newRole: Role) {
    setMembers((current) =>
      current.map((member) =>
        member.id === id ? { ...member, role: newRole } : member,
      ),
    );
    setNotice("Demo role updated locally. Backend permissions are not yet connected.");
  }

  function toggleStatus(id: number) {
    setMembers((current) =>
      current.map((member) => {
        if (member.id !== id) return member;

        return {
          ...member,
          status: member.status === "Suspended" ? "Active" : "Suspended",
        };
      }),
    );
    setNotice("Demo member status changed locally.");
  }

  function removeMember(id: number) {
    setMembers((current) => current.filter((member) => member.id !== id));
    setNotice("Demo member removed from this page.");
  }

  return (
    <main className="min-h-screen bg-[#F6F8F7] text-[#17372B]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#E5ECE7] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            aria-label="Back to dashboard"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE8E0] text-[#527565] transition hover:bg-[#F3F8F4]"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="text-sm text-[#8A9C91]">Workspace / Organisation</p>
            <h1 className="text-xl font-bold text-[#17372B]">
              Organisation Management
            </h1>
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <span className="rounded-xl border border-[#DCE8E0] px-4 py-3 text-sm text-[#668071]">
            Demo Lending Institution
          </span>
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E4F0E8] font-bold text-[#16734D]">
            AO
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
        <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[2px] text-[#16865B]">
              <span className="mr-2">●</span> Administration
            </p>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Organisation Management
            </h2>
            <p className="mt-2 text-sm text-[#809489]">
              Manage your institution, team members and access roles.
            </p>
          </div>

          <button
            onClick={() => {
              setShowInvite((current) => !current);
              setNotice("");
            }}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#126B4A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0D593D]"
          >
            <UserPlus size={17} />
            Add team member
          </button>
        </section>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-[#D7E9DD] bg-[#EDF7F0] px-4 py-3 text-sm text-[#326B4D]">
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
            {notice}
          </div>
        )}

        {showInvite && (
          <section className="rounded-2xl border border-[#DCE8E0] bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h3 className="text-lg font-bold">Add a team member</h3>
              <p className="mt-1 text-sm text-[#819388]">
                Add a demonstration team record and choose its role.
              </p>
            </div>

            <form
              onSubmit={inviteMember}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            >
              <label className="text-sm font-medium text-[#52695C]">
                Full name
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter full name"
                  className="mt-2 w-full rounded-xl border border-[#DCE8E0] px-3 py-3 font-normal outline-none focus:border-[#16865B]"
                />
              </label>

              <label className="text-sm font-medium text-[#52695C]">
                Email address
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@institution.co.tz"
                  className="mt-2 w-full rounded-xl border border-[#DCE8E0] px-3 py-3 font-normal outline-none focus:border-[#16865B]"
                />
              </label>

              <label className="text-sm font-medium text-[#52695C]">
                Access role
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as Role)}
                  className="mt-2 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 py-3 outline-none focus:border-[#16865B]"
                >
                  {roles.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#126B4A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D593D]"
                >
                  Add member
                </button>
                <button
                  type="button"
                  onClick={() => setShowInvite(false)}
                  className="rounded-xl border border-[#DCE8E0] px-4 py-3 text-sm text-[#61776A] hover:bg-[#F5F8F6]"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Team members"
            value={String(members.length)}
            note="People listed in this workspace"
            icon={<Users size={20} />}
            color="green"
          />
          <StatCard
            label="Active members"
            value={String(activeCount)}
            note="Currently marked active"
            icon={<CheckCircle2 size={20} />}
            color="blue"
          />
          <StatCard
            label="Pending invitations"
            value={String(
              members.filter((member) => member.status === "Pending").length,
            )}
            note="Awaiting account activation"
            icon={<Clock3 size={20} />}
            color="orange"
          />
          <StatCard
            label="Access roles"
            value="4"
            note="Demonstration role categories"
            icon={<ShieldCheck size={20} />}
            color="purple"
          />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <div className="rounded-2xl border border-[#E0EAE3] bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF4EE] text-[#16865B]">
                <Building2 size={21} />
              </div>
              <div>
                <h3 className="font-bold">Institution profile</h3>
                <p className="text-sm text-[#8A9C91]">
                  Organisation information
                </p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-[#91A096]">
                  ORGANISATION NAME
                </p>
                <p className="mt-1 font-semibold">
                  Demo Lending Institution
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-[#91A096]">
                    ORGANISATION TYPE
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    Agricultural lender
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#91A096]">
                    COUNTRY
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                    <MapPin size={15} className="text-[#16865B]" />
                    Tanzania
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#91A096]">
                    CONTACT EMAIL
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                    <Mail size={15} className="text-[#16865B]" />
                    admin@demo-agricredit.co.tz
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#91A096]">
                    WORKSPACE CREATED
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                    <CalendarDays size={15} className="text-[#16865B]" />
                    Demonstration workspace
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-dashed border-[#D8E6DC] bg-[#F8FBF9] p-4">
              <p className="text-xs leading-relaxed text-[#71877A]">
                Organisation profile editing and verification will be enabled
                when the backend organisation settings API is connected.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E0EAE3] bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#5576D9]">
                <LockKeyhole size={21} />
              </div>
              <div>
                <h3 className="font-bold">Security overview</h3>
                <p className="text-sm text-[#8A9C91]">
                  Workspace readiness
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <SecurityItem
                title="Role categories"
                detail="Demonstration roles configured"
                status="Demo"
              />
              <SecurityItem
                title="User authentication"
                detail="Production authentication not connected"
                status="Pending"
              />
              <SecurityItem
                title="Organisation isolation"
                detail="Server-side tenant protection not connected"
                status="Pending"
              />
              <SecurityItem
                title="Audit logging"
                detail="Backend audit integration required"
                status="Pending"
              />
            </div>

            <div className="mt-5 rounded-xl bg-[#FFF8EB] p-4">
              <p className="text-xs leading-relaxed text-[#946B2D]">
                This is a demonstration interface. Changing a role here does
                not grant or revoke real system permissions.
              </p>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#E0EAE3] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-[#EDF2EE] p-6 md:flex-row md:items-center">
            <div>
              <h3 className="font-bold">Team members and access</h3>
              <p className="mt-1 text-sm text-[#8A9C91]">
                View members and manage their demonstration roles.
              </p>
            </div>

            <div className="relative w-full md:max-w-[290px]">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A49A]"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search team members..."
                className="w-full rounded-xl border border-[#DCE8E0] py-3 pl-10 pr-4 text-sm outline-none focus:border-[#16865B]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="bg-[#F8FAF8] text-[11px] uppercase tracking-wider text-[#91A096]">
                <tr>
                  <th className="px-6 py-4 font-semibold">Team member</th>
                  <th className="px-6 py-4 font-semibold">Access role</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE]">
                {filteredMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-[#FBFCFB]">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF4EE] text-xs font-bold text-[#16734D]">
                          {member.initials}
                        </div>
                        <div>
                          <p className="text-sm font-semibold">
                            {member.name}
                          </p>
                          <p className="mt-1 text-xs text-[#91A096]">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        value={member.role}
                        onChange={(event) =>
                          updateRole(member.id, event.target.value as Role)
                        }
                        className="rounded-lg border border-[#E1EAE3] bg-white px-3 py-2 text-xs text-[#536B5D] outline-none focus:border-[#16865B]"
                      >
                        {roles.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <StatusPill status={member.status} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toggleStatus(member.id)}
                          className="rounded-lg border border-[#E1EAE3] px-3 py-2 text-xs font-medium text-[#61776A] hover:bg-[#F4F8F5]"
                        >
                          {member.status === "Suspended"
                            ? "Activate"
                            : "Suspend"}
                        </button>
                        <button
                          onClick={() => removeMember(member.id)}
                          aria-label={`Remove ${member.name}`}
                          className="rounded-lg p-2 text-[#A17B7B] hover:bg-[#FFF1F1]"
                        >
                          <Trash2 size={16} />
                        </button>
                        <button
                          aria-label={`More options for ${member.name}`}
                          onClick={() =>
                            setNotice(
                              "Additional member options will be available after backend integration.",
                            )
                          }
                          className="rounded-lg p-2 text-[#8A9C91] hover:bg-[#F4F8F5]"
                        >
                          <MoreHorizontal size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {filteredMembers.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-6 py-12 text-center text-sm text-[#91A096]"
                    >
                      No team members match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#EDF2EE] px-6 py-4 text-xs text-[#91A096]">
            Showing {filteredMembers.length} of {members.length} team members
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-[#E0EAE3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0F5F1] text-[#648273]">
              <Settings size={19} />
            </div>
            <div>
              <p className="text-sm font-semibold">More organisation settings</p>
              <p className="text-xs text-[#91A096]">
                Billing, subscription and institution verification.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#9AA89F]">
            COMING IN A FUTURE RELEASE
          </span>
        </section>

        <p className="pb-4 text-center text-xs text-[#9AA89F]">
          AGRICREDIT PRO · DEMONSTRATION WORKSPACE · NOT CONNECTED TO LIVE
          ORGANISATION DATA
        </p>
      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
  note,
  icon,
  color,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  color: "green" | "blue" | "orange" | "purple";
}) {
  const colors = {
    green: "bg-[#EAF4EE] text-[#16865B]",
    blue: "bg-[#EDF2FF] text-[#5576D9]",
    orange: "bg-[#FFF3E6] text-[#D98625]",
    purple: "bg-[#F3ECFF] text-[#9060D5]",
  };

  return (
    <div className="rounded-2xl border border-[#E0EAE3] bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#82968A]">{label}</p>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${colors[color]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-5 text-3xl font-bold tracking-tight">{value}</p>
      <p className="mt-2 text-xs text-[#91A096]">{note}</p>
    </div>
  );
}

function SecurityItem({
  title,
  detail,
  status,
}: {
  title: string;
  detail: string;
  status: "Demo" | "Pending";
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#EDF2EE] pb-4 last:border-0 last:pb-0">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#91A096]">
          {detail}
        </p>
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
          status === "Demo"
            ? "bg-[#EDF5EF] text-[#397451]"
            : "bg-[#FFF4E5] text-[#A56D25]"
        }`}
      >
        {status}
      </span>
    </div>
  );
}

function StatusPill({ status }: { status: Member["status"] }) {
  const styles = {
    Active: "bg-[#EAF5ED] text-[#368052]",
    Pending: "bg-[#FFF5E7] text-[#A8752D]",
    Suspended: "bg-[#FFF0F0] text-[#B45C5C]",
  };

  return (
    <span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}
