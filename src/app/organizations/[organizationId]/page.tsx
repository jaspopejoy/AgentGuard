import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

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

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name, slug")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError || !organization) {
    notFound();
  }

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
      </div>
    </main>
  );
}
