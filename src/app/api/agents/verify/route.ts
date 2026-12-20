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

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return Response.json(
      { error: "Credential verification is unavailable." },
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
      "verify_agent_credential",
      {
        p_public_id: publicId,
        p_secret_hash: secretHash,
      },
    );

    if (error) {
      console.error("Agent credential verification RPC failed.");
      return Response.json(
        { error: "Credential verification is unavailable." },
        { status: 500, headers: responseHeaders },
      );
    }

    const verifiedAgent = data?.[0];

    if (!verifiedAgent) {
      return unauthorized();
    }

    if (
      !verifiedAgent.verified_agent_id ||
      !verifiedAgent.verified_organization_id
    ) {
      return Response.json(
        { error: "Too many verification attempts. Try again later." },
        { status: 429, headers: responseHeaders },
      );
    }

    return Response.json(
      {
        authenticated: true,
        agent: {
          id: verifiedAgent.verified_agent_id,
          organizationId: verifiedAgent.verified_organization_id,
        },
      },
      { status: 200, headers: responseHeaders },
    );
  } catch {
    console.error("Agent credential verification encountered an error.");

    return Response.json(
      { error: "Credential verification is unavailable." },
      { status: 500, headers: responseHeaders },
    );
  }
}