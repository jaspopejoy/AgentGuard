
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type RouteContext = {
  params: Promise<{
    organizationId: string;
  }>;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const noStoreHeaders = {
  "Cache-Control": "no-store",
};

function validateOrganizationId(organizationId: string) {
  return uuidPattern.test(organizationId);
}

function getInvitationUrl(rawToken: string) {
  const appUrl = process.env.APP_URL;

  if (!appUrl) {
    throw new Error("APP_URL is not configured.");
  }

  const parsedAppUrl = new URL(appUrl);

  if (
    !["http:", "https:"].includes(parsedAppUrl.protocol) ||
    parsedAppUrl.username ||
    parsedAppUrl.password ||
    (process.env.NODE_ENV === "production" &&
      parsedAppUrl.protocol !== "https:")
  ) {
  throw new Error(
    "APP_URL must be a valid, trusted application URL.",
  );
  }

  const invitationUrl = new URL(
    "/invitations/consume",
    parsedAppUrl.origin,
  );

  invitationUrl.searchParams.set("token", rawToken);

  return invitationUrl.toString();
}

function generateToken() {
  const rawToken = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  return { rawToken, tokenHash };
}

function getErrorStatus(message: string) {
    if (message.includes("Authentication required")) {
    return 401;
  }
  if (
    message.includes("You do not have permission") ||
    message.includes("You cannot grant permissions") ||
    message.includes("The original inviter no longer has permission") ||
    message.includes("The original inviter can no longer delegate")
  ) {
    return 403;
  }

  if (
    message.includes("One or more requested roles are invalid") ||
    message.includes("The Owner role cannot be assigned through invitations") ||
    message.includes("A valid email address is required") ||
    message.includes("At least one valid role is required") ||
    message.includes("Duplicate role assignments are not allowed")
  ) {
    return 400;
  }

  if (
    message.includes("already has an organization membership")
  ) {
    return 409;
  }

  if (
    message.includes("no longer pending") ||
    message.includes("expired") ||
    message.includes("could not be")
  ) {
    return 409;
  }

  if (
    message.includes("not found") ||
    message.includes("Invalid or unavailable invitation")
  ) {
    return 404;
  }

  return 500;
}

// =============================================
// GET: List Organization Invitations
// =============================================

export async function GET(
  _request: Request,
  { params }: RouteContext,
) {
  try {
    const { organizationId } = await params;

    if (!validateOrganizationId(organizationId)) {
      return NextResponse.json(
        { error: "Invalid organization ID." },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const { data, error } = await supabase.rpc(
      "list_organization_invitations",
      {
        p_organization_id: organizationId,
      },
    );

    if (error) {
      console.error("Invitation listing failed:", error.message);

      const status = getErrorStatus(error.message);

      return NextResponse.json(
        {
          error:
            status === 403
              ? "You do not have permission to view organization invitations."
              : "Unable to retrieve organization invitations.",
        },
        { status, headers: noStoreHeaders },
      );
    }

    return NextResponse.json(
      { invitations: data ?? [] },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    console.error("Unexpected invitation listing error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}

// =============================================
// POST: Create Organization Invitation
// =============================================

export async function POST(
  request: Request,
  { params }: RouteContext,
) {
  try {
    const { organizationId } = await params;

    if (!validateOrganizationId(organizationId)) {
      return NextResponse.json(
        { error: "Invalid organization ID." },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 },
      );
    }

    const requestBody = body as Record<string, unknown>;

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    const roleIds = requestBody.roleIds;

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      !Array.isArray(roleIds) ||
      roleIds.length === 0 ||
      !roleIds.every(
        (id) => typeof id === "string" && uuidPattern.test(id),
      ) ||
      new Set(roleIds).size !== roleIds.length
    ) {
      return NextResponse.json(
        {
          error:
            "A valid email and at least one role are required.",
        },
        { status: 400 },
      );
    }

    const { rawToken, tokenHash } = generateToken();
    const invitationUrl = getInvitationUrl(rawToken);

    const { data, error } = await supabase.rpc(
      "create_organization_invitation",      {
            p_organization_id: organizationId,
            p_email: email,
            p_role_ids: roleIds,
            p_token_hash: tokenHash,
          },
        );



    if (error) {
      console.error("Invitation creation failed:", error.message);

      const status = getErrorStatus(error.message);

      const message =
        status === 403
          ? "You do not have permission to invite organization members."
          : status === 409
            ? "This user is already a member of the organization."
            : "Unable to create the invitation.";

      return NextResponse.json(
        { error: message },
        { status },
      );
    }

    const invitation = Array.isArray(data) ? data[0] : null;

    if (!invitation?.invitation_id || !invitation?.expires_at) {
      return NextResponse.json(
        { error: "The invitation could not be confirmed." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        invitation: {
          id: invitation.invitation_id,
          expiresAt: invitation.expires_at,
        },
        invitationUrl,
      },
      {
        status: 201,
        headers: noStoreHeaders,
      },
    );
  } catch (error) {
    console.error("Unexpected invitation creation error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}

// =============================================
// PATCH: Resend Organization Invitation
// =============================================

export async function PATCH(
  request: Request,
  { params }: RouteContext,
) {
  try {
    const { organizationId } = await params;

    if (!validateOrganizationId(organizationId)) {
      return NextResponse.json(
        { error: "Invalid organization ID." },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 },
      );
    }

    const invitationId = (body as Record<string, unknown>)
      .invitationId;

    if (
      typeof invitationId !== "string" ||
      !uuidPattern.test(invitationId)
    ) {
      return NextResponse.json(
        { error: "A valid invitation ID is required." },
        { status: 400 },
      );
    }

    const { rawToken, tokenHash } = generateToken();
    const invitationUrl = getInvitationUrl(rawToken);

    const { data, error } = await supabase.rpc(
      "resend_organization_invitation",
      {
        p_organization_id: organizationId,
        p_invitation_id: invitationId,
        p_token_hash: tokenHash,
      },
    );

    if (error) {
      console.error("Invitation resend failed:", error.message);

      const status = getErrorStatus(error.message);

      return NextResponse.json(
        {
          error:
            status === 403
              ? "You do not have permission to resend invitations."
              : status === 409
                ? "This invitation can no longer be resent."
                : status === 404
                  ? "Invitation not found."
                  : "Unable to resend the invitation.",
        },
        { status, headers: noStoreHeaders },
      );
    }

    const invitation = Array.isArray(data) ? data[0] : null;

    if (!invitation?.invitation_id || !invitation?.expires_at) {
      return NextResponse.json(
        { error: "The invitation could not be confirmed." },
        { status: 500, headers: noStoreHeaders },
      );
    }

    return NextResponse.json(
      {
        invitation: {
          id: invitation.invitation_id,
          expiresAt: invitation.expires_at,
        },
        invitationUrl,
      },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    console.error("Unexpected invitation resend error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}

// =============================================
// DELETE: Revoke Organization Invitation
// =============================================

export async function DELETE(
  request: Request,
  { params }: RouteContext,
) {
  try {
    const { organizationId } = await params;

    if (!validateOrganizationId(organizationId)) {
      return NextResponse.json(
        { error: "Invalid organization ID." },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 },
      );
    }

    const invitationId = (body as Record<string, unknown>)
      .invitationId;

    if (
      typeof invitationId !== "string" ||
      !uuidPattern.test(invitationId)
    ) {
      return NextResponse.json(
        { error: "A valid invitation ID is required." },
        { status: 400 },
      );
    }

    const { error } = await supabase.rpc(
      "revoke_organization_invitation",
      {
        p_organization_id: organizationId,
        p_invitation_id: invitationId,
      },
    );

    if (error) {
      console.error("Invitation revocation failed:", error.message);

      const status = getErrorStatus(error.message);

      return NextResponse.json(
        {
          error:
            status === 403
              ? "You do not have permission to revoke invitations."
              : status === 409
                ? "This invitation can no longer be revoked."
                : status === 404
                  ? "Invitation not found."
                  : "Unable to revoke the invitation.",
        },
        { status, headers: noStoreHeaders },
      );
    }

    return NextResponse.json(
      { success: true },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    console.error("Unexpected invitation revocation error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500, headers: noStoreHeaders },
    );
  }
}
