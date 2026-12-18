"use client";

import { useState, type SyntheticEvent } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");
    setIsLoading(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth/reset-password")}`,
      });

      if (error) {
        throw error;
      }

      setMessage(
        "If an account exists for that email, you'll receive a password reset link.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process your request. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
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
          <h1 className="mb-2 text-2xl font-semibold">Reset your password</h1>

          <p className="mb-8 text-sm text-[#A8A29E]">
            Enter your account email and we&apos;ll send you a password reset
            link.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-medium">
                Email address
              </label>

              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                placeholder="you@example.com"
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
              {isLoading ? "Sending..." : "Send Reset Link"}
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
