import type { SupabaseClient } from "@supabase/supabase-js";

// Version one has a single user. The MCP and cron routes use the service role, so they
// resolve the owner from the settings row (created automatically for each new user).
export async function getOwnerId(admin: SupabaseClient): Promise<string> {
  const { data, error } = await admin.from("settings").select("user_id").order("created_at").limit(1).maybeSingle();
  if (error) throw new Error(`Could not look up the owner: ${error.message}`);
  if (!data) throw new Error("No owner found. Create the owner user in Supabase Auth first.");
  return data.user_id as string;
}
