
"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { hasOrganizationPermission } from "@/lib/authorization";
import { createClient } from "@/utils/supabase/server";

type CreateCredentialResult = {
  credential_id: string;
  public_id: string;
  credential_status: string;
  credential_created_at: string;
  operation: "generated" | "rotated";
};

export async function generateAgentCredential(
  organizationId: string,
  agentId: string,
) {
  if (!organizationId || !agentId) {
    return {
      success: false,
      message: "Organization and agent IDs are required.",
    };
  }

  const supabase = await createClient();

  // Verify the authenticated user's session.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      message: "Your session has expired. Please sign in again.",
    };
  }

  // Verify the user has credential-management permission.
  const canManageCredentials = await hasOrganizationPermission(
    organizationId,
    "credentials.manage",
  );

  if (!canManageCredentials) {
    return {
      success: false,
      message: "You do not have permission to manage credentials.",
    };
  }

  // Verify the agent belongs to this organization and is active.
  const { data: agent, error: agentError } = await supabase
    .from("agents")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("id", agentId)
    .single();

  if (agentError || !agent) {
    return {
      success: false,
      message: "Agent not found.",
    };
  }

  if (agent.status !== "active") {
    return {
      success: false,
      message: "Credentials can only be issued to active agents.",
    };
  }

  // Generate cryptographically secure credential components.
  const publicId = randomBytes(18).toString("base64url");
  const secret = randomBytes(32).toString("base64url");

  // Store only the SHA-256 hash of the secret.
  const secretHash = createHash("sha256")
    .update(secret)
    .digest("hex");

  // The plaintext token is returned to the browser exactly once.
  const token = `ag_${publicId}.${secret}`;

  const { data, error } = await supabase.rpc(
    "create_agent_credential",
    {
      p_agent_id: agentId,
      p_public_id: publicId,
      p_secret_hash: secretHash,
    },
  );

  if (error) {
    console.error("Agent credential generation failed:", error);

    return {
      success: false,
      message: "Credential generation failed. Please try again.",
    };
  }

  const credential = (
    data as CreateCredentialResult[] | null
  )?.[0];

  if (!credential) {
    return {
      success: false,
      message: "The credential could not be created.",
    };
  }

  revalidatePath(
    `/organizations/${organizationId}/agents/${agentId}`,
  );

  return {
    success: true,
    message:
      credential.operation === "rotated"
        ? "Credential successfully rotated."
        : "Credential successfully generated.",
    token,
    credential: {
      id: credential.credential_id,
      publicId: credential.public_id,
      status: credential.credential_status,
      createdAt: credential.credential_created_at,
      operation: credential.operation,
    },
  };
}
export async function revokeAgentCredential(
  organizationId: string,
  agentId: string,
  credentialId: string,
) {
  if (!organizationId || !agentId || !credentialId) {
    return {
      success: false,
      message: "Organization, agent, and credential IDs are required.",
    };
  }

  const supabase = await createClient();

  // Verify the authenticated user's session.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      message: "Your session has expired. Please sign in again.",
    };
  }

  // Verify credential-management permission.
  const canManageCredentials = await hasOrganizationPermission(
    organizationId,
    "credentials.manage",
  );

  if (!canManageCredentials) {
    return {
      success: false,
      message: "You do not have permission to manage credentials.",
    };
  }

  const { data, error } = await supabase.rpc(
    "revoke_agent_credential",
    {
      p_agent_id: agentId,
      p_credential_id: credentialId,
    },
  );

  if (error) {
    console.error("Agent credential revocation failed:", error);

    return {
      success: false,
      message: "Credential revocation failed. Please try again.",
    };
  }

  if (data !== true) {
    return {
      success: false,
      message: "The credential could not be revoked.",
    };
  }

  revalidatePath(
    `/organizations/${organizationId}/agents/${agentId}`,
  );

  return {
    success: true,
    message: "Credential successfully revoked.",
  };
}