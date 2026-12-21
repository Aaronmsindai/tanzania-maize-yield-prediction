import AccountShell from "@/components/auth/account-shell";
import FarmerDocumentsPanel from "@/components/documents/farmer-documents-panel";
import { createClient } from "@/lib/supabase/server";

type UploadableApplication = {
  application_id: number;
  organisation_id: string;
  organisation_name: string;
  workflow_status: string;
};

export default async function FarmerDocumentsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_my_uploadable_applications");
  const applications = (Array.isArray(data) ? data : []) as UploadableApplication[];

  return (
    <AccountShell
      title="Application documents"
      links={[
        { href: "/farmer", label: "Dashboard" },
        { href: "/farmer/apply", label: "Apply" },
      ]}
    >
      <p className="mb-4 text-sm leading-6 text-[#52645a]">
        You can attach supporting documents to an application that belongs to
        your approved lender link. Lenders cannot use this page to open another
        farmer&apos;s files. Yield-class results stay in the lender workspace.
      </p>
      <FarmerDocumentsPanel applications={applications} />
    </AccountShell>
  );
}
