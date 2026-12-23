import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public by design (safe to ship in the browser). Security is enforced by
// row level security in Supabase. Env vars, if set in Vercel, override these.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://czofkrfihddbecfykbmg.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_TdUshC7O9_U6_VZ8KVOzZQ_yGAL3w-y";

export const isConfigured = Boolean(url && key);

let browserClient: SupabaseClient | null = null;

/** Client for the browser (keeps the admin login session). */
export function getBrowserClient(): SupabaseClient | null {
  if (!isConfigured) return null;
  if (!browserClient) browserClient = createClient(url!, key!);
  return browserClient;
}

/** Stateless client for server rendering of the public page. */
export function getServerClient(): SupabaseClient | null {
  if (!isConfigured) return null;
  return createClient(url!, key!, { auth: { persistSession: false } });
}
