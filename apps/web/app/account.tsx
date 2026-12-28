"use client";
import { useEffect, useState } from "react";
import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import {
  ArrowRight,
  Layers,
  Store,
  Blocks,
  GraduationCap,
  Coffee,
  Dumbbell,
} from "lucide-react";
import { titles, submitAccount, type Mode } from "./account-actions";
import Workspace from "./workspace";
export default function Account({
  url,
  api,
  publicKey,
  preview,
}: {
  url: string;
  api: string;
  publicKey: string;
  preview: boolean;
}) {
  const [client, setClient] = useState<SupabaseClient>();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(preview);
  const [mode, change] = useState<Mode>("login");
  const [busy, wait] = useState(false);
  const [notice, notify] = useState("");
  const [error, fail] = useState("");
  const [email, setEmail] = useState("");
  const [demo, showDemo] = useState(false);
  useEffect(() => {
    if (preview) {
      showDemo(new URLSearchParams(location.search).has("demo"));
      return;
    }
    const params = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    const recovering = hash.get("type") === "recovery";
    if (
      params.has("error") ||
      hash.has("error") ||
      (params.has("recovery") && !recovering)
    ) {
      fail("This link is invalid or expired. Request another email.");
      if (params.has("recovery")) change("forgot");
      history.replaceState(null, "", "/");
    }
    const sdk = createClient(url, publicKey);
    setClient(sdk);
    const { data } = sdk.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_IN") {
        fail("");
        notify("");
      }
      if (
        event === "PASSWORD_RECOVERY" ||
        (recovering && next && event === "INITIAL_SESSION")
      ) {
        change("reset");
        fail("");
        notify("");
        history.replaceState(null, "", "/");
      }
      if (event === "SIGNED_OUT") {
        change("login");
        setEmail("");
        notify("");
        fail("");
      }
      setSession(next);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [preview, url, publicKey]);
  function select(next: Mode) {
    change(next);
    notify("");
    fail("");
  }
  async function signOut() {
    if (preview) {
      history.replaceState(null, "", "/");
      showDemo(false);
      return;
    }
    const { error } = await client!.auth.signOut({ scope: "local" });
    if (error) fail("Sign out failed. Please try again.");
  }
  if (!ready) return <main>Checking your session…</main>;
  if (demo || (session && mode !== "reset"))
    return (
      <>
        {error && <p role="alert">{error}</p>}
        <Workspace
          key={session?.user.id ?? "demo"}
          token={session?.access_token ?? "local"}
          local={demo}
          api={api}
          signOut={signOut}
        />
      </>
    );
  const newPass = mode === "register" || mode === "reset";
  return (
    <>
      <header>
        <strong>
          <Layers />
          Openbase
        </strong>
        {preview && <span>Local preview</span>}
      </header>
      <main>
        <section className="login account">
          <aside>
            <small>BUSINESS WORKSPACE</small>
            <h1>
              {mode === "register"
                ? "Start your business workspace."
                : "Your business, in one place."}
            </h1>
            <p>
              {mode === "register"
                ? "Verify your email, choose your business type and select the tools you need."
                : "Pick up where you left off with your own dashboard, records and tools."}
            </p>
            <div className="tiles">
              {[Dumbbell, Coffee, GraduationCap, Store, Blocks].map((Icon) => (
                <span key={Icon.displayName}>
                  <Icon />
                </span>
              ))}
            </div>
          </aside>
          <form
            key={mode}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!client || busy) return;
              const form = e.currentTarget;
              wait(true);
              fail("");
              notify("");
              try {
                const message = await submitAccount(
                  client.auth,
                  mode,
                  new FormData(form),
                  location.origin,
                );
                form.reset();
                if (mode === "reset") {
                  history.replaceState(null, "", "/");
                  select("login");
                } else if (mode === "register") change("verify");
                notify(message);
              } catch (err) {
                fail((err as Error).message || "Please try again.");
              } finally {
                wait(false);
              }
            }}
          >
            <h2>{mode === "verify" ? "Verify your email" : titles[mode]}</h2>
            {preview && (
              <p className="previewNote">
                Cloud accounts are not connected. Try the demo with sample data
                stored in this browser.
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{error}</p>}
            {mode !== "reset" && (
              <label>
                Work email
                <input
                  required
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={preview || busy}
                />
              </label>
            )}
            {(newPass || mode === "login") && (
              <label>
                {newPass ? "New password" : "Password"}
                <input
                  type="password"
                  name="password"
                  required
                  disabled={preview || busy}
                  minLength={newPass ? 10 : 1}
                  autoComplete={newPass ? "new-password" : "current-password"}
                />
                {newPass && "At least 10 characters"}
              </label>
            )}
            {newPass && (
              <label>
                Confirm password
                <input
                  type="password"
                  name="confirm"
                  required
                  disabled={preview || busy}
                  autoComplete="new-password"
                />
              </label>
            )}
            <button className="cta" disabled={preview || busy}>
              {busy ? "Please wait…" : titles[mode]}
              <ArrowRight size={17} />
            </button>
            {preview && (
              <button
                type="button"
                onClick={() => {
                  history.replaceState(null, "", "/?demo=1");
                  showDemo(true);
                }}
              >
                Open local demo <ArrowRight size={17} />
              </button>
            )}
            <div className="authLinks">
              {mode === "reset" ? (
                <button type="button" disabled={busy} onClick={signOut}>
                  Cancel and sign out
                </button>
              ) : (
                (
                  (mode === "login"
                    ? ["register", "forgot", "link", "verify"]
                    : ["login"]) as Mode[]
                ).map((next) => (
                  <button
                    type="button"
                    disabled={busy}
                    key={next}
                    onClick={() => select(next)}
                  >
                    {next === "forgot"
                      ? "Forgot password?"
                      : next === "verify"
                        ? "Resend verification"
                        : titles[next]}
                  </button>
                ))
              )}
            </div>
          </form>
        </section>
      </main>
    </>
  );
}
