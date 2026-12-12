import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type AppConfig, readConfig } from "./config";

// The browser configuration: only the public URL and the publishable key.
export function getConfig(): AppConfig {
  return readConfig({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  });
}

// One Supabase client for the whole website. Signed-in students get their own session token
// from the login. The client never holds a secret key.
let client: SupabaseClient | undefined;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const config = getConfig();
    client = createClient(config.supabaseUrl, config.supabasePublishableKey);
  }
  return client;
}
