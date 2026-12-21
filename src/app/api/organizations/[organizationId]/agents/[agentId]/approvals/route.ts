
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { hasOrganizationPermission } from "@/lib/authorization";

type RouteContext = {
  params: Promise<{
    organizationId: string;
    agentId: string;
  }>;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: RouteContext,
) {
  const responseHeaders = {
    "Cache-Control": "no-store",
  };

  try {
    // Step 1: Validate route parameters.
    const { organizationId, agentId } = await params;

    if (
      !uuidPattern.test(organizationId) ||
      !uuidPattern.test(agentId)
    ) {
      return NextResponse.json(
        { error: "Invalid organization or agent ID." },
        { status: 400, headers: responseHeaders },
      );
    }

    // Step 2: Authenticate the human user.
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: responseHeaders },
      );
    }

    // Step 3: Check organization submission permission.
    const canSubmit = await hasOrganizationPermission(
      organizationId,
      "approvals.submit",
    );

    if (!canSubmit) {
      return NextResponse.json(
        { error: "You do not have permission to submit approval requests." },
        { status: 403, headers: responseHeaders },
      );
    }

    // Step 4: Parse and validate the request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400, headers: responseHeaders },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400, headers: responseHeaders },
      );
    }

    const payload = body as Record<string, unknown>;
    const { operation, description, details } = payload;

    if (
      typeof operation !== "string" ||
      operation.trim().length === 0 ||
      operation.trim().length > 100
    ) {
      return NextResponse.json(
        { error: "Operation must contain between 1 and 100 characters." },
        { status: 400, headers: responseHeaders },
      );
    }

    if (
      typeof description !== "string" ||
      description.trim().length === 0 ||
      description.trim().length > 2000
    ) {
      return NextResponse.json(
        { error: "Description must contain between 1 and 2000 characters." },
        { status: 400, headers: responseHeaders },
      );
    }

    const requestDetails = details === undefined ? {} : details;

    if (
      typeof requestDetails !== "object" ||
      requestDetails === null ||
      Array.isArray(requestDetails)
    ) {
      return NextResponse.json(
        { error: "Details must be a JSON object." },
        { status: 400, headers: responseHeaders },
      );
    }

    if (
      new TextEncoder().encode(JSON.stringify(requestDetails)).length >
      16384
    ) {
      return NextResponse.json(
        { error: "Details must be 16 KB or smaller." },
        { status: 400, headers: responseHeaders },
      );
    }

    // Step 5: Submit through the protected database function.
    const { data, error } = await supabase.rpc(
      "submit_user_approval_request",
      {
        p_organization_id: organizationId,
        p_agent_id: agentId,
        p_operation: operation.trim(),
        p_description: description.trim(),
        p_details: requestDetails,
      },
    );

    if (error) {
      console.error("Approval submission RPC failed:", error.message);

      const status =
        error.code === "42501"
          ? 403
          : error.code === "P0002"
            ? 404
            : error.code === "55000"
              ? 409
              : error.code === "22023"
                ? 400
                : 500;

      const message =
        status === 403
          ? "You do not have permission to submit this approval request."
          : status === 404
            ? "Agent not found."
            : status === 409
              ? "The agent must be active to receive an approval request."
              : status === 400
                ? "The approval request contains invalid information."
                : "Unable to submit the approval request.";

      return NextResponse.json(
        { error: message },
        { status, headers: responseHeaders },
      );
    }

    const result = Array.isArray(data) ? data[0] : null;

    if (!result?.request_id || !result?.request_status) {
      return NextResponse.json(
        { error: "The approval request could not be confirmed." },
        { status: 500, headers: responseHeaders },
      );
    }

    return NextResponse.json(
      {
        requestId: result.request_id,
        status: result.request_status,
      },
      { status: 201, headers: responseHeaders },
    );
  } catch (error) {
    console.error("Approval submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit the approval request." },
      { status: 500, headers: responseHeaders },
    );
  }
}
