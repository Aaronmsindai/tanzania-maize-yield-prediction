import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerNotificationsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("farmer_notifications")
    .select("id, title, body, created_at")
    .order("created_at", { ascending: false });

  return (
    <AccountShell title="Notifications" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <ul className="space-y-2 text-sm">
        {(data ?? []).map((item) => (
          <li key={item.id} className="rounded-xl bg-[#F6F8F7] p-3">
            <p className="font-semibold">{item.title}</p>
            <p className="mt-1 text-[#52645A]">{item.body}</p>
          </li>
        ))}
        {(data ?? []).length === 0 && <li className="text-[#718078]">No notifications yet.</li>}
      </ul>
    </AccountShell>
  );
}
