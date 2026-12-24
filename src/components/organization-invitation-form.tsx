"use client";

import { useState } from "react";

type InvitationRole = {
  id: string;
  name: string;
  description: string | null;
};

type OrganizationInvitationFormProps = {
  organizationId: string;
  roles: InvitationRole[];
};

type InvitationResponse = {
  invitation?: {
    id: string;
    expiresAt: string;
  };
  invitationUrl?: string;
  error?: string;
};

export default function OrganizationInvitationForm({
  organizationId,
  roles,
}: OrganizationInvitationFormProps) {
  const [email, setEmail] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [invitationUrl, setInvitationUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  function toggleRole(roleId: string) {
    setSelectedRoleIds((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setInvitationUrl("");
    setExpiresAt("");
    setCopied(false);

    if (selectedRoleIds.length === 0) {
      setError("Select at least one role for this invitation.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/invitations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim(),
            roleIds: selectedRoleIds,
          }),
        },
      );

      const result = (await response.json()) as InvitationResponse;

      if (!response.ok) {
        throw new Error(result.error || "Unable to create the invitation.");
      }

      if (!result.invitationUrl || !result.invitation?.expiresAt) {
        throw new Error("The server returned an incomplete invitation.");
      }

      setInvitationUrl(result.invitationUrl);
      setExpiresAt(result.invitation.expiresAt);
      setEmail("");
      setSelectedRoleIds([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function copyInvitationLink() {
    try {
      await navigator.clipboard.writeText(invitationUrl);
      setCopied(true);
    } catch {
      setError("Unable to copy the link. Please copy it manually.");
    }
  }

  return (
    <section className="rounded-xl border border-[#49423C] bg-[#0E0D0C] p-4 sm:p-6">
      <h3 className="text-lg font-semibold">Invite a Member</h3>

      <p className="mt-2 text-sm text-[#A8A29E]">
        Invite someone to join this organization and assign their access roles.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="invitation-email"
            className="mb-2 block text-sm font-medium"
          >
            Email Address
          </label>

          <input
            id="invitation-email"
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            className="min-h-11 w-full rounded-lg border border-[#49423C] bg-[#1B1917] px-3 py-2 text-sm text-[#E8E4DF] outline-none transition focus:border-[#FF6B1A]"
          />
        </div>

        <fieldset>
          <legend className="mb-3 text-sm font-medium">Assign Roles</legend>

          {roles.length === 0 ? (
            <p className="text-sm text-[#A8A29E]">
              No assignable roles are currently available.
            </p>
          ) : (
            <div className="space-y-3">
              {roles.map((role) => (
                <label
                  key={role.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#39332D] bg-[#1B1917] p-3 transition hover:border-[#FF6B1A]"
                >
                  <input
                    type="checkbox"
                    checked={selectedRoleIds.includes(role.id)}
                    onChange={() => toggleRole(role.id)}
                    className="mt-1 accent-[#FF6B1A]"
                  />

                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {role.name}
                    </span>

                    {role.description && (
                      <span className="mt-1 block text-xs text-[#A8A29E]">
                        {role.description}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting || roles.length === 0}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#FF6B1A] px-4 py-2 text-sm font-semibold text-[#0E0D0C] transition hover:bg-[#FF8545] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {isSubmitting ? "Creating Invitation..." : "Create Invitation"}
        </button>
      </form>

      {invitationUrl && (
        <div className="mt-6 rounded-lg border border-[#FF6B1A]/40 bg-[#1B1917] p-4">
          <h4 className="font-semibold text-[#FF6B1A]">Invitation Created</h4>

          <p className="mt-2 text-sm text-[#A8A29E]">
            Share this link with the invited member. It expires on{" "}
            {new Date(expiresAt).toLocaleString()}.
          </p>

          <input
            type="text"
            readOnly
            value={invitationUrl}
            aria-label="Invitation link"
            className="mt-4 min-h-11 w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-3 py-2 text-xs text-[#E8E4DF]"
          />

          <button
            type="button"
            onClick={copyInvitationLink}
            className="mt-3 min-h-10 rounded-lg border border-[#FF6B1A] px-4 py-2 text-sm font-medium text-[#FF6B1A] transition hover:bg-[#FF6B1A]/10"
          >
            {copied ? "Copied!" : "Copy Invitation Link"}
          </button>
        </div>
      )}
    </section>
  );
}
