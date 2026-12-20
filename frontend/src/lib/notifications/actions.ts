"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { verifySession } from "@/lib/auth/dal";

export async function markFarmerNotificationRead(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_farmer_notification_read", {
    p_notification_id: String(formData.get("notificationId") ?? ""),
  });

  if (error) {
    throw new Error("Unable to mark this notification as read.");
  }

  revalidatePath("/farmer/notifications");
}

export async function saveFarmerNotificationPreferences(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_own_farmer_notification_preferences", {
    p_application_updates: formData.get("applicationUpdates") === "on",
    p_repayment_reminders: formData.get("repaymentReminders") === "on",
    p_invitation_updates: formData.get("invitationUpdates") === "on",
  });

  if (error) {
    throw new Error("Unable to save notification preferences.");
  }

  revalidatePath("/farmer/notifications");
}

export async function markOrganisationNotificationRead(formData: FormData) {
  await verifySession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_organisation_notification_read", {
    p_notification_id: String(formData.get("notificationId") ?? ""),
  });

  if (error) {
    throw new Error("Unable to mark this notification as read.");
  }

  revalidatePath("/notifications");
}

export async function saveOrganisationNotificationPreferences(formData: FormData) {
  await verifySession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_own_organisation_notification_preferences", {
    p_application_updates: formData.get("applicationUpdates") === "on",
    p_repayment_reminders: formData.get("repaymentReminders") === "on",
    p_subscription_notices: formData.get("subscriptionNotices") === "on",
  });

  if (error) {
    throw new Error("Unable to save notification preferences.");
  }

  revalidatePath("/notifications");
}
