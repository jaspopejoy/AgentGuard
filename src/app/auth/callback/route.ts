
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);

  const code = searchParams.get("code");
  const next = searchParams.get("next");

  // Validate the post-authentication destination.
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
      // Keep the default destination.
    }
  }

  // Exchange the authentication code.
  if (code) {
    const supabase = await createClient();

    const { error } =
      await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(destination);
    }

    // Log the error without exposing authentication tokens.
    console.error("Supabase auth callback failed:", error.message);
  }

  // Send password recovery failures back to the reset page.
  if (destination.pathname === "/auth/reset-password") {
    const recoveryError = new URL(destination);
    recoveryError.searchParams.set("error", "invalid_or_expired_link");

    return NextResponse.redirect(recoveryError);
  }

  // Other authentication failures return to sign-in.
  return NextResponse.redirect(
    new URL("/?error=auth_callback_failed", origin),
  );
}
