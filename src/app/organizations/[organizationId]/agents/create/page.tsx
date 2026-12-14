import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import CreateAgentForm from "./createAgentForm";

type CreateAgentPageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

export default async function CreateAgentPage({
  params,
}: CreateAgentPageProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const canCreateAgents = await hasOrganizationPermission(
    organizationId,
    "agents.create",
  );

  if (!canCreateAgents) {
    notFound();
  }

  const { data: organization, error } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();

  if (error || !organization) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#0E0D0C] px-4 py-6 text-[#E8E4DF] sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto w-full max-w-3xl">
        <header className="border-b border-[#39332D] pb-6">
          <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
            AGENTGUARD WORKSPACE
          </p>

          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
            Register New Agent
          </h1>

          <p className="mt-2 text-sm text-[#A8A29E]">
            Register an AI agent with {organization.name}.
          </p>
        </header>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-5 sm:p-7">
          <CreateAgentForm
            organizationId={organizationId}
            organizationName={organization.name}
          />
        </section>

        <Link
          href={`/organizations/${organizationId}/agents`}
          className="mt-6 inline-flex min-h-11 items-center text-sm text-[#A8A29E] transition hover:text-[#FF6B1A]"
        >
          ← Back to Agent Management
        </Link>
      </div>
    </main>
  );
}
