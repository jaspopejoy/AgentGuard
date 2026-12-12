
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);

  const code = searchParams.get("code");
  const next = searchParams.get("next");

  // Step 1: Validate the post-authentication destination.
  let destination = new URL("/dashboard", origin);

  if (
    next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes("\\")
  ) {
    try {
      const requestedDestination = new URL(next, origin);

      if (requestedDestination.origin === origin) {
        destination = requestedDestination;
      }
    } catch {
      // Keep the default dashboard destination.
    }
  }

  // Step 2: Exchange the authentication code.
  if (code) {
    const supabase = await createClient();

    const { error } =
      await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(destination);
    }
  }

  // Step 3: Return to the authentication page on failure.
  return NextResponse.redirect(
    new URL("/?error=auth_callback_failed", origin),
  );
}
