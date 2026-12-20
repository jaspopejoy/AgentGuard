import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

type AuditEvent = {
  id: string;
  agentId: string;
  actorId: string | null;
  action: string;
  category: "Lifecycle" | "Credential" | "API Scope";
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
  ]);

  if (lifecycleError || credentialError || scopeError) {
    console.error("Failed to load organization audit history:", {
      lifecycleError,
      credentialError,
      scopeError,
    });

    return (
      <section className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-3xl font-bold">Audit History</h1>
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          Audit history could not be loaded. Please try again later.
        </p>
      </section>
    );
  }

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
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const agentIds = [...new Set(events.map((event) => event.agentId))];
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

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <header className="border-b border-[#39332D] pb-6">
        <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
          SECURITY & COMPLIANCE
        </p>

        <h1 className="mt-2 text-3xl font-bold">Audit History</h1>

        <p className="mt-2 text-sm text-[#A8A29E]">
          Organization-wide activity across agent lifecycle, credentials, and
          API scope management.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Lifecycle Events",
            count: lifecycleLogs?.length ?? 0,
          },
          {
            label: "Credential Events",
            count: credentialLogs?.length ?? 0,
          },
          {
            label: "API Scope Events",
            count: scopeLogs?.length ?? 0,
          },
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
            Showing up to 100 events per category.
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
                    Agent:{" "}
                    <span className="text-[#E8E4DF]">
                      {agentById.get(event.agentId) ?? "Unknown agent"}
                    </span>
                  </p>

                  <p className="text-xs text-[#A8A29E]">
                    Performed by:{" "}
                    <span className="text-[#E8E4DF]">
                      {formatActor(
                        event.actorId
                          ? profileById.get(event.actorId)
                          : undefined,
                      )}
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
