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

type AgentAuditLog = {
  id: string;
  action: "activate" | "suspend" | "reactivate" | "revoke";
  previous_status: AgentStatus;
  new_status: AgentStatus;
  actor_id: string | null;
  created_at: string;
};

type UserProfile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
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

  const canViewAudit = await hasOrganizationPermission(
    organizationId,
    "audit.view",
  );

  let auditLogs: AgentAuditLog[] = [];
  let auditLoadFailed = false;
  let profileById = new Map<string, UserProfile>();

  if (canViewAudit) {
    const { data: auditData, error: auditError } = await supabase
      .from("agent_audit_logs")
      .select("id, action, previous_status, new_status, actor_id, created_at")
      .eq("organization_id", organizationId)
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false });

    if (auditError) {
      console.error("Failed to load agent audit history:", auditError);
      auditLoadFailed = true;
    } else {
      auditLogs = (auditData ?? []) as AgentAuditLog[];

      const actorIds = [
        ...new Set(
          auditLogs
            .map((entry) => entry.actor_id)
            .filter((id): id is string => id !== null),
        ),
      ];

      if (actorIds.length > 0) {
        const { data: profiles, error: profileError } = await supabase
          .from("user_profiles")
          .select("id, first_name, last_name, display_name")
          .in("id", actorIds);

        if (profileError) {
          console.error("Failed to load audit actor profiles:", profileError);
        } else {
          profileById = new Map(
            ((profiles ?? []) as UserProfile[]).map((profile) => [
              profile.id,
              profile,
            ]),
          );
        }
      }
    }
  }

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

        {canViewAudit && (
          <section className="rounded-xl border border-[#34302C] bg-[#1B1917] p-8">
            <div>
              <p className="text-sm text-gray-400">Security</p>
              <h2 className="mt-2 text-2xl font-semibold">Audit History</h2>
              <p className="mt-2 text-sm text-gray-400">
                Recorded lifecycle changes for this agent.
              </p>
            </div>

            {auditLoadFailed ? (
              <p role="alert" className="mt-6 text-sm text-red-400">
                Audit history could not be loaded. Please try again later.
              </p>
            ) : auditLogs.length === 0 ? (
              <p className="mt-6 text-sm text-gray-400">
                No audit events have been recorded for this agent.
              </p>
            ) : (
              <ol className="mt-6 space-y-4">
                {auditLogs.map((entry) => {
                  const profile = entry.actor_id
                    ? profileById.get(entry.actor_id)
                    : undefined;

                  const actorName = profile
                    ? [profile.first_name, profile.last_name]
                        .filter(Boolean)
                        .join(" ")
                        .trim() ||
                      profile.display_name ||
                      "Unknown user"
                    : "Unknown user";

                  return (
                    <li
                      key={entry.id}
                      className="rounded-lg border border-[#34302C] bg-[#0E0D0C] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="font-semibold capitalize">
                          {entry.action}
                        </p>

                        <time
                          dateTime={entry.created_at}
                          className="text-sm text-gray-400"
                        >
                          {new Date(entry.created_at).toLocaleString()}
                        </time>
                      </div>

                      <p className="mt-2 text-sm text-gray-300">
                        Status changed from{" "}
                        <span className="font-semibold capitalize">
                          {entry.previous_status}
                        </span>{" "}
                        to{" "}
                        <span className="font-semibold capitalize">
                          {entry.new_status}
                        </span>
                      </p>

                      <p className="mt-2 text-sm text-gray-400">
                        Performed by: {actorName}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
