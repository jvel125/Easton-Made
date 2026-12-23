import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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
