"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

export default function CreateOrganizationForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setError("");
    setIsLoading(true);

    try {
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      if (!slug) {
        throw new Error("Please use a name containing letters or numbers.");
      }

      const supabase = createClient();

      const { error: createError } = await supabase.rpc("create_organization", {
        p_name: name.trim(),
        p_slug: slug,
      });

      if (createError) throw createError;

      setName("");
      setMessage("Organization created successfully!");

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create the organization.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label
          htmlFor="organizationName"
          className="mb-2 block text-sm font-medium"
        >
          Organization name
        </label>

        <input
          id="organizationName"
          type="text"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Enter organization name"
          className="w-full rounded-lg border border-[#49423C] bg-[#0E0D0C] px-4 py-3 text-sm outline-none transition focus:border-[#FF6B1A]"
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="text-sm text-green-400">
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={isLoading || !name.trim()}
        className="rounded-lg bg-[#FF6B1A] px-5 py-3 font-semibold text-[#0E0D0C] transition hover:bg-[#F59E0B] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? "Creating..." : "Create Organization"}
      </button>
    </form>
  );
}
