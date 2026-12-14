"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Search,
  Plus,
  Users,
  MapPin,
  Sprout,
  MoreHorizontal,
  X,
  Filter,
  Download,
  ChevronDown,
  Eye,
  Phone,
  Mail,
  CalendarDays,
  Wheat,
  CheckCircle2,
  Clock3,
  AlertCircle,
} from "lucide-react";

type Farmer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  region: string;
  district: string;
  village: string;
  farmSize: number;
  crop: string;
  registrationDate: string;
  status: "Active" | "Pending" | "Inactive";
};

const initialFarmers: Farmer[] = [
  {
    id: "FMR-0001",
    name: "John Michael",
    phone: "+255 754 123 456",
    email: "john@example.com",
    region: "Mbeya",
    district: "Mbarali",
    village: "Rujewa",
    farmSize: 4.5,
    crop: "Maize",
    registrationDate: "12 Dec 2026",
    status: "Active",
  },
  {
    id: "FMR-0002",
    name: "Grace Joseph",
    phone: "+255 713 456 789",
    email: "grace@example.com",
    region: "Arusha",
    district: "Arusha",
    village: "Moshono",
    farmSize: 2.8,
    crop: "Beans",
    registrationDate: "10 Dec 2026",
    status: "Active",
  },
  {
    id: "FMR-0003",
    name: "Peter Emmanuel",
    phone: "+255 765 987 123",
    email: "peter@example.com",
    region: "Geita",
    district: "Chato",
    village: "Buseresere",
    farmSize: 6.2,
    crop: "Maize",
    registrationDate: "08 Dec 2026",
    status: "Pending",
  },
  {
    id: "FMR-0004",
    name: "Mary Andrew",
    phone: "+255 687 234 567",
    email: "mary@example.com",
    region: "Mbeya",
    district: "Rungwe",
    village: "Tukuyu",
    farmSize: 1.9,
    crop: "Coffee",
    registrationDate: "05 Dec 2026",
    status: "Active",
  },
  {
    id: "FMR-0005",
    name: "David Charles",
    phone: "+255 754 678 901",
    email: "david@example.com",
    region: "Mwanza",
    district: "Magu",
    village: "Kisesa",
    farmSize: 3.6,
    crop: "Rice",
    registrationDate: "02 Dec 2026",
    status: "Inactive",
  },
  {
    id: "FMR-0006",
    name: "Sarah Daniel",
    phone: "+255 712 345 678",
    email: "sarah@example.com",
    region: "Geita",
    district: "Geita",
    village: "Nyankumbu",
    farmSize: 5.1,
    crop: "Maize",
    registrationDate: "28 Nov 2026",
    status: "Active",
  },
];

const regions = [
  "All regions",
  "Mbeya",
  "Geita",
  "Arusha",
  "Mwanza",
  "Dar es Salaam",
];

const emptyForm = {
  name: "",
  phone: "",
  email: "",
  region: "Mbeya",
  district: "",
  village: "",
  farmSize: "",
  crop: "Maize",
};

