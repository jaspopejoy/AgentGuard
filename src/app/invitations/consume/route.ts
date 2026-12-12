
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const token = requestUrl.searchParams.get("token");

  // Step 1: Validate the invitation token.
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    const response = NextResponse.redirect(
      new URL("/invitations/accept?error=invalid", requestUrl.origin),
    );

    response.cookies.set("agentguard_invitation_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/invitations",
      maxAge: 0,
    });

    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");

    return response;
  }

  // Step 2: Redirect to the clean acceptance page.
  const response = NextResponse.redirect(
    new URL("/invitations/accept", requestUrl.origin),
  );

  // Step 3: Store the token in a short-lived, protected cookie.
  response.cookies.set("agentguard_invitation_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/invitations",
    maxAge: 60 * 60 * 24 * 7,
  });

  // Step 4: Prevent caching and referrer leakage.
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");

  return response;
}
