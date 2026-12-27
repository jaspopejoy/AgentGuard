"use client";

import { useCallback, useEffect, useState } from "react";

type OrganizationInvitation = {
  invitation_id: string;
  email: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  invited_by: string;
  created_at: string;
  expires_at: string;
  role_ids: string[];
  role_names: string[];
};

type InvitationListResponse = {
  invitations?: OrganizationInvitation[];
  error?: string;
};

type InvitationActionResponse = {
  invitation?: {
    id: string;
    expiresAt: string;
  };
  invitationUrl?: string;
  success?: boolean;
  error?: string;
};

type OrganizationInvitationListProps = {
  organizationId: string;
  canManageMembers: boolean;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function getEffectiveStatus(invitation: OrganizationInvitation) {
  if (
    invitation.status === "pending" &&
    new Date(invitation.expires_at).getTime() <= Date.now()
  ) {
    return "expired";
  }

  return invitation.status;
}

function statusStyles(status: OrganizationInvitation["status"]) {
  switch (status) {
    case "pending":
      return "border-amber-500/40 bg-amber-500/10 text-amber-300";
    case "accepted":
      return "border-green-500/40 bg-green-500/10 text-green-300";
    case "revoked":
      return "border-red-500/40 bg-red-500/10 text-red-300";
    case "expired":
      return "border-[#49423C] bg-[#1B1917] text-[#A8A29E]";
  }
}

export default function OrganizationInvitationList({
  organizationId,
  canManageMembers,
}: OrganizationInvitationListProps) {
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busyInvitationId, setBusyInvitationId] = useState("");
  const [resendLink, setResendLink] = useState("");
  const [resendExpiresAt, setResendExpiresAt] = useState("");
  const [copied, setCopied] = useState(false);

  const loadInvitations = useCallback(async () => {
    setIsLoading(true);
    setError("");
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/invitations`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = (await response.json()) as InvitationListResponse;

      if (!response.ok) {
        throw new Error(result.error || "Unable to load invitations.");
      }

      setInvitations(result.invitations ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialInvitations() {
      try {
        const response = await fetch(
          `/api/organizations/${organizationId}/invitations`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        const result = (await response.json()) as InvitationListResponse;

        if (!response.ok) {
          throw new Error(result.error || "Unable to load invitations.");
        }

        if (!cancelled) {
          setInvitations(result.invitations ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "An unexpected error occurred.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadInitialInvitations();

    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  async function handleResend(invitationId: string) {
    setError("");
    setActionMessage("");
    setResendLink("");
    setResendExpiresAt("");
    setCopied(false);

    setBusyInvitationId(invitationId);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/invitations`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ invitationId }),
        },
      );

      const result = (await response.json()) as InvitationActionResponse;

      if (!response.ok) {
        throw new Error(result.error || "Unable to resend the invitation.");
      }

      if (!result.invitationUrl || !result.invitation?.expiresAt) {
        throw new Error("The server returned an incomplete invitation.");
      }

      setResendLink(result.invitationUrl);
      setResendExpiresAt(result.invitation.expiresAt);

      await loadInvitations();

      setActionMessage(
        "Invitation link regenerated. If the list did not refresh, use Refresh to reload it.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setBusyInvitationId("");
    }
  }

  async function handleRevoke(invitationId: string, email: string) {
    const confirmed = window.confirm(
      `Revoke the pending invitation for ${email}? The existing invitation link will no longer work.`,
    );

    if (!confirmed) {
      return;
    }

    setError("");
    setActionMessage("");
    setResendLink("");
    setBusyInvitationId(invitationId);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/invitations`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ invitationId }),
        },
      );

      const result = (await response.json()) as InvitationActionResponse;

      if (!response.ok) {
        throw new Error(result.error || "Unable to revoke the invitation.");
      }

      await loadInvitations();
      setActionMessage(`Invitation for ${email} was revoked.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setBusyInvitationId("");
    }
  }

  async function copyResendLink() {
    try {
      await navigator.clipboard.writeText(resendLink);
      setCopied(true);
    } catch {
      setError("Unable to copy the link. Please copy it manually.");
    }
  }

  return (
    <section className="rounded-xl border border-[#49423C] bg-[#0E0D0C] p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Organization Invitations</h3>
          <p className="mt-2 text-sm text-[#A8A29E]">
            Review invitation history and manage pending invitations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadInvitations()}
          disabled={isLoading || Boolean(busyInvitationId)}
          className="min-h-10 rounded-lg border border-[#49423C] px-4 py-2 text-sm font-medium text-[#E8E4DF] transition hover:border-[#FF6B1A] hover:text-[#FF6B1A] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {actionMessage && (
        <p
          role="status"
          className="mt-4 rounded-lg border border-green-900 bg-green-950/20 p-3 text-sm text-green-300"
        >
          {actionMessage}
        </p>
      )}

      {resendLink && (
        <div className="mt-5 rounded-lg border border-[#FF6B1A]/40 bg-[#1B1917] p-4">
          <h4 className="font-semibold text-[#FF6B1A]">New Invitation Link</h4>

          <p className="mt-2 text-sm text-[#A8A29E]">
            The previous link has been invalidated. Share this new link with the
            recipient. It expires on {formatDate(resendExpiresAt)}.
          </p>

          <input
            type="text"
            readOnly
            value={resendLink}
            aria-label="New invitation link"
            className="mt-4 min-h-11 w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-3 py-2 text-xs text-[#E8E4DF]"
          />

          <button
            type="button"
            onClick={copyResendLink}
            className="mt-3 min-h-10 rounded-lg border border-[#FF6B1A] px-4 py-2 text-sm font-medium text-[#FF6B1A] transition hover:bg-[#FF6B1A]/10"
          >
            {copied ? "Copied!" : "Copy New Invitation Link"}
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="mt-6 text-sm text-[#A8A29E]">Loading invitations...</p>
      ) : invitations.length === 0 ? (
        <p className="mt-6 rounded-lg border border-[#39332D] bg-[#1B1917] p-4 text-sm text-[#A8A29E]">
          No invitations have been created for this organization.
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {invitations.map((invitation) => (
            <article
              key={invitation.invitation_id}
              className="rounded-lg border border-[#39332D] bg-[#1B1917] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="break-all font-medium text-[#E8E4DF]">
                    {invitation.email}
                  </h4>

                  <span
                    className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusStyles(getEffectiveStatus(invitation))}`}
                  >
                    {getEffectiveStatus(invitation)}
                  </span>
                </div>

                <div className="text-left text-xs text-[#A8A29E] sm:text-right">
                  <p>Created: {formatDate(invitation.created_at)}</p>
                  <p className="mt-1">
                    Expires: {formatDate(invitation.expires_at)}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[#A8A29E]">
                  Assigned Roles
                </p>

                {invitation.role_names.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {invitation.role_names.map((roleName) => (
                      <span
                        key={roleName}
                        className="rounded-md border border-[#49423C] bg-[#0E0D0C] px-2 py-1 text-xs text-[#E8E4DF]"
                      >
                        {roleName}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[#A8A29E]">
                    No roles assigned.
                  </p>
                )}
              </div>

              {canManageMembers &&
                (invitation.status === "pending" ||
                  getEffectiveStatus(invitation) === "expired") && (
                  <div className="mt-4 flex flex-wrap gap-3 border-t border-[#39332D] pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        void handleResend(invitation.invitation_id)
                      }
                      disabled={Boolean(busyInvitationId)}
                      className="min-h-10 rounded-lg border border-[#FF6B1A] px-4 py-2 text-sm font-medium text-[#FF6B1A] transition hover:bg-[#FF6B1A]/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busyInvitationId === invitation.invitation_id
                        ? "Working..."
                        : "Resend Invitation"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void handleRevoke(
                          invitation.invitation_id,
                          invitation.email,
                        )
                      }
                      disabled={Boolean(busyInvitationId)}
                      className="min-h-10 rounded-lg border border-red-900 px-4 py-2 text-sm font-medium text-red-300 transition hover:bg-red-950/30 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Revoke
                    </button>
                  </div>
                )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
