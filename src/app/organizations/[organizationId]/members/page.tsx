import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import OrganizationInvitationForm from "@/components/organization-invitation-form";
import OrganizationInvitationList from "@/components/organization-invitation-list";

type MembersPageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

type OrganizationMember = {
  id: string;
  user_id: string;
  status: string;
  joined_at: string;
  user_profiles: {
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
  } | null;
  membership_roles: {
    organization_roles: {
      id: string;
      name: string;
    } | null;
  }[];
};

export default async function MembersPage({ params }: MembersPageProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!membership) {
    notFound();
  }

  const canViewMembers = await hasOrganizationPermission(
    organizationId,
    "members.view",
  );

  if (!canViewMembers) {
    notFound();
  }

  const canManageMembers = await hasOrganizationPermission(
    organizationId,
    "members.manage",
  );

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError || !organization) {
    notFound();
  }

  const { data: memberRows, error: membersError } = await supabase
    .from("organization_memberships")
    .select(
      `
      id,
      user_id,
      status,
      joined_at,
      user_profiles (
        first_name,
        last_name,
        display_name
      ),
      membership_roles (
        organization_roles (
          id,
          name
        )
      )
    `,
    )
    .eq("organization_id", organizationId)
    .order("joined_at", { ascending: true });

  if (membersError) {
    console.error("Error loading organization members:", membersError);
  }

  const members = (memberRows ?? []) as unknown as OrganizationMember[];

  const { data: ownerTemplate } = await supabase
    .from("role_templates")
    .select("id")
    .eq("name", "Owner")
    .maybeSingle();

  const { data: availableRoles, error: rolesError } = await supabase
    .from("organization_roles")
    .select(
      "id, name, description, based_on_template_id, role_permissions(permissions(permission_key))",
    )
    .eq("organization_id", organizationId)
    .order("name");

  if (rolesError) {
    console.error("Error loading organization roles:", rolesError);
  }

  const invitationRoles = (availableRoles ?? []).filter(
    (role) => role.based_on_template_id !== ownerTemplate?.id,
  );

  return (
    <main className="min-h-screen bg-[#0E0D0C] px-4 py-6 text-[#E8E4DF] sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <header className="flex flex-col gap-5 border-b border-[#39332D] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
              AGENTGUARD WORKSPACE
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Members</h1>
            <p className="mt-2 text-sm text-[#A8A29E]">
              Manage membership and access for {organization.name}.
            </p>
          </div>

          <Link
            href={`/organizations/${organizationId}`}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#39332D] px-4 py-2 text-sm font-medium transition hover:border-[#FF6B1A] hover:text-[#FF6B1A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B1A] sm:w-auto"
          >
            Back to Organization
          </Link>
        </header>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold">Organization Members</h2>
              <p className="mt-1 text-sm text-[#A8A29E]">
                View members, their assigned roles, and membership status.
              </p>
            </div>

            <span className="text-sm text-[#A8A29E]">
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </div>

          {members.length === 0 ? (
            <p className="text-sm text-[#A8A29E]">
              No organization members found.
            </p>
          ) : (
            <div className="space-y-3">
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
                  <article
                    key={member.id}
                    className="rounded-lg border border-[#39332D] bg-[#0E0D0C] p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="font-medium">{memberName}</h3>
                        <p className="mt-1 text-sm capitalize text-[#A8A29E]">
                          {member.status}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {roleNames.length > 0 ? (
                          roleNames.map((roleName) => (
                            <span
                              key={roleName}
                              className="rounded-full border border-[#49423C] px-3 py-1 text-xs text-[#E8E4DF]"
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
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="mt-8 space-y-8">
          <OrganizationInvitationList
            organizationId={organizationId}
            canManageMembers={canManageMembers}
          />

          {canManageMembers && (
            <section className="rounded-xl border border-[#49423C] bg-[#1B1917] p-4 sm:p-6">
              <h2 className="text-xl font-semibold">Member Administration</h2>
              <OrganizationInvitationForm
                organizationId={organizationId}
                roles={invitationRoles}
              />
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
