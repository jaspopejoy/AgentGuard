"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ApprovalReviewControlsProps = {
  organizationId: string;
  requestId: string;
};

export default function ApprovalReviewControls({
  organizationId,
  requestId,
}: ApprovalReviewControlsProps) {
  const router = useRouter();

  const [decisionNote, setDecisionNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitDecision(decision: "approved" | "rejected") {
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/approvals/${requestId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            decisionNote: decisionNote.trim() || null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Unable to submit the decision.");
        return;
      }

      router.refresh();
    } catch {
      setError("A network error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-[#39332D] pt-4">
      <div>
        <label
          htmlFor={`decision-note-${requestId}`}
          className="mb-2 block text-xs font-medium text-[#A8A29E]"
        >
          Decision note (optional)
        </label>

        <textarea
          id={`decision-note-${requestId}`}
          value={decisionNote}
          onChange={(event) => setDecisionNote(event.target.value)}
          maxLength={2000}
          rows={2}
          placeholder="Explain your decision..."
          disabled={isSubmitting}
          className="w-full resize-y rounded-lg border border-[#39332D] bg-[#0E0D0C] px-3 py-2 text-sm text-[#E8E4DF] placeholder:text-[#77716A] focus:border-[#FF6B1A] focus:outline-none disabled:opacity-50"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => submitDecision("approved")}
          disabled={isSubmitting}
          className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-2 text-sm font-medium text-green-400 transition hover:bg-green-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Processing..." : "Approve"}
        </button>

        <button
          type="button"
          onClick={() => submitDecision("rejected")}
          disabled={isSubmitting}
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Processing..." : "Reject"}
        </button>
      </div>
    </div>
  );
}
