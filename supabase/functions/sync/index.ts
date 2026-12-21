import { claudeCaller } from "../_shared/claude.ts";
import { databaseEnrichStore, describeEnrichment, enrichAfterSync } from "./enrich.ts";
import { handleSync } from "./handler.ts";
import { databaseSaver } from "./store.ts";

type EdgeRuntime = { waitUntil(work: Promise<unknown>): void };

const environment = Deno.env.get("APP_ENV") ?? "unknown";
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
const apiKey = Deno.env.get("ANTHROPIC_API_KEY");

// Translations and logos, after the answer. Supabase keeps the function running until this is done.
function enrichInBackground() {
  const work = enrichAfterSync({
    store: databaseEnrichStore(supabaseUrl, secretKeys),
    callModel: apiKey ? claudeCaller(apiKey) : null,
    fetchFn: fetch,
    now: Date.now,
  })
    .then((report) => console.log(describeEnrichment(environment, report)))
    .catch((error) => console.error(`sync (${environment}) afterwards failed: ${error instanceof Error ? error.message : String(error)}`));
  (globalThis as { EdgeRuntime?: EdgeRuntime }).EdgeRuntime?.waitUntil(work);
}

Deno.serve((request) =>
  handleSync(request, {
    environment,
    syncSecret: Deno.env.get("SYNC_SECRET"),
    save: databaseSaver(supabaseUrl, secretKeys),
    afterSave: enrichInBackground,
  })
);
