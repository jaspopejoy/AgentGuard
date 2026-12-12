import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { acceptInvitation } from "./actions";

type AcceptInvitationPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function AcceptInvitationPage({
  searchParams,
}: AcceptInvitationPageProps) {
  const { error } = await searchParams;

  // Step 1: Retrieve and validate the invitation token.
  const cookieStore = await cookies();
  const token = cookieStore.get("agentguard_invitation_token")?.value;

  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] px-6 py-12 text-[#E8E4DF]">
        <section className="w-full max-w-md rounded-2xl border border-[#38332F] bg-[#1B1917] p-8 shadow-xl">
          <h1 className="mb-3 text-2xl font-semibold">
            Invitation unavailable
          </h1>

          <p role="alert" className="text-sm leading-6 text-[#A8A29E]">
            {error === "acceptance_failed"
              ? "We couldn't accept this invitation. It may have expired, already been used, or may not belong to your account."
              : "This invitation link is missing a valid token or has expired. Please contact the person who invited you."}
          </p>
        </section>
      </main>
    );
  }
  // Step 2: Verify the authenticated user.
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/?next=${encodeURIComponent("/invitations/accept")}`);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] px-6 py-12 text-[#E8E4DF]">
      <section className="w-full max-w-md rounded-2xl border border-[#38332F] bg-[#1B1917] p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="text-3xl font-bold tracking-tight">
            <span className="text-[#FF6B1A]">Agent</span>
            <span>Guard</span>
          </div>

          <p className="mt-3 text-sm text-[#A8A29E]">Organization invitation</p>
        </div>

        <h1 className="mb-3 text-2xl font-semibold">You&apos;re invited!</h1>

        <p className="mb-6 text-sm leading-6 text-[#A8A29E]">
          You&apos;ve been invited to join an AgentGuard organization. Accept
          the invitation to activate your membership and access your assigned
          permissions.
        </p>

        {error === "acceptance_failed" && (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300"
          >
            We couldn&apos;t accept this invitation. It may have expired,
            already been used, or may not belong to your account.
          </p>
        )}

        <form action={acceptInvitation}>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#FF6B1A] px-4 py-3 font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B]"
          >
            Accept Invitation
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#78716C]">
          Powered by Codyza
        </p>
      </section>
    </main>
  );
}
