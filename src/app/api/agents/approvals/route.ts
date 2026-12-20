
import { createHash } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const responseHeaders = {
  "Cache-Control": "no-store",
};

function unauthorized() {
  return Response.json(
    { error: "Invalid or inactive agent credential." },
    { status: 401, headers: responseHeaders },
  );
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");

  if (!authorization || authorization.length > 256) {
    return unauthorized();
  }

  const bearerMatch = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!bearerMatch) {
    return unauthorized();
  }

  const tokenMatch = bearerMatch[1].match(
    /^ag_([A-Za-z0-9_-]{8,64})\.([A-Za-z0-9_-]{32,64})$/,
  );

  if (!tokenMatch) {
    return unauthorized();
  }

  const [, publicId, secret] = tokenMatch;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must contain valid JSON." },
      { status: 400, headers: responseHeaders },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body)
  ) {
    return Response.json(
      { error: "Request body must be a JSON object." },
      { status: 400, headers: responseHeaders },
    );
  }

  const payload = body as Record<string, unknown>;

  const { operation, description, details } = payload;

  if (
    typeof operation !== "string" ||
    operation.trim().length === 0 ||
    operation.length > 100 ||
    typeof description !== "string" ||
    description.trim().length === 0 ||
    description.length > 2000 ||
    (details !== undefined &&
      (typeof details !== "object" ||
        details === null ||
        Array.isArray(details)))
  ) {
    return Response.json(
      { error: "Invalid approval request. Check operation, description, and details." },
      { status: 400, headers: responseHeaders },
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return Response.json(
      { error: "Approval submission is unavailable." },
      { status: 500, headers: responseHeaders },
    );
  }

  const secretHash = createHash("sha256")
    .update(secret, "utf8")
    .digest("hex");

  try {
    const supabase = createSupabaseClient(
      supabaseUrl,
      supabasePublishableKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );

    const { data, error } = await supabase.rpc(
      "submit_agent_approval_request",
      {
        p_public_id: publicId,
        p_secret_hash: secretHash,
        p_operation: operation.trim(),
        p_description: description.trim(),
        p_details: details ?? {},
      },
    );

    if (error) {
      console.error("Agent approval submission RPC failed.");

      return Response.json(
        { error: "Approval submission is unavailable." },
        { status: 500, headers: responseHeaders },
      );
    }

    const result = data?.[0];

    if (!result) {
      return unauthorized();
    }

    switch (result.request_status) {
      case "pending":
        return Response.json(
          {
            requestId: result.request_id,
            status: result.request_status,
          },
          { status: 202, headers: responseHeaders },
        );

      case "rate_limited":
        return Response.json(
          { error: "Too many approval submissions. Try again later." },
          { status: 429, headers: responseHeaders },
        );

      case "scope_required":
        return Response.json(
          { error: "The agent does not have permission to request approval." },
          { status: 403, headers: responseHeaders },
        );

      case "invalid_request":
        return Response.json(
          { error: "The approval request is invalid." },
          { status: 400, headers: responseHeaders },
        );

      case "invalid_credential":
      default:
        return unauthorized();
    }
  } catch {
    console.error("Agent approval submission encountered an error.");

    return Response.json(
      { error: "Approval submission is unavailable." },
      { status: 500, headers: responseHeaders },
    );
  }
}