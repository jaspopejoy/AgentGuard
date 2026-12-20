
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type RouteContext = {
  params: Promise<{
    organizationId: string;
    requestId: string;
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
    const { organizationId, requestId } = await params;

    if (
      !uuidPattern.test(organizationId) ||
      !uuidPattern.test(requestId)
    ) {
      return NextResponse.json(
        { error: "Invalid organization or approval request ID." },
        { status: 400, headers: responseHeaders },
      );
    }

    // Step 2: Authenticate the human reviewer.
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

    // Step 3: Parse the request body.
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
    const { decision, decisionNote } = payload;

    if (
      decision !== "approved" &&
      decision !== "rejected"
    ) {
      return NextResponse.json(
        { error: "Decision must be approved or rejected." },
        { status: 400, headers: responseHeaders },
      );
    }

    if (
      decisionNote !== undefined &&
      decisionNote !== null &&
      (typeof decisionNote !== "string" ||
        decisionNote.length > 2000)
    ) {
      return NextResponse.json(
        { error: "Decision note must be 2000 characters or fewer." },
        { status: 400, headers: responseHeaders },
      );
    }

    // Confirm the request belongs to the organization in the URL.
const { data: approvalRequest, error: lookupError } =
  await supabase
    .from("agent_approval_requests")
    .select("organization_id")
    .eq("id", requestId)
    .eq("organization_id", organizationId)
    .maybeSingle();

if (lookupError || !approvalRequest) {
  return NextResponse.json(
    { error: "Approval request not found or access denied." },
    { status: 404, headers: responseHeaders },
  );
}

    // Step 4: Submit the decision through the protected database function.
    const { data, error } = await supabase.rpc(
      "review_agent_approval_request",
      {
        p_request_id: requestId,
        p_decision: decision,
        p_decision_note:
          typeof decisionNote === "string"
            ? decisionNote.trim() || null
            : null,
      },
    );

    if (error) {
      console.error("Approval review RPC failed:", error.message);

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
          ? "You do not have permission to review this approval request."
          : status === 404
            ? "Approval request not found."
            : status === 409
              ? "This approval request has already been reviewed."
              : status === 400
                ? "The approval decision is invalid."
                : "Unable to review the approval request.";

      return NextResponse.json(
        { error: message },
        { status, headers: responseHeaders },
      );
    }

    const result = Array.isArray(data) ? data[0] : null;

    if (
      !result?.request_id ||
      !result?.request_status ||
      !result?.reviewed_at
    ) {
      return NextResponse.json(
        { error: "The approval decision could not be confirmed." },
        { status: 500, headers: responseHeaders },
      );
    }
    return NextResponse.json(
      {
        requestId: result.request_id,
        status: result.request_status,
        reviewedAt: result.reviewed_at,
      },
      { status: 200, headers: responseHeaders },
    );
  } catch (error) {
    console.error("Approval review failed:", error);
    return NextResponse.json(
      { error: "Unable to review the approval request." },
      { status: 500, headers: responseHeaders },
    );
  }
}

