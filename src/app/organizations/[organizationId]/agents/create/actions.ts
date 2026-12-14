"use server"

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

export type CreateAgentState = {
  error?: string;
};

export async function createAgentAction(
  organizationId: string,
  _previousState: CreateAgentState,
  formData: FormData,
): Promise<CreateAgentState> {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizationId)) {
    return { error: "Invalid organization." };
  }

  if (!name || name.length > 100) {
    return {
      error: "Agent name is required and must be 100 characters or fewer.",
    };
  }

  if (description.length > 500) {
    return {
      error: "Description must be 500 characters or fewer.",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Your session has expired. Please sign in again." };
  }

  const canCreateAgents = await hasOrganizationPermission(
    organizationId,
    "agents.create",
  );

  if (!canCreateAgents) {
    return {
      error: "You don't have permission to create agents in this organization.",
    };
  }

  const { error: insertError } = await supabase
    .from("agents")
    .insert({
      organization_id: organizationId,
      name,
      description: description || null,
      created_by: user.id,
    });

  if (insertError) {
    if (insertError.code === "23505") {
      return {
        error: "An agent with this name already exists in this organization.",
      };
    }

    console.error("Agent registration failed:", insertError);

    return {
      error: "Unable to register this agent. Please try again.",
    };
  }

  revalidatePath(`/organizations/${organizationId}/agents`);
  redirect(`/organizations/${organizationId}/agents`);
}