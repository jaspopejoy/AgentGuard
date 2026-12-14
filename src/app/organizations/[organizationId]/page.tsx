import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import Link from "next/link";

type OrganizationPageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

type OrganizationMember = {
  id: string;
  user_id: string;
  status: string;
  user_profiles: {
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
  } | null;
  membership_roles: {
    organization_roles: {
      id: string;
      name: string;
      is_system_role: boolean;
    } | null;
  }[];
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

  // Check whether the current user can view organization members.
  const canViewMembers = await hasOrganizationPermission(
    organizationId,
    "members.view",
  );

  // Load organization members only when authorized.
  let members: OrganizationMember[] = [];

  if (canViewMembers) {
    const { data: memberRows, error: membersError } = await supabase
      .from("organization_memberships")
      .select(
        `
      id,
      user_id,
      status,
      user_profiles (
        first_name,
        last_name,
        display_name
      ),
      membership_roles (
        organization_roles (
          id,
          name,
          is_system_role
        )
      )
    `,
      )
      .eq("organization_id", organizationId);

    if (membersError) {
      console.error("Error loading organization members:", membersError);
    } else {
      members = (memberRows ?? []) as unknown as OrganizationMember[];
    }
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
    <main className="min-h-screen bg-[#0E0D0C] px-4 py-6 text-[#E8E4DF] sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <header className="flex flex-col gap-5 border-b border-[#39332D] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
              AGENTGUARD WORKSPACE
            </p>
            <h1 className="mt-2 wrap-break-word text-2xl font-bold sm:text-3xl">
              {organization.name}
            </h1>
            <p className="mt-2 text-sm text-[#A8A29E]">
              Organization workspace
            </p>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#39332D] px-4 py-2 text-sm font-medium transition hover:border-[#FF6B1A] hover:text-[#FF6B1A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B1A] sm:w-auto"
          >
            ← Back to Dashboard
          </Link>
        </header>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-4 sm:p-6">
          <h2 className="text-lg font-semibold">Organization Overview</h2>

          <div className="mt-5 space-y-3 break-all text-sm">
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

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-4 sm:p-6">
          <h2 className="text-lg font-semibold">Your Roles & Permissions</h2>

          {!roleAssignments || roleAssignments.length === 0 ? (
            <p className="mt-4 text-sm text-[#A8A29E]">
              No roles are currently assigned to your membership.
            </p>
          ) : (
            <div className="mt-5 space-y-6">
              {assignments.map((assignment) => {
                const role = assignment.organization_roles;
                if (!role) return null;

                return (
                  <div
                    key={role.id}
                    className="rounded-lg border border-[#39332D] p-4 sm:p-5"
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
                          className="wrap-break-word text-sm text-[#E8E4DF]"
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

        {canViewMembers && (
          <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-4 sm:p-6">
            <div className="mb-6">
              <h2 className="text-xl font-semibold">Organization Members</h2>
              <p className="mt-1 text-sm text-[#A8A29E]">
                Members and their assigned organization roles.
              </p>
            </div>

            {members.length === 0 ? (
              <p className="text-sm text-[#A8A29E]">
                No organization members found.
              </p>
            ) : (
              <div className="space-y-4">
                {members.map((member) => {
                  const fullName = [
                    member.user_profiles?.first_name,
                    member.user_profiles?.last_name,
                  ]
                    .filter(Boolean)
                    .join(" ");

                  const memberName =
                    fullName ||
                    member.user_profiles?.display_name ||
                    "Unnamed member";

                  const roleNames = member.membership_roles
                    .map((assignment) => assignment.organization_roles?.name)
                    .filter((name): name is string => Boolean(name));

                  return (
                    <div
                      key={member.id}
                      className="rounded-lg border border-[#39332D] p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <h3 className="wrap-break-word font-medium">
                            {memberName}
                          </h3>
                          <p className="text-sm capitalize text-[#A8A29E]">
                            {member.status}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {roleNames.length > 0 ? (
                            roleNames.map((roleName) => (
                              <span
                                key={roleName}
                                className="rounded-full border border-[#49423C] bg-[#0E0D0C] px-3 py-1 text-xs text-[#E8E4DF]"
                              >
                                {roleName}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[#A8A29E]">
                              No roles assigned
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
