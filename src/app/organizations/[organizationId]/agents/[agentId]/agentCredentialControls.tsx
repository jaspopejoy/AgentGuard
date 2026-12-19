"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  generateAgentCredential,
  revokeAgentCredential,
} from "./credential-actions";

type AgentCredential = {
  id: string;
  publicId: string;
  status: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
};

type AgentCredentialControlsProps = {
  organizationId: string;
  agentId: string;
  agentStatus: "inactive" | "active" | "suspended" | "revoked";
  credentials: AgentCredential[];
};

export default function AgentCredentialControls({
  organizationId,
  agentId,
  agentStatus,
  credentials,
}: AgentCredentialControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const activeCredential = credentials.find(
    (credential) => credential.status === "active",
  );

  const canGenerate = agentStatus === "active";

  function handleGenerate() {
    const isRotation = Boolean(activeCredential);

    if (
      isRotation &&
      !window.confirm(
        "Rotating this credential will immediately revoke the existing active credential. Continue?",
      )
    ) {
      return;
    }

    setFeedback(null);
    setRevealedToken(null);
    setCopied(false);

    startTransition(async () => {
      const result = await generateAgentCredential(organizationId, agentId);

      setFeedback(result.message);

      if (result.success && result.token) {
        setRevealedToken(result.token);
        router.refresh();
      }
    });
  }

  function handleRevoke(credentialId: string) {
    if (
      !window.confirm(
        "Are you sure you want to revoke this credential? Any integration using it will immediately lose access.",
      )
    ) {
      return;
    }

    setFeedback(null);
    setRevealedToken(null);
    setCopied(false);

    startTransition(async () => {
      const result = await revokeAgentCredential(
        organizationId,
        agentId,
        credentialId,
      );

      setFeedback(result.message);

      if (result.success) {
        router.refresh();
      }
    });
  }

  async function handleCopy() {
    if (!revealedToken) {
      return;
    }

    try {
      await navigator.clipboard.writeText(revealedToken);
      setCopied(true);
      setFeedback("Credential copied to clipboard.");
    } catch {
      setCopied(false);
      setFeedback(
        "Clipboard access failed. Select and copy the credential manually.",
      );
    }
  }

  return (
    <section className="rounded-xl border border-[#34302C] bg-[#1B1917] p-8">
      <div>
        <p className="text-sm text-gray-400">Security</p>
        <h2 className="mt-2 text-2xl font-semibold">Agent Credentials</h2>
        <p className="mt-2 text-sm text-gray-400">
          Generate, rotate, and revoke credentials used to authenticate this
          agent.
        </p>
      </div>

      <div className="mt-6">
        <button
          type="button"
          disabled={isPending || !canGenerate}
          onClick={handleGenerate}
          className="rounded-lg bg-[#FF6B1A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#E85D10] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending
            ? "Processing..."
            : activeCredential
              ? "Rotate Credential"
              : "Generate Credential"}
        </button>

        {!canGenerate && (
          <p className="mt-3 text-sm text-gray-400">
            Credentials can only be generated for active agents.
          </p>
        )}
      </div>

      {revealedToken && (
        <div className="mt-6 rounded-lg border border-[#FF6B1A]/40 bg-[#0E0D0C] p-5">
          <h3 className="font-semibold text-[#FF6B1A]">New Credential</h3>

          <p className="mt-2 text-sm text-gray-300">
            Copy and securely store this credential now. It will not be
            displayed again after you leave or refresh this page.
          </p>

          <code className="mt-4 block break-all rounded-lg bg-black p-4 text-sm text-gray-200">
            {revealedToken}
          </code>

          <button
            type="button"
            onClick={handleCopy}
            className="mt-4 rounded-lg border border-[#FF6B1A] px-4 py-2 text-sm font-semibold text-[#FF6B1A] hover:bg-[#FF6B1A]/10"
          >
            {copied ? "Copied" : "Copy Credential"}
          </button>
        </div>
      )}

      {feedback && (
        <p role="status" className="mt-4 text-sm text-gray-300">
          {feedback}
        </p>
      )}

      <div className="mt-8 border-t border-[#34302C] pt-6">
        <h3 className="text-lg font-semibold">Credential History</h3>

        {credentials.length === 0 ? (
          <p className="mt-3 text-sm text-gray-400">
            No credentials have been generated for this agent.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {credentials.map((credential) => (
              <div
                key={credential.id}
                className="rounded-lg border border-[#34302C] bg-[#0E0D0C] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm text-gray-300">
                      {credential.publicId}
                    </p>
                    <span
                      className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                        credential.status === "active"
                          ? "bg-green-500/10 text-green-400"
                          : "bg-gray-500/10 text-gray-400"
                      }`}
                    >
                      {credential.status}
                    </span>
                  </div>

                  {credential.status === "active" && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRevoke(credential.id)}
                      className="rounded-lg border border-red-500 px-4 py-2 text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Revoke
                    </button>
                  )}
                </div>

                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-gray-500">Created</dt>
                    <dd className="mt-1 text-gray-300">
                      {new Date(credential.createdAt).toLocaleString()}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-gray-500">Last Used</dt>
                    <dd className="mt-1 text-gray-300">
                      {credential.lastUsedAt
                        ? new Date(credential.lastUsedAt).toLocaleString()
                        : "Never"}
                    </dd>
                  </div>

                  {credential.revokedAt && (
                    <div>
                      <dt className="text-gray-500">Revoked</dt>
                      <dd className="mt-1 text-gray-300">
                        {new Date(credential.revokedAt).toLocaleString()}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