export default function FarmersPage() {
  const [farmers, setFarmers] = useState(initialFarmers);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("All regions");
  const [status, setStatus] = useState("All statuses");
  const [showForm, setShowForm] = useState(false);
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const filteredFarmers = useMemo(() => {
    return farmers.filter((farmer) => {
      const term = search.toLowerCase();

      const matchesSearch =
        farmer.name.toLowerCase().includes(term) ||
        farmer.id.toLowerCase().includes(term) ||
        farmer.phone.toLowerCase().includes(term) ||
        farmer.district.toLowerCase().includes(term);

      const matchesRegion =
        region === "All regions" || farmer.region === region;

      const matchesStatus =
        status === "All statuses" || farmer.status === status;

      return matchesSearch && matchesRegion && matchesStatus;
    });
  }, [farmers, search, region, status]);

  const activeCount = farmers.filter((f) => f.status === "Active").length;
  const pendingCount = farmers.filter((f) => f.status === "Pending").length;
  const totalHectares = farmers.reduce((sum, f) => sum + f.farmSize, 0);

  function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (
      !form.name.trim() ||
      !form.phone.trim() ||
      !form.region ||
      !form.district.trim() ||
      !form.village.trim() ||
      !form.farmSize
    ) {
      setError("Please complete all required fields.");
      return;
    }

    const size = Number(form.farmSize);

    if (!Number.isFinite(size) || size <= 0) {
      setError("Farm size must be greater than zero.");
      return;
    }

    const newFarmer: Farmer = {
      id: `FMR-${String(Date.now()).slice(-6)}`,
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      region: form.region,
      district: form.district.trim(),
      village: form.village.trim(),
      farmSize: size,
      crop: form.crop,
      registrationDate: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      status: "Pending",
    };

    setFarmers((current) => [newFarmer, ...current]);
    setForm(emptyForm);
    setShowForm(false);
    setSearch("");
    setRegion("All regions");
    setStatus("All statuses");
  }

  function statusStyle(value: Farmer["status"]) {
    if (value === "Active") {
      return "bg-emerald-50 text-emerald-700";
    }
    if (value === "Pending") {
      return "bg-amber-50 text-amber-700";
    }
    return "bg-slate-100 text-slate-600";
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-[#193b2e]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#e5ece8] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e6ece8] text-[#61756a] transition hover:bg-[#f1f7f3]"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={19} />
          </Link>
          <div>
            <p className="text-xs text-[#94a49b]">Workspace / Farmers</p>
            <h1 className="mt-1 text-lg font-semibold">Farmer management</h1>
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <div className="rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379]">
            Demo Lending Institution
            <ChevronDown className="ml-2 inline" size={15} />
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e2eee7] text-sm font-semibold text-[#176b4a]">
            AO
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.17em] text-[#84998d]">
              <span className="h-2 w-2 rounded-full bg-[#16845b]" />
              Farmer network
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Farmers
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Manage farmer profiles, agricultural activities and farm records.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#106c4b] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b593d]"
            >
              <Plus size={18} />
              Register farmer
            </button>
          </div>
        </div>

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total registered farmers"
            value={farmers.length.toLocaleString()}
            detail="Farmer records in this workspace"
            icon={<Users size={20} />}
            tint="green"
          />
          <Metric
            label="Active farmers"
            value={activeCount.toLocaleString()}
            detail="Currently active profiles"
            icon={<CheckCircle2 size={20} />}
            tint="blue"
          />
          <Metric
            label="Pending verification"
            value={pendingCount.toLocaleString()}
            detail="Awaiting officer review"
            icon={<Clock3 size={20} />}
            tint="orange"
          />
          <Metric
            label="Registered farm area"
            value={`${totalHectares.toFixed(1)} ha`}
            detail="Combined recorded farm size"
            icon={<Sprout size={20} />}
            tint="purple"
          />
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white shadow-[0_2px_8px_rgba(20,55,40,0.025)]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Farmer directory</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Browse and manage registered farmers.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 sm:w-[270px]">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a69e]"
                  size={17}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, ID, phone..."
                  className="h-11 w-full rounded-xl border border-[#e5ece8] bg-[#fbfcfb] pl-10 pr-3 text-sm outline-none transition focus:border-[#21815d]"
                />
              </div>

              <div className="relative">
                <Filter
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#91a198]"
                  size={16}
                />
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="h-11 w-full appearance-none rounded-xl border border-[#e5ece8] bg-white pl-9 pr-8 text-sm text-[#63766b] outline-none focus:border-[#21815d] sm:w-[160px]"
                >
                  {regions.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-11 rounded-xl border border-[#e5ece8] bg-white px-3 text-sm text-[#63766b] outline-none focus:border-[#21815d]"
              >
                <option>All statuses</option>
                <option>Active</option>
                <option>Pending</option>
                <option>Inactive</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="bg-[#fafcfb]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                  <th className="px-6 py-4">Farmer</th>
                  <th className="px-5 py-4">Location</th>
                  <th className="px-5 py-4">Farm size</th>
                  <th className="px-5 py-4">Main crop</th>
                  <th className="px-5 py-4">Registered</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ee]">
                {filteredFarmers.map((farmer) => (
                  <tr
                    key={farmer.id}
                    className="transition hover:bg-[#fbfdfb]"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e9f3ed] text-sm font-semibold text-[#16734f]">
                          {farmer.name
                            .split(" ")
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#274438]">
                            {farmer.name}
                          </p>
                          <p className="mt-1 text-xs text-[#98a69e]">
                            {farmer.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm text-[#4e6459]">
                        {farmer.district}
                      </p>
                      <p className="mt-1 text-xs text-[#9aa79f]">
                        {farmer.region}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-[#3e594b]">
                      {farmer.farmSize.toFixed(1)} ha
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-2 text-sm text-[#63766b]">
                        <Wheat size={15} className="text-[#9aab68]" />
                        {farmer.crop}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm text-[#75877c]">
                      {farmer.registrationDate}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyle(
                          farmer.status
                        )}`}
                      >
                        {farmer.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelectedFarmer(farmer)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] transition hover:bg-[#edf6f0]"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredFarmers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <Users
                        className="mx-auto mb-3 text-[#a5b2aa]"
                        size={28}
                      />
                      <p className="text-sm font-medium text-[#52695d]">
                        No farmers found
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        Try changing your search or filters.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>
              Showing {filteredFarmers.length} of {farmers.length} farmers
            </span>
            <span>Demonstration records · Not connected to the database</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertCircle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            Farmer records created here are temporary demonstration data held
            in the browser session. We will connect registration and profile
            management to the AgriCredit Pro backend in a later integration
            stage.
          </p>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10291f]/40 p-4 backdrop-blur-[2px]">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-[#edf1ee] bg-white px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold">Register a farmer</h3>
                <p className="mt-1 text-xs text-[#91a097]">
                  Enter the farmer&apos;s personal and farm information.
                </p>
              </div>
              <button
                onClick={() => {
                  setShowForm(false);
                  setError("");
                }}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close registration form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleRegister} className="space-y-6 p-6">
              <div>
                <h4 className="mb-4 text-sm font-semibold text-[#315141]">
                  Personal information
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Full name *">
                    <input
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      placeholder="Enter full name"
                      className="field-input"
                    />
                  </Field>
                  <Field label="Phone number *">
                    <input
                      value={form.phone}
                      onChange={(e) =>
                        setForm({ ...form, phone: e.target.value })
                      }
                      placeholder="+255..."
                      className="field-input"
                    />
                  </Field>
                  <Field label="Email address">
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="farmer@example.com"
                      className="field-input"
                    />
                  </Field>
                </div>
              </div>

              <div className="border-t border-[#edf1ee] pt-5">
                <h4 className="mb-4 text-sm font-semibold text-[#315141]">
                  Farm location
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Region *">
                    <select
                      value={form.region}
                      onChange={(e) =>
                        setForm({ ...form, region: e.target.value })
                      }
                      className="field-input"
                    >
                      {regions.slice(1).map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="District *">
                    <input
                      value={form.district}
                      onChange={(e) =>
                        setForm({ ...form, district: e.target.value })
                      }
                      placeholder="Enter district"
                      className="field-input"
                    />
                  </Field>
                  <Field label="Village / Ward *">
                    <input
                      value={form.village}
                      onChange={(e) =>
                        setForm({ ...form, village: e.target.value })
                      }
                      placeholder="Enter village or ward"
                      className="field-input"
                    />
                  </Field>
                </div>
              </div>

              <div className="border-t border-[#edf1ee] pt-5">
                <h4 className="mb-4 text-sm font-semibold text-[#315141]">
                  Agricultural information
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Farm size (hectares) *">
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={form.farmSize}
                      onChange={(e) =>
                        setForm({ ...form, farmSize: e.target.value })
                      }
                      placeholder="e.g. 2.5"
                      className="field-input"
                    />
                  </Field>
                  <Field label="Primary crop">
                    <select
                      value={form.crop}
                      onChange={(e) =>
                        setForm({ ...form, crop: e.target.value })
                      }
                      className="field-input"
                    >
                      <option>Maize</option>
                      <option>Rice</option>
                      <option>Beans</option>
                      <option>Coffee</option>
                      <option>Sunflower</option>
                      <option>Wheat</option>
                      <option>Cashew</option>
                      <option>Cotton</option>
                      <option>Other</option>
                    </select>
                  </Field>
                </div>
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#edf1ee] pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-[#e2eae5] px-5 py-3 text-sm font-medium text-[#65796d] hover:bg-[#f8faf8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#106c4b] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0b593d]"
                >
                  Register farmer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedFarmer && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/35 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Farmer profile</p>
                <h3 className="mt-1 font-semibold">Farmer details</h3>
              </div>
              <button
                onClick={() => setSelectedFarmer(null)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close farmer details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e9f3ed] text-xl font-bold text-[#16734f]">
                  {selectedFarmer.name
                    .split(" ")
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
                <div>
                  <h4 className="text-lg font-semibold">
                    {selectedFarmer.name}
                  </h4>
                  <p className="mt-1 text-xs text-[#91a097]">
                    {selectedFarmer.id}
                  </p>
                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium ${statusStyle(
                      selectedFarmer.status
                    )}`}
                  >
                    {selectedFarmer.status}
                  </span>
                </div>
              </div>

              <div className="mt-8 space-y-5">
                <Detail
                  icon={<Phone size={17} />}
                  label="Phone number"
                  value={selectedFarmer.phone}
                />
                <Detail
                  icon={<Mail size={17} />}
                  label="Email address"
                  value={selectedFarmer.email || "Not provided"}
                />
                <Detail
                  icon={<MapPin size={17} />}
                  label="Farm location"
                  value={`${selectedFarmer.village}, ${selectedFarmer.district}, ${selectedFarmer.region}`}
                />
                <Detail
                  icon={<Sprout size={17} />}
                  label="Farm size"
                  value={`${selectedFarmer.farmSize.toFixed(1)} hectares`}
                />
                <Detail
                  icon={<Wheat size={17} />}
                  label="Primary crop"
                  value={selectedFarmer.crop}
                />
                <Detail
                  icon={<CalendarDays size={17} />}
                  label="Registration date"
                  value={selectedFarmer.registrationDate}
                />
              </div>

              <div className="mt-8 rounded-xl bg-[#f0f6f2] p-4">
                <p className="text-xs font-semibold text-[#426653]">
                  Profile information
                </p>
                <p className="mt-2 text-xs leading-5 text-[#7d9184]">
                  Loan history, farm verification, seasonal production and
                  credit assessment details will be added as the farmer
                  management module is connected to the backend.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        .field-input {
          width: 100%;
          height: 44px;
          border: 1px solid #e3ebe6;
          border-radius: 10px;
          background: #fbfcfb;
          padding: 0 12px;
          color: #29483a;
          font-size: 13px;
          outline: none;
        }
        .field-input:focus {
          border-color: #21815d;
          box-shadow: 0 0 0 3px rgba(33, 129, 93, 0.08);
        }
        .field-input::placeholder {
          color: #a2afa7;
        }
      `}</style>
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
  icon,
  tint,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tint: "green" | "blue" | "orange" | "purple";
}) {
  const colors = {
    green: "bg-[#e8f4ed] text-[#17835a]",
    blue: "bg-[#eaf1fa] text-[#5683c1]",
    orange: "bg-[#fbf0e5] text-[#d18a3e]",
    purple: "bg-[#f1ebf8] text-[#9670b7]",
  };

  return (
    <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-[#899b90]">{label}</p>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tint]}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-5 text-3xl font-bold tracking-tight text-[#204333]">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#9aa79f]">{detail}</p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-medium text-[#657a6d]">
        {label}
      </span>
      {children}
    </label>
  );
}

function Detail({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eff6f1] text-[#36805e]">
        {icon}
      </div>
      <div>
        <p className="text-xs text-[#99a69e]">{label}</p>
        <p className="mt-1 text-sm font-medium text-[#405b4c]">{value}</p>
      </div>
    </div>
  );
}
