"use client";

import { useState, useTransition } from "react";
import { transitionAgentStatus, type AgentLifecycleAction } from "./actions";

type AgentStatus = "inactive" | "active" | "suspended" | "revoked";

type AgentLifecycleControlsProps = {
  organizationId: string;
  agentId: string;
  status: AgentStatus;
  canControlAgents: boolean;
};

export default function AgentLifecycleControls({
  organizationId,
  agentId,
  status,
  canControlAgents,
}: AgentLifecycleControlsProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!canControlAgents || status === "revoked") {
    return null;
  }

  function handleAction(action: AgentLifecycleAction) {
    if (
      action === "revoke" &&
      !window.confirm(
        "Are you sure you want to permanently revoke this agent? This action cannot be undone.",
      )
    ) {
      return;
    }

    setFeedback(null);

    startTransition(async () => {
      const result = await transitionAgentStatus(
        organizationId,
        agentId,
        action,
      );

      setFeedback(result.message);
    });
  }

  function renderButton(
    action: AgentLifecycleAction,
    label: string,
    className: string,
  ) {
    return (
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleAction(action)}
        className={`rounded-lg px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        {isPending ? "Processing..." : label}
      </button>
    );
  }

  return (
    <section className="border-t border-[#34302C] pt-6">
      <h2 className="text-lg font-semibold">Agent Lifecycle</h2>

      <p className="mt-2 text-sm text-gray-400">
        Manage this agent&apos;s operational status.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        {status === "inactive" &&
          renderButton(
            "activate",
            "Activate Agent",
            "bg-[#FF6B1A] text-white hover:bg-[#E85D10]",
          )}

        {status === "active" &&
          renderButton(
            "suspend",
            "Suspend Agent",
            "bg-[#F59E0B] text-black hover:bg-[#D97706]",
          )}

        {status === "suspended" &&
          renderButton(
            "reactivate",
            "Reactivate Agent",
            "bg-[#FF6B1A] text-white hover:bg-[#E85D10]",
          )}

        {renderButton(
          "revoke",
          "Revoke Agent",
          "border border-red-500 text-red-400 hover:bg-red-500/10",
        )}
      </div>

      {feedback && (
        <p role="status" className="mt-4 text-sm text-gray-300">
          {feedback}
        </p>
      )}
    </section>
  );
}
