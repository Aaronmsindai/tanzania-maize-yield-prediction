import AccountShell from "@/components/auth/account-shell";
import {
  markFarmerNotificationRead,
  saveFarmerNotificationPreferences,
} from "@/lib/notifications/actions";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

export default async function FarmerNotificationsPage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data } = await supabase
    .from("farmer_notifications")
    .select("id, title, body, read_at, created_at")
    .order("created_at", { ascending: false });
  const { data: preferenceRows } = await supabase.rpc("get_own_farmer_notification_preferences");
  const preferences = Array.isArray(preferenceRows) ? preferenceRows[0] : null;

  return (
    <AccountShell title={copy.notifications} links={[{ href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" }]}>
      <form action={saveFarmerNotificationPreferences} className="mb-6 space-y-2 rounded-2xl bg-[#F6F8F7] p-4 text-sm">
        <p className="font-semibold">{copy.notificationPreferences}</p>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="applicationUpdates" defaultChecked={preferences?.application_updates !== false} />
          {copy.applicationNotices}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="repaymentReminders" defaultChecked={preferences?.repayment_reminders !== false} />
          {copy.repaymentNotices}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="invitationUpdates" defaultChecked={preferences?.invitation_updates !== false} />
          {copy.invitationNotices}
        </label>
        <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
          {copy.savePreferences}
        </button>
      </form>
      <ul className="space-y-2 text-sm">
        {(data ?? []).map((item) => (
          <li key={item.id} className="rounded-xl bg-[#F6F8F7] p-3">
            <p className="font-semibold">{item.title}</p>
            <p className="mt-1 text-[#52645A]">{item.body}</p>
            <p className="mt-1 text-xs text-[#718078]">
              {item.read_at ? copy.notificationRead : copy.notificationUnread}
            </p>
            {!item.read_at ? (
              <form action={markFarmerNotificationRead} className="mt-2">
                <input type="hidden" name="notificationId" value={item.id} />
                <button className="text-sm font-semibold">{copy.markRead}</button>
              </form>
            ) : null}
          </li>
        ))}
        {(data ?? []).length === 0 && <li className="text-[#718078]">{copy.noNotifications}</li>}
      </ul>
    </AccountShell>
  );
}
