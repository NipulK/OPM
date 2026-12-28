import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { submitAccount } from "../apps/web/app/account-actions.ts";
const origin = "http://localhost:3480";
function fields(password = "test-password") {
  const f = new FormData();
  f.set("email", " owner@example.test ");
  f.set("password", password);
  f.set("confirm", password);
  return f;
}
test("Registration and password updates reject bad confirmation before contacting Supabase", async () => {
  const f = fields();
  f.set("confirm", "somethingelse");
  for (const mode of ["register", "reset"]) {
    await assert.rejects(submitAccount({}, mode, f, origin), /do not match/);
    await assert.rejects(
      submitAccount({}, mode, fields("short"), origin),
      /10 characters/,
    );
  }
});
test("Supabase client sends correct verification, recovery, login and sign-in link requests offline", async () => {
  const calls = [];
  const client = createClient(
    "https://example.supabase.co",
    "sb_publishable_test",
    {
      auth: {
        persistSession: false,
        detectSessionInUrl: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: async (url, init) => {
          const target = new URL(url);
          calls.push([target, JSON.parse(init.body)]);
          if (target.pathname.endsWith("/token"))
            return Response.json(
              {
                message: "Invalid login credentials",
                code: "invalid_credentials",
              },
              { status: 400 },
            );
          return Response.json({ id: "example" });
        },
      },
    },
  );
  for (const mode of ["register", "verify", "forgot", "link"])
    await submitAccount(client.auth, mode, fields(), origin);
  await assert.rejects(
    submitAccount(client.auth, "login", fields(), origin),
    /Invalid login credentials/,
  );
  assert.deepEqual(
    calls.map(([url]) => url.pathname.split("/").pop()),
    ["signup", "resend", "recover", "otp", "token"],
  );
  for (const [url, body] of calls) {
    assert.equal(body.email, "owner@example.test");
    assert(!url.href.includes("test-password"));
  }
  assert.equal(calls[0][0].searchParams.get("redirect_to"), origin + "/");
  assert.equal(calls[1][1].type, "signup");
  assert.equal(
    calls[2][0].searchParams.get("redirect_to"),
    origin + "/?recovery=1",
  );
  assert.equal(calls[3][1].create_user, false);
  assert.equal(calls[4][0].searchParams.get("grant_type"), "password");
});
test("Password recovery uses the active session and propagates errors", async () => {
  const auth = {
    updateUser: async (body) => {
      assert.deepEqual(body, { password: "test-password" });
      return { error: null };
    },
  };
  await submitAccount(auth, "reset", fields(), origin);
  await assert.rejects(
    submitAccount(
      { updateUser: async () => ({ error: Error("Expired") }) },
      "reset",
      fields(),
      origin,
    ),
    /Expired/,
  );
});
import { validOrigin } from "../apps/web/app/connection.ts";
test("Only loopback origins can use plain HTTP", () => {
  assert(validOrigin("http://127.0.0.1:54321"));
  assert(validOrigin("http://localhost:4000"));
  assert(validOrigin("https://example.supabase.co"));
  assert(!validOrigin("http://localhost.example.com"));
  assert(!validOrigin("https://example.org/path"));
  assert(!validOrigin(""));
});
