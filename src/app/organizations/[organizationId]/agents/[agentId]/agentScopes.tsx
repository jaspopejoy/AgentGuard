"use client";

import { useState, useTransition } from "react";
import { saveAgentScopes } from "./actions";

type Scope = {
  id: string;
  name: string;
  description: string;
  category: string;
};

const availableScopes: Scope[] = [
  {
    id: "agent:read",
    name: "Read Agent",
    description: "Read agent profile and configuration information.",
    category: "Agent Access",
  },
  {
    id: "agent:execute",
    name: "Execute Agent",
    description: "Execute authorized agent operations.",
    category: "Agent Access",
  },
  {
    id: "tools:read",
    name: "View Tools",
    description: "View tools available to the agent.",
    category: "Tool Access",
  },
  {
    id: "tools:execute",
    name: "Execute Tools",
    description: "Invoke tools authorized for the agent.",
    category: "Tool Access",
  },
  {
    id: "data:read",
    name: "Read Data",
    description: "Read resources permitted by the agent's access policy.",
    category: "Data Access",
  },
  {
    id: "data:write",
    name: "Write Data",
    description: "Create or modify permitted resources.",
    category: "Data Access",
  },
  {
    id: "approvals:request",
    name: "Request Approval",
    description: "Submit operations for human review and approval.",
    category: "Governance",
  },
];

const categories = ["Agent Access", "Tool Access", "Data Access", "Governance"];

type AgentScopesProps = {
  organizationId: string;
  agentId: string;
  agentStatus: string;
  canManageScopes: boolean;
  initialSelectedScopes: string[];
  scopeLoadFailed: boolean;
};

export default function AgentScopes({
  organizationId,
  agentId,
  agentStatus,
  canManageScopes,
  initialSelectedScopes,
  scopeLoadFailed,
}: AgentScopesProps) {
  const [selectedScopes, setSelectedScopes] = useState<string[]>(
    initialSelectedScopes,
  );

  const [savedScopes, setSavedScopes] = useState<string[]>(
    initialSelectedScopes,
  );

  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const toggleScope = (scopeId: string) => {
    setSelectedScopes((current) =>
      current.includes(scopeId)
        ? current.filter((scope) => scope !== scopeId)
        : [...current, scopeId],
    );

    setFeedback(null);
  };

  const normalizeScopes = (scopes: string[]) => [...scopes].sort();

  const hasChanges =
    JSON.stringify(normalizeScopes(selectedScopes)) !==
    JSON.stringify(normalizeScopes(savedScopes));

  const isEditable =
    canManageScopes &&
    agentStatus === "active" &&
    !scopeLoadFailed &&
    !isPending;

  const handleSave = () => {
    if (!hasChanges || !isEditable) return;

    const scopesToSave = [...selectedScopes];

    setFeedback(null);

    startTransition(async () => {
      try {
        const result = await saveAgentScopes(
          organizationId,
          agentId,
          scopesToSave,
        );

        if (!result.success) {
          setFeedback({
            type: "error",
            message: result.message,
          });
          return;
        }

        setSavedScopes(scopesToSave);

        setFeedback({
          type: "success",
          message: result.message,
        });
      } catch (error) {
        console.error("Failed to save agent scopes:", error);

        setFeedback({
          type: "error",
          message: "An unexpected error occurred while saving scopes.",
        });
      }
    });
  };

  return (
    <section className="rounded-xl border border-[#34302C] bg-[#1B1917] p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-gray-400">Security</p>
          <h2 className="mt-2 text-2xl font-semibold">API Scopes</h2>
          <p className="mt-2 max-w-2xl text-sm text-gray-400">
            Define which capabilities this agent is authorized to access. Grant
            only the permissions required for its intended operations.
          </p>
        </div>

        <span className="rounded-full border border-[#34302C] bg-[#0E0D0C] px-3 py-1 text-xs text-gray-300">
          {selectedScopes.length} selected
        </span>
      </div>

      {!canManageScopes && (
        <p className="mt-6 rounded-lg border border-[#34302C] bg-[#0E0D0C] p-4 text-sm text-gray-400">
          You can view these scopes, but you do not have permission to manage
          them.
        </p>
      )}

      {scopeLoadFailed && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-red-900/50 bg-red-950/20 p-4 text-sm text-red-300"
        >
          We couldn&apos;t load this agent&apos;s API scopes. Editing is
          disabled until the scopes can be loaded successfully.
        </p>
      )}

      {agentStatus !== "active" && (
        <p className="mt-6 rounded-lg border border-amber-900/50 bg-amber-950/20 p-4 text-sm text-amber-300">
          Scope changes are unavailable while this agent is not active.
        </p>
      )}

      <div className="mt-8 space-y-8">
        {categories.map((category) => {
          const scopes = availableScopes.filter(
            (scope) => scope.category === category,
          );

          return (
            <div key={category}>
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-400">
                {category}
              </h3>

              <div className="grid gap-3 md:grid-cols-2">
                {scopes.map((scope) => {
                  const checked = selectedScopes.includes(scope.id);

                  return (
                    <label
                      key={scope.id}
                      className={`flex items-start gap-4 rounded-lg border p-4 transition ${
                        checked
                          ? "border-[#FF6B1A]/60 bg-[#FF6B1A]/5"
                          : "border-[#34302C] bg-[#0E0D0C]"
                      } ${
                        isEditable
                          ? "cursor-pointer hover:border-[#FF6B1A]/50"
                          : "cursor-default"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!isEditable}
                        onChange={() => toggleScope(scope.id)}
                        className="mt-1 h-4 w-4 accent-[#FF6B1A]"
                      />

                      <div className="min-w-0">
                        <p className="font-medium">{scope.name}</p>
                        <p className="mt-1 text-sm text-gray-400">
                          {scope.description}
                        </p>
                        <p className="mt-2 break-all font-mono text-xs text-[#FF9A5C]">
                          {scope.id}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mt-6 rounded-lg border p-4 text-sm ${
            feedback.type === "success"
              ? "border-green-900/50 bg-green-950/20 text-green-300"
              : "border-red-900/50 bg-red-950/20 text-red-300"
          }`}
        >
          {feedback.message}
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#34302C] pt-6">
        <p className="text-sm text-gray-500">
          {isPending
            ? "Saving scope assignments..."
            : hasChanges
              ? "You have unsaved scope changes."
              : "Scope assignments are up to date."}
        </p>

        <button
          type="button"
          onClick={handleSave}
          disabled={!isEditable || !hasChanges}
          className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition ${
            isEditable && hasChanges
              ? "bg-[#FF6B1A] text-white hover:bg-[#E85D10]"
              : "cursor-not-allowed bg-[#34302C] text-gray-500"
          }`}
        >
          {isPending ? "Saving..." : "Save Scopes"}
        </button>
      </div>
    </section>
  );
}
