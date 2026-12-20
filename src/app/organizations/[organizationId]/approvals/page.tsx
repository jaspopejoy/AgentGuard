import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";
import ApprovalReviewControls from "./approval-review-controls";

type ApprovalRequest = {
  id: string;
  agent_id: string;
  operation: string;
  description: string;
  details: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  submitted_at: string;
  reviewer_id: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
};

type AgentRecord = {
  id: string;
  name: string;
};

type PageProps = {
  params: Promise<{
    organizationId: string;
  }>;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusStyle(status: ApprovalRequest["status"]) {
  switch (status) {
    case "approved":
      return "border-green-500/30 bg-green-500/10 text-green-400";
    case "rejected":
      return "border-red-500/30 bg-red-500/10 text-red-400";
    default:
      return "border-yellow-500/30 bg-yellow-500/10 text-yellow-400";
  }
}

export default async function OrganizationApprovalsPage({ params }: PageProps) {
  const { organizationId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/");
  }

  const canReviewApprovals = await hasOrganizationPermission(
    organizationId,
    "approvals.review",
  );

  if (!canReviewApprovals) {
    notFound();
  }

  const { data: approvalData, error: approvalError } = await supabase
    .from("agent_approval_requests")
    .select(
      "id, agent_id, operation, description, details, status, submitted_at, reviewer_id, reviewed_at, decision_note",
    )
    .eq("organization_id", organizationId)
    .order("submitted_at", { ascending: false })
    .limit(100);

  if (approvalError) {
    console.error("Failed to load approval requests:", approvalError);

    return (
      <section className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-3xl font-bold">Approval Queue</h1>
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          Approval requests could not be loaded. Please try again later.
        </p>
      </section>
    );
  }

  const requests = (approvalData ?? []) as ApprovalRequest[];

  const agentIds = [...new Set(requests.map((request) => request.agent_id))];

  const { data: agentData, error: agentError } =
    agentIds.length > 0
      ? await supabase
          .from("agents")
          .select("id, name")
          .eq("organization_id", organizationId)
          .in("id", agentIds)
      : { data: [], error: null };

  if (agentError) {
    console.error("Failed to load approval request agents:", agentError);
  }

  const agentById = new Map(
    ((agentData ?? []) as AgentRecord[]).map((agent) => [agent.id, agent.name]),
  );

  const pendingRequests = requests.filter(
    (request) => request.status === "pending",
  );

  const approvedCount = requests.filter(
    (request) => request.status === "approved",
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status === "rejected",
  ).length;

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <header className="border-b border-[#39332D] pb-6">
        <p className="text-xs font-semibold tracking-wider text-[#FF6B1A]">
          SECURITY & GOVERNANCE
        </p>

        <h1 className="mt-2 text-3xl font-bold">Approval Queue</h1>

        <p className="mt-2 text-sm text-[#A8A29E]">
          Review actions submitted by organization agents and record human
          approval decisions.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Pending Requests",
            count: pendingRequests.length,
            color: "text-yellow-400",
          },
          {
            label: "Approved Requests",
            count: approvedCount,
            color: "text-green-400",
          },
          {
            label: "Rejected Requests",
            count: rejectedCount,
            color: "text-red-400",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[#39332D] bg-[#1B1917] p-5"
          >
            <p className="text-sm text-[#A8A29E]">{item.label}</p>
            <p className={`mt-2 text-3xl font-bold tabular-nums ${item.color}`}>
              {item.count}
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#39332D] bg-[#1B1917]">
        <div className="border-b border-[#39332D] px-5 py-4">
          <h2 className="font-semibold">Pending Review</h2>
          <p className="mt-1 text-xs text-[#A8A29E]">
            Requests awaiting a human decision.
          </p>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium">No pending approval requests</p>
            <p className="mt-2 text-sm text-[#A8A29E]">
              New requests submitted by authorized agents will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#39332D]">
            {pendingRequests.map((request) => (
              <article key={request.id} className="space-y-4 px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-yellow-500/30 bg-yellow-500/10 px-2 py-1 text-xs font-medium text-yellow-400">
                        Pending
                      </span>
                      <span className="text-xs text-[#77716A]">
                        {request.operation}
                      </span>
                    </div>

                    <h3 className="font-semibold">{request.description}</h3>

                    <p className="text-xs text-[#A8A29E]">
                      Agent:{" "}
                      <span className="text-[#E8E4DF]">
                        {agentById.get(request.agent_id) ?? "Unknown agent"}
                      </span>
                    </p>

                    <time
                      dateTime={request.submitted_at}
                      className="block text-xs text-[#A8A29E]"
                    >
                      Submitted {formatDate(request.submitted_at)}
                    </time>
                  </div>
                </div>
                {Object.keys(request.details ?? {}).length > 0 && (
                  <details className="rounded-lg border border-[#39332D] bg-[#0E0D0C] p-3">
                    <summary className="cursor-pointer text-sm text-[#A8A29E]">
                      View request details
                    </summary>
                    <pre className="mt-3 overflow-x-auto whitespace-pre-wrap wrap-break-word text-xs text-[#E8E4DF]">
                      {JSON.stringify(request.details, null, 2)}
                    </pre>
                  </details>
                )}
                <ApprovalReviewControls
                  organizationId={organizationId}
                  requestId={request.id}
                />{" "}
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#39332D] bg-[#1B1917]">
        <div className="border-b border-[#39332D] px-5 py-4">
          <h2 className="font-semibold">Review History</h2>
          <p className="mt-1 text-xs text-[#A8A29E]">
            Previously decided requests, newest first.
          </p>
        </div>

        {requests.filter((request) => request.status !== "pending").length ===
        0 ? (
          <div className="px-5 py-10 text-center">
            <p className="font-medium">No completed reviews yet</p>
            <p className="mt-2 text-sm text-[#A8A29E]">
              Approved and rejected requests will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#39332D]">
            {requests
              .filter((request) => request.status !== "pending")
              .map((request) => (
                <article key={request.id} className="space-y-2 px-5 py-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-1 text-xs font-medium ${statusStyle(request.status)}`}
                    >
                      {request.status}
                    </span>
                    <span className="text-xs text-[#77716A]">
                      {request.operation}
                    </span>
                  </div>

                  <h3 className="font-medium">{request.description}</h3>

                  <p className="text-xs text-[#A8A29E]">
                    Agent:{" "}
                    <span className="text-[#E8E4DF]">
                      {agentById.get(request.agent_id) ?? "Unknown agent"}
                    </span>
                  </p>

                  {request.decision_note && (
                    <p className="text-sm text-[#A8A29E]">
                      Decision note: {request.decision_note}
                    </p>
                  )}

                  {request.reviewed_at && (
                    <time
                      dateTime={request.reviewed_at}
                      className="block text-xs text-[#A8A29E]"
                    >
                      Reviewed {formatDate(request.reviewed_at)}
                    </time>
                  )}
                </article>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}
