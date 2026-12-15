import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

type AgentsPageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

type Agent = {
  id: string;
  name: string;
  description: string | null;
  status: "inactive" | "active" | "suspended" | "revoked";
  created_at: string;
  updated_at: string;
};

export default async function AgentsPage({ params }: AgentsPageProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const canViewAgents = await hasOrganizationPermission(
    organizationId,
    "agents.view",
  );

  if (!canViewAgents) {
    notFound();
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError || !organization) {
    notFound();
  }

  const { data: agents, error: agentsError } = await supabase
    .from("agents")
    .select("id, name, description, status, created_at, updated_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  const agentList = (agents ?? []) as Agent[];

  const activeCount = agentList.filter(
    (agent) => agent.status === "active",
  ).length;

  const inactiveCount = agentList.filter(
    (agnet) => agnet.status === "inactive",
  ).length;

  const canCreateAgents = await hasOrganizationPermission(
    organizationId,
    "agents.create",
  );

  return (
    <main className="min-h-screen bg-[#0E0D0C] px-4 py-6 text-[#E8E4DF]sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <header className="flex flex-col gap-5 border-b border-[#39332D] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
              AGENTGUARD WORKSPACE
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
              Agent Management
            </h1>
            <p className="mt-2 text-sm text-[#A8A29E]">{organization.name}</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href={`/organizations/${organizationId}`}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#39332D] px-4 py-2 text-sm font-medium transition hover:border-[#FF6B1A] hover:text-[#FF6B1A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B1A]"
            >
              Back to Workspace
            </Link>

            {canCreateAgents && (
              <Link
                href={`/organizations/${organizationId}/agents/create`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#FF6B1A] px-4 py-2 text-sm font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B1A]"
              >
                + Create Agent
              </Link>
            )}
          </div>
        </header>

        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#49423C] bg-[#1B1917] p-5">
            <p className="text-sm text-[#A8A29E]">Total Agents</p>
            <p className="mt-2 text-3xl font-bold">{agentList.length}</p>
          </div>

          <div className="rounded-xl border border-[#49423C] bg-[#1B1917] p-5">
            <p className="text-sm text-[#A8A29E]">Active Agents</p>
            <p className="mt-2 text-3xl font-bold text-green-400">
              {activeCount}
            </p>
          </div>

          <div className="rounded-xl border border-[#49423C] bg-[#1B1917] p-5">
            <p className="text-sm text-[#A8A29E]">Inactive Agents</p>
            <p className="mt-2 text-3xl font-bold text-[#A8A29E]">
              {inactiveCount}
            </p>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-[#49423C] bg-[#1B1917] p-5 sm:p-6">
          <div className="mb-6">
            <h2 className="text-xl font-semibold">Registered Agents</h2>
            <p className="mt-1 text-sm text-[#A8A29E]">
              AI agents registered with this organization.
            </p>
          </div>

          {agentsError ? (
            <p className="text-sm text-red-400">
              Unable to load agents. Please try again.
            </p>
          ) : agentList.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#49423C] px-5 py-12 text-center">
              <h3 className="text-lg font-semibold">
                No agents registered yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#A8A29E]">
                Create your first AI agent to begin managing its permissions,
                configuration, and activity.
              </p>

              {canCreateAgents && (
                <Link
                  href={`/organizations/${organizationId}/agents/create`}
                  className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#FF6B1A] px-5 py-2 text-sm font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B]"
                >
                  Create Your First Agent
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {agentList.map((agent) => (
                <Link
                  key={agent.id}
                  href={`/organizations/${organizationId}/agents/${agent.id}`}
                  className="block rounded-lg border border-[#39332D] p-4 transition hover:border-[#FF6B1A] hover:bg-[#24201C]"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{agent.name}</h3>
                      <p className="mt-1 text-sm text-[#A8A29E]">
                        {agent.description || "No description provided."}
                      </p>
                    </div>

                    <span className="w-fit rounded-full border border-[#49423C] px-3 py-1 text-xs capitalize">
                      {agent.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
