import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

type AuditEvent = {
  id: string;
  agentId: string | null;
  actorId: string | null;
  action: string;
  category:
    | "Lifecycle"
    | "Credential"
    | "API Scope"
    | "Approval"
    | "Invitation"
    | "Security";
  details: string;
  createdAt: string;
};

type AgentRecord = {
  id: string;
  name: string;
};

type UserProfile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
};

type ApprovalRequest = {
  id: string;
  agent_id: string;
  operation: string;
  description: string;
  status: "pending" | "approved" | "rejected";
  submitted_at: string;
  submitted_by: string | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
};

type PageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

function formatActor(profile: UserProfile | undefined) {
  if (!profile) return "Unknown user";

  if (profile.display_name) return profile.display_name;

  const name = [profile.first_name, profile.last_name]
    .filter(Boolean)
    .join(" ");

  return name || "Unknown user";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function OrganizationAuditPage({ params }: PageProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/");
  }

  const canViewAudit = await hasOrganizationPermission(
    organizationId,
    "audit.view",
  );

  if (!canViewAudit) {
    notFound();
  }

  const [
    { data: lifecycleLogs, error: lifecycleError },
    { data: credentialLogs, error: credentialError },
    { data: scopeLogs, error: scopeError },
    { data: approvalData, error: approvalError },
    { data: invitationLogs, error: invitationError },
    { data: securityLogs, error: securityError },
  ] = await Promise.all([
    supabase
      .from("agent_audit_logs")
      .select(
        "id, agent_id, actor_id, action, previous_status, new_status, created_at",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),

    supabase
      .from("agent_credential_audit_logs")
      .select("id, agent_id, actor_id, action, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),

    supabase
      .from("agent_scope_audit_logs")
      .select("id, agent_id, actor_id, action, scope_id, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),

    supabase
      .from("agent_approval_requests")
      .select(
        "id, agent_id, operation, description, status, submitted_at, submitted_by, reviewer_id, reviewed_at, decision_note",
      )
      .eq("organization_id", organizationId)
      .order("submitted_at", { ascending: false })
      .limit(100),

    supabase
      .from("organization_invitation_audit_logs")
      .select("id, actor_id, recipient_email, action, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),

    supabase
      .from("agent_security_events")
      .select(
        "id, agent_id, credential_id, event_type, http_status, created_at",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (
    lifecycleError ||
    credentialError ||
    scopeError ||
    approvalError ||
    invitationError ||
    securityError
  ) {
    return (
      <section className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-3xl font-bold">Audit History</h1>
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          Audit history could not be loaded. Please try again later.
        </p>
      </section>
    );
  }

  const approvalRequests = (approvalData ?? []) as ApprovalRequest[];

  const events: AuditEvent[] = [
    ...(lifecycleLogs ?? []).map((entry) => ({
      id: entry.id,
      agentId: entry.agent_id,
      actorId: entry.actor_id,
      action: entry.action,
      category: "Lifecycle" as const,
      details: `Status changed from ${entry.previous_status} to ${entry.new_status}`,
      createdAt: entry.created_at,
    })),

    ...(credentialLogs ?? []).map((entry) => ({
      id: entry.id,
      agentId: entry.agent_id,
      actorId: entry.actor_id,
      action: entry.action,
      category: "Credential" as const,
      details: `Agent credential ${entry.action}`,
      createdAt: entry.created_at,
    })),

    ...(scopeLogs ?? []).map((entry) => ({
      id: entry.id,
      agentId: entry.agent_id,
      actorId: entry.actor_id,
      action: entry.action,
      category: "API Scope" as const,
      details: `API scope "${entry.scope_id}" ${entry.action}`,
      createdAt: entry.created_at,
    })),

    ...approvalRequests.flatMap((request) => {
      const submissionEvent: AuditEvent = {
        id: `${request.id}-submitted`,
        agentId: request.agent_id,
        actorId: request.submitted_by,
        action: "submitted",
        category: "Approval",
        details: `Approval requested for "${request.operation}" by ${
          request.submitted_by ? "a human user" : "an agent"
        }: ${request.description}`,
        createdAt: request.submitted_at,
      };

      if (!request.reviewer_id || !request.reviewed_at) {
        return [submissionEvent];
      }

      const reviewEvent: AuditEvent = {
        id: `${request.id}-reviewed`,
        agentId: request.agent_id,
        actorId: request.reviewer_id,
        action: request.status,
        category: "Approval",
        details: `Approval request "${request.operation}" was ${request.status}${
          request.decision_note ? `. Note: ${request.decision_note}` : ""
        }`,
        createdAt: request.reviewed_at,
      };

      return [submissionEvent, reviewEvent];
    }),

    ...(invitationLogs ?? []).map((entry) => ({
      id: entry.id,
      agentId: null,
      actorId: entry.actor_id,
      action: entry.action,
      category: "Invitation" as const,
      details: `Invitation ${entry.action} for ${entry.recipient_email}`,
      createdAt: entry.created_at,
    })),
    ...(securityLogs ?? []).map((entry) => ({
      id: entry.id,
      agentId: entry.agent_id,
      actorId: null,
      action: entry.event_type,
      category: "Security" as const,
      details:
        entry.event_type === "credential_verification_failed"
          ? `Credential verification failed (HTTP ${entry.http_status})`
          : `Credential verification rate limit exceeded (HTTP ${entry.http_status})`,
      createdAt: entry.created_at,
    })),
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const agentIds = [
    ...new Set(
      events
        .map((event) => event.agentId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const actorIds = [
    ...new Set(
      events
        .map((event) => event.actorId)
        .filter((id): id is string => id !== null),
    ),
  ];

  const [agentResult, profileResult] = await Promise.all([
    agentIds.length > 0
      ? supabase
          .from("agents")
          .select("id, name")
          .eq("organization_id", organizationId)
          .in("id", agentIds)
      : Promise.resolve({ data: [], error: null }),

    actorIds.length > 0
      ? supabase
          .from("user_profiles")
          .select("id, first_name, last_name, display_name")
          .in("id", actorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (agentResult.error || profileResult.error) {
    console.error("Failed to load audit event details:", {
      agentError: agentResult.error,
      profileError: profileResult.error,
    });
  }

  const agentById = new Map(
    ((agentResult.data ?? []) as AgentRecord[]).map((agent) => [
      agent.id,
      agent.name,
    ]),
  );

  const profileById = new Map(
    ((profileResult.data ?? []) as UserProfile[]).map((profile) => [
      profile.id,
      profile,
    ]),
  );

  const lifecycleCount = lifecycleLogs?.length ?? 0;
  const credentialCount = credentialLogs?.length ?? 0;
  const scopeCount = scopeLogs?.length ?? 0;
  const approvalCount = approvalRequests.length;
  const invitationCount = invitationLogs?.length ?? 0;
  const securityCount = securityLogs?.length ?? 0;

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <header className="border-b border-[#39332D] pb-6">
        <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
          SECURITY & COMPLIANCE
        </p>

        <h1 className="mt-2 text-3xl font-bold">Audit History</h1>

        <p className="mt-2 text-sm text-[#A8A29E]">
          Organization-wide activity across agent lifecycle, credentials, API
          scopes, approval workflows, and organization invitations.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: "Lifecycle Events", count: lifecycleCount },
          { label: "Credential Events", count: credentialCount },
          { label: "API Scope Events", count: scopeCount },
          { label: "Approval Requests", count: approvalCount },
          { label: "Invitation Events", count: invitationCount },
          { label: "Security Events", count: securityCount },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[#39332D] bg-[#1B1917] p-5"
          >
            <p className="text-sm text-[#A8A29E]">{item.label}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{item.count}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#39332D] bg-[#1B1917]">
        <div className="border-b border-[#39332D] px-5 py-4">
          <h2 className="font-semibold">Recent Activity</h2>
          <p className="mt-1 text-xs text-[#A8A29E]">
            Showing up to 100 events per category. Approval submissions and
            decisions are displayed separately.
          </p>
        </div>

        {events.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium">No audit events yet</p>
            <p className="mt-2 text-sm text-[#A8A29E]">
              Organization activity will appear here as events occur.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#39332D]">
            {events.map((event) => (
              <article
                key={`${event.category}-${event.id}`}
                className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[#FF6B1A]/30 bg-[#FF6B1A]/10 px-2 py-1 text-xs font-medium text-[#FF6B1A]">
                      {event.category}
                    </span>

                    <span className="text-xs text-[#77716A]">
                      {event.action}
                    </span>
                  </div>

                  <p className="text-sm font-medium">{event.details}</p>

                  <p className="text-xs text-[#A8A29E]">
                    {event.agentId ? "Agent: " : "Target: "}
                    <span className="text-[#E8E4DF]">
                      {event.agentId
                        ? (agentById.get(event.agentId) ?? "Unknown agent")
                        : "Organization"}
                    </span>
                  </p>

                  <p className="text-xs text-[#A8A29E]">
                    Performed by:{" "}
                    <span className="text-[#E8E4DF]">
                      {event.actorId
                        ? formatActor(profileById.get(event.actorId))
                        : event.category === "Security"
                          ? "Credential Verification API"
                          : "Agent credential"}
                    </span>
                  </p>
                </div>

                <time
                  dateTime={event.createdAt}
                  className="shrink-0 text-xs text-[#A8A29E]"
                >
                  {formatDate(event.createdAt)}
                </time>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
