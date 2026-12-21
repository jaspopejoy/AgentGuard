"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type AgentApprovalRequestFormProps = {
  organizationId: string;
  agentId: string;
};

export default function AgentApprovalRequestForm({
  organizationId,
  agentId,
}: AgentApprovalRequestFormProps) {
  const router = useRouter();

  const [operation, setOperation] = useState("");
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState("{}");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    setSuccess(null);

    let parsedDetails: unknown;

    try {
      parsedDetails = JSON.parse(details);
    } catch {
      setError("Details must contain valid JSON.");
      return;
    }

    if (
      typeof parsedDetails !== "object" ||
      parsedDetails === null ||
      Array.isArray(parsedDetails)
    ) {
      setError("Details must be a JSON object.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/agents/${agentId}/approvals`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            operation,
            description,
            details: parsedDetails,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Unable to submit the approval request.");
        return;
      }

      setSuccess(
        `Approval request submitted successfully. Request ID: ${result.requestId}`,
      );

      setOperation("");
      setDescription("");
      setDetails("{}");

      router.refresh();
    } catch {
      setError("A network error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#34302C] bg-[#1B1917] p-8">
      <div>
        <p className="text-sm text-gray-400">Human Approval</p>
        <h2 className="mt-2 text-2xl font-semibold">
          Submit an Approval Request
        </h2>
        <p className="mt-2 text-sm text-gray-400">
          Request human review before this agent performs a sensitive operation.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="approval-operation"
            className="mb-2 block text-sm font-medium"
          >
            Operation
          </label>
          <input
            id="approval-operation"
            type="text"
            maxLength={100}
            required
            value={operation}
            onChange={(event) => setOperation(event.target.value)}
            placeholder="Example: Delete customer records"
            className="w-full rounded-lg border border-[#34302C] bg-[#0E0D0C] px-4 py-3 text-[#E8E4DF] outline-none focus:border-[#FF6B1A]"
          />
          <p className="mt-1 text-xs text-gray-500">Maximum 100 characters.</p>
        </div>

        <div>
          <label
            htmlFor="approval-description"
            className="mb-2 block text-sm font-medium"
          >
            Description
          </label>
          <textarea
            id="approval-description"
            required
            maxLength={2000}
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Explain what the agent wants to do and why approval is needed."
            className="w-full rounded-lg border border-[#34302C] bg-[#0E0D0C] px-4 py-3 text-[#E8E4DF] outline-none focus:border-[#FF6B1A]"
          />
          <p className="mt-1 text-xs text-gray-500">
            Maximum 2,000 characters.
          </p>
        </div>

        <div>
          <label
            htmlFor="approval-details"
            className="mb-2 block text-sm font-medium"
          >
            Additional Details (JSON)
          </label>
          <textarea
            id="approval-details"
            rows={5}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            spellCheck={false}
            className="w-full rounded-lg border border-[#34302C] bg-[#0E0D0C] px-4 py-3 font-mono text-sm text-[#E8E4DF] outline-none focus:border-[#FF6B1A]"
          />
          <p className="mt-1 text-xs text-gray-500">
            Provide optional structured context as a JSON object. Maximum 16 KB.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="break-all text-sm text-green-400">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-[#FF6B1A] px-6 py-3 font-semibold text-black transition hover:bg-[#ff8540] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Submitting..." : "Submit for Approval"}
        </button>
      </form>
    </section>
  );
}
