import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import CreateOrganizationForm from "./createOrganizationForm";
import LogoutButton from "./logoutButton";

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
    <div className="mx-auto w-full max-w-7xl">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="hidden text-sm font-medium text-[#FF6B1A] lg:block">
            AGENTGUARD
          </p>
          <h1 className="hidden text-3xl font-bold lg:block">Dashboard</h1>{" "}
          <p className="mt-2 text-sm text-[#A8A29E]">Welcome, {firstName}!</p>
        </div>

        <LogoutButton />
      </header>

      <section className="mt-8 sm:mt-10">
        <div className="mb-5">
          <h2 className="text-xl font-semibold">Your Organizations</h2>
          <p className="mt-1 text-sm text-[#A8A29E]">
            Manage your workspaces and organization settings.
          </p>
        </div>

        <CreateOrganizationForm />

        {membershipsError ? (
          <p className="mt-4 text-sm text-red-400">
            Unable to load your organizations. Please try again.
          </p>
        ) : memberships && memberships.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {memberships.map((membership) => (
              <Link
                key={membership.organization_id}
                href={`/organizations/${membership.organization_id}`}
                className="group block min-w-0 rounded-xl border border-[#39332D] bg-[#1B1917] p-5 transition hover:border-[#FF6B1A] hover:bg-[#24201C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B1A]"
              >
                <h3 className="wrap-break-word text-lg font-semibold">
                  {membership.organizations?.name}
                </h3>

                <p className="mt-2 break-all text-sm text-[#A8A29E]">
                  {membership.organizations?.slug}
                </p>

                <p className="mt-4 text-sm font-medium text-[#FF6B1A] transition group-hover:translate-x-1">
                  Open Workspace →
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-[#39332D] bg-[#1B1917] p-6 sm:p-8">
            <h3 className="font-semibold">No organizations yet</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#A8A29E]">
              You don&apos;t belong to any organizations yet. Create an
              organization or join one through an invitation.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
