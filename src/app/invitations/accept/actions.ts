
"use server";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

export async function acceptInvitation() {
  // Step 1: Retrieve the invitation token from the protected cookie.
  const cookieStore = await cookies();
  const token = cookieStore.get("agentguard_invitation_token")?.value;

  const clearInvitationCookie = () => {
    cookieStore.set("agentguard_invitation_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/invitations",
      maxAge: 0,
    });
  };

  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    clearInvitationCookie();
    redirect("/invitations/accept?error=invalid");
  }

  // Step 2: Verify the authenticated user.
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(
      `/?next=${encodeURIComponent("/invitations/accept")}`,
    );
  }

  // Step 3: Hash the token.
  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  // Step 4: Accept the invitation through Supabase.
  const { data, error } = await supabase.rpc(
    "accept_organization_invitation",
    {
      p_token_hash: tokenHash,
    },
  );

  if (error) {
    console.error("Invitation acceptance failed:", error.message);
    clearInvitationCookie();
    redirect("/invitations/accept?error=acceptance_failed");
  }

  const invitation = Array.isArray(data) ? data[0] : null;

  if (!invitation?.organization_id) {
    clearInvitationCookie();
    redirect("/invitations/accept?error=acceptance_failed");
  }

  // Step 5: Clear the token and redirect to the organization.
  clearInvitationCookie();
  redirect(`/organizations/${invitation.organization_id}`);
}
