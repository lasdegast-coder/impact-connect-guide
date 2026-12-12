import { studentFromLogin } from "../_shared/auth.ts";
import { databaseStore } from "../_shared/store.ts";
import { formDelivery } from "./deliver.ts";
import { handleTalkRequest } from "./handler.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

Deno.serve((request) =>
  handleTalkRequest(request, {
    environment: Deno.env.get("APP_ENV"),
    findStudentId: studentFromLogin(supabaseUrl, secretKeys),
    store: databaseStore(supabaseUrl, secretKeys),
    // The address of the team's conversation-request form. See deliver.ts (still a stub).
    deliver: formDelivery(Deno.env.get("TALK_REQUEST_URL")),
  })
);
