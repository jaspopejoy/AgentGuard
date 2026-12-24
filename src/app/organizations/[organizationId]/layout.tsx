import DashboardNavigation from "@/components/dashboard-navigation";
import { hasOrganizationPermission } from "@/lib/authorization";
import { createClient } from "@/utils/supabase/server";

type OrganizationLayoutProps = {
  children: React.ReactNode;
  params: Promise<{
    organizationId: string;
  }>;
};

export default async function OrganizationLayout({
  children,
  params,
}: OrganizationLayoutProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const { data: organization } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", organizationId)
    .maybeSingle();

  const [canViewAudit, canReviewApprovals, canViewMembers] = await Promise.all([
    hasOrganizationPermission(organizationId, "audit.view"),
    hasOrganizationPermission(organizationId, "approvals.review"),
    hasOrganizationPermission(organizationId, "members.view"),
  ]);

  return (
    <div className="min-h-screen bg-[#0E0D0C] text-[#E8E4DF]">
      <DashboardNavigation
        organizationId={organizationId}
        organizationName={organization?.name}
        canViewAudit={canViewAudit}
        canReviewApprovals={canReviewApprovals}
        canViewMembers={canViewMembers}
      />

      <div className="lg:pl-64">
        <main className="min-h-screen p-6 lg:p-10">{children}</main>
      </div>
    </div>
  );
}
