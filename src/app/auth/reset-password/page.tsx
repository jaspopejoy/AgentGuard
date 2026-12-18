"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useEffect, useState, type SyntheticEvent } from "react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(() => {
    if (typeof window === "undefined") return "";

    const params = new URLSearchParams(window.location.search);

    return params.get("error") === "invalid_or_expired_link"
      ? "This password reset link is invalid or expired. Please request a new one."
      : "";
  });

  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      const supabase = createClient();
      const { data, error } = await supabase.auth.getClaims();

      if (!isMounted) return;

      const amr = data?.claims?.amr;

      const isRecoverySession =
        Array.isArray(amr) &&
        amr.some(
          (method) =>
            typeof method !== "string" && method.method === "recovery",
        );

      setHasSession(!error && isRecoverySession);
      setIsCheckingSession(false);
    }

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    if (password.length < 8) {
      setError("Your password must be at least 8 characters long.");
      return;
    }

    setIsLoading(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        throw error;
      }

      setMessage("Your password has been updated successfully.");

      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 2000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your password. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  if (isCheckingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] text-[#E8E4DF]">
        <p className="text-sm text-[#A8A29E]">Verifying your session...</p>
      </main>
    );
  }

  if (!hasSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] px-6 text-[#E8E4DF]">
        <section className="w-full max-w-md text-center">
          <h1 className="mb-3 text-2xl font-semibold">
            Password reset unavailable
          </h1>

          <p className="mb-6 text-sm text-[#A8A29E]">
            Your password reset link is invalid or expired. Please request a new
            one.
          </p>

          <Link
            href="/auth/forgot-password"
            className="font-semibold text-[#FF6B1A] hover:text-[#F59E0B]"
          >
            Request a new reset link
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] px-6 py-12 text-[#E8E4DF]">
      <section className="w-full max-w-md">
        <div className="mb-10 text-center">
          <div className="mb-4 text-4xl font-bold tracking-tight">
            <span className="text-[#FF6B1A]">Agent</span>
            <span className="text-[#E8E4DF]">Guard</span>
          </div>

          <p className="text-sm text-[#A8A29E]">
            AI Agent Permission &amp; Monitoring Platform
          </p>
        </div>

        <div className="rounded-2xl border border-[#38332F] bg-[#1B1917] p-8 shadow-xl">
          <h1 className="mb-2 text-2xl font-semibold">Choose a new password</h1>

          <p className="mb-8 text-sm text-[#A8A29E]">
            Enter and confirm your new account password below.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                New password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                placeholder="Enter your new password"
              />
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-2 block text-sm font-medium"
              >
                Confirm new password
              </label>

              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                placeholder="Confirm your new password"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300"
              >
                {error}
              </p>
            )}

            {message && (
              <p
                role="status"
                className="rounded-lg border border-green-900 bg-green-950/40 p-3 text-sm text-green-300"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-[#FF6B1A] px-4 py-3 font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? "Updating..." : "Update Password"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#38332F] pt-6 text-center text-sm">
            <Link
              href="/"
              className="font-semibold text-[#FF6B1A] hover:text-[#F59E0B]"
            >
              Back to Sign In
            </Link>
          </div>
        </div>

        <footer className="mt-8 text-center text-xs text-[#78716C]">
          Powered by Codyza
        </footer>
      </section>
    </main>
  );
}
