import { studentFromLogin } from "../_shared/auth.ts";
import { claudeCaller } from "../_shared/claude.ts";
import { databaseStore } from "../_shared/store.ts";
import { handleRecommend } from "./handler.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

Deno.serve((request) =>
  handleRecommend(request, {
    findStudentId: studentFromLogin(supabaseUrl, secretKeys),
    store: databaseStore(supabaseUrl, secretKeys),
    callModel: claudeCaller(Deno.env.get("ANTHROPIC_API_KEY")),
  })
);
