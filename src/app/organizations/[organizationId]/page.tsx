import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

type OrganizationPageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

export default async function OrganizationPage({
  params,
}: OrganizationPageProps) {
  const { organizationId } = await params;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("id, organization_id, status")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership) {
    notFound();
  }

  // Verify the user has permission to view this organization.
  const canViewOrganization = await hasOrganizationPermission(
    organizationId,
    "organization.view",
  );

  if (!canViewOrganization) {
    notFound();
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name, slug")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError || !organization) {
    notFound();
  }

  const { data: roleAssignments, error: roleError } = await supabase
    .from("membership_roles")
    .select(
      `
      organization_role_id,
      organization_roles (
        id,
        name,
        description,
        is_system_role,
        role_permissions (
          permissions (
            permission_key,
            description
          )
        )
      )
    `,
    )
    .eq("organization_id", organizationId)
    .eq("membership_id", membership.id);

  if (roleError) {
    console.error("Error loading organization roles:", roleError);
  }

  type RoleAssignment = {
    organization_roles: {
      id: string;
      name: string;
      description: string | null;
      is_system_role: boolean;
      role_permissions: {
        permissions: {
          permission_key: string;
          description: string | null;
        } | null;
      }[];
    } | null;
  };

  const assignments = (roleAssignments ?? []) as unknown as RoleAssignment[];

  return (
    <main className="min-h-screen bg-[#0E0D0C] px-6 py-10 text-[#E8E4DF]">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-medium text-[#FF6B1A]">
          AGENTGUARD WORKSPACE
        </p>

        <h1 className="mt-3 text-3xl font-bold">{organization.name}</h1>

        <p className="mt-2 text-sm text-[#A8A29E]">Organization workspace</p>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-6">
          <h2 className="text-lg font-semibold">Organization Overview</h2>

          <div className="mt-5 space-y-3 text-sm">
            <p>
              <span className="text-[#A8A29E]">Organization ID:</span>{" "}
              {organization.id}
            </p>

            <p>
              <span className="text-[#A8A29E]">Slug:</span> {organization.slug}
            </p>

            <p>
              <span className="text-[#A8A29E]">Your membership:</span>{" "}
              <span className="text-green-400">Active</span>
            </p>

            <p>
              <span className="text-[#A8A29E]">Membership ID:</span>{" "}
              {membership.id}
            </p>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-6">
          <h2 className="text-lg font-semibold">Your Roles & Permissions</h2>

          {!roleAssignments || roleAssignments.length === 0 ? (
            <p className="mt-4 text-sm text-[#A8A29E]">
              No roles are currently assigned to your membership.
            </p>
          ) : (
            <div className="mt-5 space-y-6">
              {assignments.map((assignment) => {
                const role = assignment.organization_roles;
                if (!role) {
                  return null;
                }

                return (
                  <div
                    key={role.id}
                    className="rounded-lg border border-[#39332D] p-5"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-lg font-semibold">{role.name}</h3>

                      {role.is_system_role && (
                        <span className="rounded-full bg-[#FF6B1A]/10 px-3 py-1 text-xs font-medium text-[#FF6B1A]">
                          System Role
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-[#A8A29E]">
                      {role.description || "No description available."}
                    </p>
                    <h4 className="mt-5 text-sm font-semibold">
                      Assigned Permissions
                    </h4>
                    <ul className="mt-3 space-y-2">
                      {role.role_permissions?.map((item) => (
                        <li
                          key={`${role.id}-${item.permissions?.permission_key}`}
                          className="text-sm text-[#E8E4DF]"
                        >
                          {item.permissions?.permission_key}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
