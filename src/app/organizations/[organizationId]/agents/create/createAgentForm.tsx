"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createAgentAction, type CreateAgentState } from "./actions";

type CreateAgentFormProps = {
  organizationId: string;
  organizationName: string;
};

const initialState: CreateAgentState = {};

export default function CreateAgentForm({
  organizationId,
}: CreateAgentFormProps) {
  const action = createAgentAction.bind(null, organizationId);

  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <form action={formAction} className="space-y-6">
      <div>
        <label
          htmlFor="name"
          className="mb-2 block text-sm font-medium text-[#E8E4DF]"
        >
          Agent Name
        </label>

        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={100}
          placeholder="e.g. Research Assistant"
          className="w-full rounded-lg border border-[#3A3530] bg-[#1B1917] px-4 py-3 text-[#E8E4DF] placeholder:text-[#77716A] focus:border-[#FF6B1A] focus:outline-none focus:ring-1 focus:ring-[#FF6B1A]"
        />

        <p className="mt-2 text-xs text-[#99918A]">
          Give your agent a unique name within this organization.
        </p>
      </div>

      <div>
        <label
          htmlFor="description"
          className="mb-2 block text-sm font-medium text-[#E8E4DF]"
        >
          Description
        </label>

        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={500}
          placeholder="What does this agent do?"
          className="w-full resize-y rounded-lg border border-[#3A3530] bg-[#1B1917] px-4 py-3 text-[#E8E4DF] placeholder:text-[#77716A] focus:border-[#FF6B1A] focus:outline-none focus:ring-1 focus:ring-[#FF6B1A]"
        />

        <p className="mt-2 text-xs text-[#99918A]">
          Optional. Maximum 500 characters.
        </p>
      </div>

      {state.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {state.error}
        </div>
      )}

      <div className="rounded-lg border border-[#3A3530] bg-[#1B1917] p-4">
        <p className="text-sm font-medium text-[#E8E4DF]">
          Initial Agent Status
        </p>
        <p className="mt-1 text-sm text-[#99918A]">
          New agents are registered as inactive. You can configure and activate
          them after registration.
        </p>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-[#3A3530] pt-6 sm:flex-row sm:justify-end">
        <Link
          href={`/organizations/${organizationId}/agents`}
          className="rounded-lg border border-[#3A3530] px-5 py-3 text-center text-sm font-medium text-[#E8E4DF] transition hover:bg-[#292522]"
        >
          Cancel
        </Link>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-[#FF6B1A] px-5 py-3 text-sm font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Registering..." : "Register Agent"}
        </button>
      </div>
    </form>
  );
}
