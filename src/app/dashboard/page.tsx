import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/");
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .maybeSingle();

  const firstName =
    profile?.first_name || user.user_metadata?.first_name || "there";

  return (
    <main className="min-h-screen bg-[#0E0D0C] p-8 text-[#E8E4DF]">
      <h1 className="text-3xl font-bold">AgentGuard Dashboard</h1>

      <p className="mt-4 text-[#A8A29E]">Welcome, {firstName}!</p>
    </main>
  );
}
