import { assertEquals } from "jsr:@std/assert@1";
import { studentFromLogin } from "./auth.ts";

function authServer(status: number, user: unknown) {
  const calls: { url: string; headers: Headers }[] = [];
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: new Headers(init?.headers) });
    return Promise.resolve(Response.json(user, { status }));
  }) as typeof fetch;
  return { calls, find: studentFromLogin("https://example.supabase.co", '{"default": "sb_secret_test"}', fetchFn) };
}

const withToken = (token?: string) =>
  new Request("http://localhost/chat", { headers: token ? { Authorization: `Bearer ${token}` } : {} });

Deno.test("a valid login token gives the student's id", async () => {
  const { calls, find } = authServer(200, { id: "00000000-0000-4000-8000-00000000000a", email: "anna@example.com" });
  assertEquals(await find(withToken("student-token")), "00000000-0000-4000-8000-00000000000a");
  assertEquals(calls[0].url, "https://example.supabase.co/auth/v1/user");
  assertEquals(calls[0].headers.get("Authorization"), "Bearer student-token");
  assertEquals(calls[0].headers.get("apikey"), "sb_secret_test");
});

Deno.test("no token, or a token Supabase doesn't accept, gives nobody", async () => {
  const none = authServer(200, { id: "x" });
  assertEquals(await none.find(withToken()), null);
  assertEquals(none.calls.length, 0);
  assertEquals(await authServer(401, { message: "invalid JWT" }).find(withToken("made-up")), null);
  assertEquals(await authServer(200, {}).find(withToken("odd")), null);
});
