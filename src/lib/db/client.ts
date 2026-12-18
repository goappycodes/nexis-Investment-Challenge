import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function supabaseEnabled() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

let client: SupabaseClient | null = null;

/** Server-only Supabase client (secret key). Never import from client code. */
export function db() {
  if (!supabaseEnabled()) throw new Error("Supabase is not configured.");
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
