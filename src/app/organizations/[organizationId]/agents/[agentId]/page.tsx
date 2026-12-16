import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import AgentLifecycleControls from "./agentLifecycleControls";

type AgentStatus = "inactive" | "active" | "suspended" | "revoked";

type Agent = {
  id: string;
  name: string;
  description: string | null;
  status: AgentStatus;
  created_at: string;
  updated_at: string;
};

type PageProps = {
  params: Promise<{
    organizationId: string;
    agentId: string;
  }>;
};

export default async function AgentDetailsPage({ params }: PageProps) {
  const { organizationId, agentId } = await params;

  const supabase = await createClient();

  // Verify the user's identity.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/");
  }

  // Verify organization-specific access.
  const canViewAgents = await hasOrganizationPermission(
    organizationId,
    "agents.view",
  );

  if (!canViewAgents) {
    notFound();
  }

  // Retrieve the selected agent within this organization.
  const { data: agent, error } = await supabase
    .from("agents")
    .select("id, name, description, status, created_at, updated_at")
    .eq("organization_id", organizationId)
    .eq("id", agentId)
    .single();

  if (error || !agent) {
    notFound();
  }

  const agentDetails = agent as Agent;

  // Check lifecycle permission independently from viewing permission.
  const canControlAgents = await hasOrganizationPermission(
    organizationId,
    "agents.control",
  );

  return (
    <main className="min-h-screen bg-[#0E0D0C] px-6 py-10 text-[#E8E4DF]">
      <div className="mx-auto max-w-5xl space-y-8">
        <Link
          href={`/organizations/${organizationId}/agents`}
          className="text-sm text-[#FF6B1A] hover:underline"
        >
          ← Back to Agents
        </Link>

        <section className="rounded-xl border border-[#34302C] bg-[#1B1917] p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-gray-400">Agent Details</p>

              <h1 className="mt-2 text-3xl font-bold">{agentDetails.name}</h1>
            </div>

            <span className="rounded-full bg-[#34302C] px-4 py-2 text-sm capitalize">
              {agentDetails.status}
            </span>
          </div>

          <div className="mt-8 space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-gray-400">
                Description
              </h2>
              <p className="mt-2">
                {agentDetails.description || "No description provided."}
              </p>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-gray-400">Agent ID</h2>
              <p className="mt-2 break-all font-mono text-sm">
                {agentDetails.id}
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h2 className="text-sm font-semibold text-gray-400">Created</h2>
                <p className="mt-2">
                  {new Date(agentDetails.created_at).toLocaleString()}
                </p>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-gray-400">
                  Last Updated
                </h2>
                <p className="mt-2">
                  {new Date(agentDetails.updated_at).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <AgentLifecycleControls
            organizationId={organizationId}
            agentId={agentDetails.id}
            status={agentDetails.status}
            canControlAgents={canControlAgents}
          />
        </section>
      </div>
    </main>
  );
}
