// Finds out which student sent a request. The website sends the student's login token in the
// Authorization header; Supabase Auth tells us whose token it is. A missing, expired or made-up
// token gives null.

import { readSecretKey } from "../sync/store.ts";

export type FindStudentId = (request: Request) => Promise<string | null>;

export function studentFromLogin(
  supabaseUrl: string | undefined,
  secretKeys: string | undefined,
  fetchFn: typeof fetch = fetch,
): FindStudentId {
  return async (request) => {
    if (!supabaseUrl) throw new Error("SUPABASE_URL is missing.");
    const header = request.headers.get("Authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
    if (token === "") return null;
    const response = await fetchFn(`${supabaseUrl}/auth/v1/user`, {
      headers: { "apikey": readSecretKey(secretKeys), "Authorization": `Bearer ${token}` },
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const user = await response.json().catch(() => null);
    return typeof user?.id === "string" && user.id !== "" ? user.id : null;
  };
}
