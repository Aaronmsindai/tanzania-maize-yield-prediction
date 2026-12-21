import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import ModuleShell from "@/components/lender/module-shell";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import {
  markOrganisationNotificationRead,
  saveOrganisationNotificationPreferences,
} from "@/lib/notifications/actions";

export default async function OrganisationNotificationsPage() {
  const session = await verifySession();
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data } = await supabase
    .from("organisation_notifications")
    .select("id, title, body, read_at, created_at")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(50);
  const { data: preferenceRows } = await supabase.rpc("get_own_organisation_notification_preferences");
  const preferences = Array.isArray(preferenceRows) ? preferenceRows[0] : null;

  return (
    <ModuleShell locale={locale} title={copy.notifications}>
      <form action={saveOrganisationNotificationPreferences} className="mb-6 space-y-2 rounded-2xl border bg-white p-4 text-sm">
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
          <input type="checkbox" name="subscriptionNotices" defaultChecked={preferences?.subscription_notices !== false} />
          {copy.subscriptionNotices}
        </label>
        <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
          {copy.savePreferences}
        </button>
      </form>
      <ul className="space-y-2 text-sm">
        {(data ?? []).map((item) => (
          <li key={item.id} className="rounded-xl border bg-white p-4">
            <p className="font-semibold">{item.title}</p>
            <p className="mt-1 text-[#52645a]">{item.body}</p>
            <p className="mt-1 text-xs text-[#718078]">
              {item.read_at ? copy.notificationRead : copy.notificationUnread}
            </p>
            {!item.read_at ? (
              <form action={markOrganisationNotificationRead} className="mt-2">
                <input type="hidden" name="notificationId" value={item.id} />
                <button className="text-sm font-semibold">{copy.markRead}</button>
              </form>
            ) : null}
          </li>
        ))}
        {(data ?? []).length === 0 ? (
          <li className="text-[#718078]">{copy.noNotifications}</li>
        ) : null}
      </ul>
    </ModuleShell>
  );
}
