
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../../../../../utils/supabase/server";
export type AgentLifecycleAction =
  | "activate"
  | "suspend"
  | "reactivate"
  | "revoke";

export async function transitionAgentStatus(
  organizationId: string,
  agentId: string,
  action: AgentLifecycleAction,
) {
  // Validate the requested action before calling the database.
  const allowedActions: AgentLifecycleAction[] = [
    "activate",
    "suspend",
    "reactivate",
    "revoke",
  ];

  if (!allowedActions.includes(action)) {
    return {
      success: false,
      message: "Invalid lifecycle action.",
    };
  }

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

  // The database function performs the authoritative permission check.
  const { error } = await supabase.rpc("transition_agent_status", {
    p_agent_id: agentId,
    p_action: action,
  });

  if (error) {
    console.error("Agent lifecycle transition failed:", error);

    return {
      success: false,
      message: error.message,
    };
  }

  // Refresh the agent detail page with its updated database state.
  revalidatePath(
    `/organizations/${organizationId}/agents/${agentId}`,
  );

  revalidatePath(`/organizations/${organizationId}/agents`);

  return {
    success: true,
    message: `Agent successfully ${action === "revoke" ? "revoked" : action === "reactivate" ? "reactivated" : action === "activate" ? "activated" : "suspended"}.`,
  };
}


export async function saveAgentScopes(
  organizationId: string,
  agentId: string,
  scopeIds: string[],
) {
  if (!organizationId || !agentId) {
    return {
      success: false,
      message: "Organization and agent IDs are required.",
    };
  }

  if (!Array.isArray(scopeIds)) {
    return {
      success: false,
      message: "Invalid scope selection.",
    };
  }

  const supabase = await createClient();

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

  const { error } = await supabase.rpc("save_agent_scopes", {
    p_organization_id: organizationId,
    p_agent_id: agentId,
    p_scope_ids: scopeIds,
  });

  if (error) {
    console.error("Agent scope save failed:", error);

    return {
      success: false,
      message: error.message,
    };
  }

  revalidatePath(
    `/organizations/${organizationId}/agents/${agentId}`,
  );

  return {
    success: true,
    message: "Agent API scopes successfully saved.",
  };
}
