import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import AgentList from "./agent-list";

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

  if (agentsError) {
    console.error("Unable to load agents:", agentsError.message);
  }

  const activeCount = agentList.filter(
    (agent) => agent.status === "active",
  ).length;

  const inactiveCount = agentList.filter(
    (agent) => agent.status === "inactive",
  ).length;

  const suspendedCount = agentList.filter(
    (agent) => agent.status === "suspended",
  ).length;

  const revokedCount = agentList.filter(
    (agent) => agent.status === "revoked",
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
        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Total Agents */}
          <div className="rounded-xl border border-[#39332D] bg-[#1B1917] p-5 transition hover:border-[#6B6259]">
            <p className="text-sm font-medium text-[#A8A29E]">Total Agents</p>
            <p className="mt-3 text-3xl font-bold text-[#E8E4DF]">
              {agentList.length}
            </p>
            <p className="mt-2 text-xs text-[#77716A]">
              Registered in this workspace
            </p>
          </div>

          {/* Active Agents */}
          <div className="rounded-xl border border-green-900/60 bg-[#1B1917] p-5 transition hover:border-green-700">
            <p className="text-sm font-medium text-[#A8A29E]">Active Agents</p>
            <p className="mt-3 text-3xl font-bold text-green-400">
              {activeCount}
            </p>
            <p className="mt-2 text-xs text-[#77716A]">Currently operational</p>
          </div>

          {/* Inactive Agents */}
          <div className="rounded-xl border border-[#49423C] bg-[#1B1917] p-5 transition hover:border-[#6B6259]">
            <p className="text-sm font-medium text-[#A8A29E]">
              Inactive Agents
            </p>
            <p className="mt-3 text-3xl font-bold text-[#A8A29E]">
              {inactiveCount}
            </p>
            <p className="mt-2 text-xs text-[#77716A]">
              Not currently operational
            </p>
          </div>

          {/* Restricted Agents */}
          <div className="rounded-xl border border-red-900/60 bg-[#1B1917] p-5 transition hover:border-red-700">
            <p className="text-sm font-medium text-[#A8A29E]">
              Suspended / Revoked
            </p>
            <p className="mt-3 text-3xl font-bold text-red-400">
              {suspendedCount + revokedCount}
            </p>
            <p className="mt-2 text-xs text-[#77716A]">
              {suspendedCount} suspended · {revokedCount} revoked
            </p>
          </div>
        </section>
        <section className="mt-8 rounded-xl border border-[#39332D] bg-[#1B1917] p-5 sm:p-6">
          <AgentList agents={agentList} organizationId={organizationId} />
        </section>{" "}
      </div>
    </main>
  );
}
