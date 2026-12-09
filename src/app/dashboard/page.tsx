import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import CreateOrganizationForm from "./createOrganizationForm";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/");
  }

  // Retrieve the user's profile.
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .maybeSingle();

  const firstName =
    profile?.first_name || user.user_metadata?.first_name || "there";

  // Retrieve the user's active organization memberships.
  const { data: memberships, error: membershipsError } = await supabase
    .from("organization_memberships")
    .select(
      `
      organization_id,
      organizations!inner (
        id,
        name,
        slug
      )
    `,
    )
    .eq("user_id", user.id)
    .eq("status", "active")
    .overrideTypes<
      Array<{
        organization_id: string;
        organizations: {
          id: string;
          name: string;
          slug: string;
        };
      }>,
      { merge: false }
    >();

  return (
    <main className="min-h-screen bg-[#0E0D0C] p-8 text-[#E8E4DF]">
      <h1 className="text-3xl font-bold">AgentGuard Dashboard</h1>

      <p className="mt-4 text-[#A8A29E]">Welcome, {firstName}!</p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Your Organizations</h2>

        <CreateOrganizationForm />

        {membershipsError ? (
          <p className="mt-4 text-red-400">
            Unable to load your organizations. Please try again.
          </p>
        ) : memberships && memberships.length > 0 ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {memberships.map((membership) => (
              <Link
                key={membership.organization_id}
                href={`/organizations/${membership.organization_id}`}
                className="block rounded-xl border border-[#39332D] bg-[#1B1917] p-5 transition hover:border-[#FF6B1A] hover:bg-[#24201C]"
              >
                <h3 className="text-lg font-semibold">
                  {membership.organizations?.name}
                </h3>

                <p className="mt-2 text-sm text-[#A8A29E]">
                  {membership.organizations?.slug}
                </p>

                <p className="mt-4 text-sm font-medium text-[#FF6B1A]">
                  Open Workspace →
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-[#A8A29E]">
            You don&apos;t belong to any organizations yet. Create an
            organization or join one through an invitation.
          </p>
        )}
      </section>
    </main>
  );
}
