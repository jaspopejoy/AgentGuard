"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Agent = {
  id: string;
  name: string;
  description: string | null;
  status: "inactive" | "active" | "suspended" | "revoked";
  created_at: string;
  updated_at: string;
};

type AgentListProps = {
  agents: Agent[];
  organizationId: string;
};

const statusStyles: Record<Agent["status"], string> = {
  active: "border-green-900/60 bg-green-950/40 text-green-400",
  inactive: "border-[#49423C] bg-[#24201C] text-[#A8A29E]",
  suspended: "border-amber-900/60 bg-amber-950/30 text-amber-400",
  revoked: "border-red-900/60 bg-red-950/30 text-red-400",
};

export default function AgentList({ agents, organizationId }: AgentListProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredAgents = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return agents.filter((agent) => {
      const matchesSearch =
        agent.name.toLowerCase().includes(normalizedSearch) ||
        (agent.description ?? "").toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "all" || agent.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [agents, searchTerm, statusFilter]);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Registered Agents</h2>
          <p className="mt-1 text-sm text-[#A8A29E]">
            Manage the AI agents registered with this organization.
          </p>
        </div>

        <p className="text-sm text-[#A8A29E]" aria-live="polite">
          Showing{" "}
          <span className="font-semibold text-[#E8E4DF]">
            {filteredAgents.length}
          </span>{" "}
          of {agents.length} agents
        </p>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="agent-search" className="sr-only">
            Search agents
          </label>
          <input
            id="agent-search"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search agents by name or description..."
            className="min-h-11 w-full rounded-lg border border-[#39332D] bg-[#0E0D0C] px-4 text-sm text-[#E8E4DF] outline-none transition placeholder:text-[#77716A] focus:border-[#FF6B1A] focus:ring-1 focus:ring-[#FF6B1A]"
          />
        </div>

        <div className="sm:w-52">
          <label htmlFor="agent-status-filter" className="sr-only">
            Filter agents by status
          </label>
          <select
            id="agent-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-[#39332D] bg-[#0E0D0C] px-4 text-sm text-[#E8E4DF] outline-none transition focus:border-[#FF6B1A] focus:ring-1 focus:ring-[#FF6B1A]"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>
      </div>

      {filteredAgents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#49423C] px-5 py-12 text-center">
          <h3 className="text-lg font-semibold">
            {agents.length === 0
              ? "No agents registered yet"
              : "No matching agents found"}
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm text-[#A8A29E]">
            {agents.length === 0
              ? "Create your first AI agent to begin managing its permissions, configuration, and activity."
              : "Try adjusting your search or status filter to find the agent you're looking for."}
          </p>

          {(searchTerm || statusFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("all");
              }}
              className="mt-5 text-sm font-semibold text-[#FF6B1A] transition hover:text-[#F59E0B]"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAgents.map((agent) => (
            <Link
              key={agent.id}
              href={`/organizations/${organizationId}/agents/${agent.id}`}
              className="group block rounded-xl border border-[#39332D] bg-[#0E0D0C]/50 p-4 transition hover:border-[#FF6B1A]/70 hover:bg-[#24201C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A] sm:p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold text-[#E8E4DF] transition group-hover:text-[#FF6B1A]">
                    {agent.name}
                  </h3>

                  <p className="mt-1 line-clamp-2 text-sm text-[#A8A29E]">
                    {agent.description || "No description provided."}
                  </p>

                  <p className="mt-3 text-xs text-[#77716A]">
                    Registered {new Date(agent.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusStyles[agent.status]}`}
                  >
                    {agent.status}
                  </span>

                  <span className="text-sm text-[#77716A] transition group-hover:translate-x-1 group-hover:text-[#FF6B1A]">
                    View details →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
