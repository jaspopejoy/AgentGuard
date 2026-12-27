"use client";

import Image from "next/image";
import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import Link from "next/link";

type AuthMode = "sign-in" | "sign-up";

function getSafeNextPath(value: string | null, origin: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return "/dashboard";
  }

  try {
    const destination = new URL(value, origin);

    if (destination.origin === origin) {
      return destination.pathname + destination.search + destination.hash;
    }
  } catch {
    // Use the default destination for invalid URLs.
  }

  return "/dashboard";
}

export default function Home() {
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");
    setIsLoading(true);

    const nextPath = getSafeNextPath(
      new URLSearchParams(window.location.search).get("next"),
      window.location.origin,
    );

    try {
      const supabase = createClient();

      if (mode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });

        if (error) throw error;

        if (data.session) {
          router.push(nextPath);
          router.refresh();
          return;
        }

        setMessage(
          "Account created! Check your email for a confirmation link.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        router.push(nextPath);
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected authentication error occurred.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0E0D0C] px-6 py-12 text-[#E8E4DF]">
      <section className="w-full max-w-md">
        <div className="mb-10 text-center">
          <Image
            src="/centrava-logo.png"
            alt="Centrava emblem"
            width={88}
            height={88}
            priority
            className="mx-auto mb-4 h-22 w-22 object-contain"
          />

          <div className="mb-3 text-4xl font-bold tracking-tight text-[#E8E4DF]">
            CENTRAVA
          </div>

          <p className="text-sm font-medium tracking-wide text-[#FF6B1A]">
            Manage. Secure. Orchestrate.
          </p>
          <p className="mt-2 text-sm text-[#A8A29E]">
            Your AI Agent Command Center
          </p>
        </div>

        <div className="rounded-2xl border border-[#38332F] bg-[#1B1917] p-8 shadow-xl">
          <h1 className="mb-2 text-2xl font-semibold">
            {mode === "sign-in" ? "Welcome back" : "Create your account"}
          </h1>

          <p className="mb-8 text-sm text-[#A8A29E]">
            {mode === "sign-in"
              ? "Sign in to access your Centrava workspace."
              : "Get started with secure AI agent governance."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {mode === "sign-up" && (
              <>
                <div>
                  <label
                    htmlFor="firstName"
                    className="mb-2 block text-sm font-medium"
                  >
                    First name
                  </label>

                  <input
                    id="firstName"
                    type="text"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                    placeholder="First name"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lastName"
                    className="mb-2 block text-sm font-medium"
                  >
                    Last name
                  </label>

                  <input
                    id="lastName"
                    type="text"
                    autoComplete="family-name"
                    required
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                    placeholder="Last name"
                  />
                </div>
              </>
            )}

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

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete={
                  mode === "sign-in" ? "current-password" : "new-password"
                }
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
                placeholder="Enter your password"
              />
            </div>

            {mode === "sign-in" && (
              <div className="text-right">
                <Link
                  href="/auth/forgot-password"
                  className="text-sm font-medium text-[#FF6B1A] transition hover:text-[#F59E0B]"
                >
                  Forgot password?
                </Link>
              </div>
            )}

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
              {isLoading
                ? "Please wait..."
                : mode === "sign-in"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#38332F] pt-6 text-center text-sm text-[#A8A29E]">
            {mode === "sign-in"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                setError("");
                setMessage("");
              }}
              className="ml-2 font-semibold text-[#FF6B1A] hover:text-[#F59E0B]"
            >
              {mode === "sign-in" ? "Sign Up" : "Sign In"}
            </button>
          </div>
        </div>

        <footer className="mt-8 text-center text-xs text-[#78716C]">
          Powered by Codyza
        </footer>
      </section>
    </main>
  );
}
