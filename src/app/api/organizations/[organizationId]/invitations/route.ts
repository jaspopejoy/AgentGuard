
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type RouteContext = {
  params: Promise<{
    organizationId: string;
  }>;
};

export async function POST(
  request: Request,
  { params }: RouteContext,
) {
  try {
    // Step 1: Validate the organization ID.
    const { organizationId } = await params;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(organizationId)) {
      return NextResponse.json(
        { error: "Invalid organization ID." },
        { status: 400 },
      );
    }

    // Step 2: Verify the authenticated user.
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

    // Step 3: Parse and validate the request body.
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
        { error: "A valid email and at least one role are required." },
        { status: 400 },
      );
    }

    // Step 4: Validate the application URL.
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

    // Step 5: Generate a secure invitation token.
    const rawToken = randomBytes(32).toString("hex");

    const tokenHash = createHash("sha256")
      .update(rawToken)
      .digest("hex");

    // Step 6: Create the invitation through the protected database function.
    const { data, error } = await supabase.rpc(
      "create_organization_invitation",
      {
        p_organization_id: organizationId,
        p_email: email,
        p_role_ids: roleIds,
        p_token_hash: tokenHash,
      },
    );

if (error) {
  console.error("Invitation creation failed:", error.message);

  const status = error.message.includes(
    "You do not have permission",
  )
    ? 403
    : error.message.includes(
          "already has an organization membership",
        )
      ? 409
      : 500;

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

    // Step 7: Build the shareable invitation URL.
    const invitationUrl = new URL(
      "/invitations/consume",
      parsedAppUrl.origin,
    );

    invitationUrl.searchParams.set("token", rawToken);

    return NextResponse.json(
      {
        invitation: {
          id: invitation.invitation_id,
          expiresAt: invitation.expires_at,
        },
        invitationUrl: invitationUrl.toString(),
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Unexpected invitation error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
