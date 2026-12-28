"use client";
import { useEffect, useState, useMemo } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Users,
  CalendarDays,
  Columns3,
  Wallet,
  Package,
  Briefcase,
  BookOpen,
  Search,
  Pencil,
  X,
  Layers,
  ArrowRight,
  Plus,
  LogOut,
  Dumbbell,
  Coffee,
  GraduationCap,
  Store,
  Blocks,
} from "lucide-react";
import Dashboard from "./dashboard";
import { summarize } from "../../api/src/overview";
import Wizard from "./setup";
import {
  allowed,
  calculation,
  result,
  compatible,
  unique,
  type Setup,
  type Feature,
} from "../../api/src/catalog";
type Space = {
  id: string;
  name: string;
  category: string;
  modules: Feature[];
  details: Setup["details"];
};
type Row = { id: string; fields: (string | number | null)[] };
export default function Workspace({
  url,
  api,
  publicKey,
}: {
  url: string;
  api: string;
  publicKey: string;
}) {
  const local = !url && !api && !publicKey;
  const client = useMemo(
    () => (url && publicKey && api ? createClient(url, publicKey) : null),
    [url, publicKey, api],
  );
  const [token, T] = useState(""),
    [spaces, S] = useState<Space[]>([]),
    [id, I] = useState(""),
    [index, M] = useState(-1),
    [draft, setDraft] = useState<Setup>(),
    [revision, setRevision] = useState(0),
    [settings, configure] = useState(false),
    [rows, R] = useState<Row[]>([]),
    [message, E] = useState(""),
    [busy, B] = useState(false),
    [loaded, L] = useState(false);
  const space = spaces.find((s) => s.id === id),
    mod = space?.modules[index];
  useEffect(() => {
    const sub = client?.auth.onAuthStateChange((_, session) => {
      T(session?.access_token || "");
      if (!session) {
        S([]);
        I("");
        L(false);
        M(-1);
        configure(false);
        P("");
        E("");
        Q("");
        U(null);
        R([]);
      }
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [client]);
  async function request(path: string, data?: unknown) {
    const setup = path.startsWith("/onboarding");
    if (local) return localRequest(path, data);
    const res = await fetch(api + (setup ? "" : "/spaces") + path, {
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      ...(data
        ? {
            method: path.endsWith("/draft") ? "PUT" : "POST",
            body: JSON.stringify(data),
          }
        : {}),
    });
    if (!res.ok) throw Error((await res.json()).message || "Request failed");
    return res.json();
  }
  useEffect(() => {
    if (!token) return;
    let active = true;
    request("/onboarding")
      .then(({ spaces: list, draft, revision }) => {
        if (active) {
          S(list);
          setDraft(draft?.details ? draft : undefined);
          setRevision(revision);
          I(
            (prev) =>
              prev ||
              (local &&
                list.find((s: Space) => s.id === localStorage.active)?.id) ||
              list[0]?.id ||
              "",
          );
          L(true);
        }
      })
      .catch((e) => E(e.message));
    return () => {
      active = false;
    };
  }, [token]);
  useEffect(() => {
    R([]);
    if (!mod || !token) return;
    let active = true;
    request("/" + id + "/" + encodeURIComponent(mod.name))
      .then((list) => {
        if (active) R(list);
      })
      .catch((e) => E(e.message));
    return () => {
      active = false;
    };
  }, [id, mod, token]);
  function form(fn: (data: FormData) => Promise<void>) {
    return async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      B(true);
      E("");
      try {
        await fn(new FormData(el));
        el.reset();
      } catch (err) {
        E((err as Error).message);
      } finally {
        B(false);
      }
    };
  }

  const [query, Q] = useState(""),
    [panel, P] = useState(""),
    [edit, U] = useState<Row | null>(null);
  useEffect(() => {
    if (local) T("local");
  }, [local]);
  function switchTo(next: string, i = -1) {
    I(next);
    M(i);
    R([]);
    Q("");
    E("");
    P("");
    if (local) localStorage.setItem("active", next);
  }
  const computed =
    mod && mod.calculate !== false ? calculation(mod) : undefined;
  const today = new Date().toLocaleDateString("sv-SE");
  const visible = rows.filter((r) =>
    [...r.fields, computed && mod ? result(mod, r.fields, today) : ""]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const icons = [Users, CalendarDays, Wallet, Package, Briefcase, BookOpen];
  const brand = (
    <strong>
      <Layers /> Openbase
    </strong>
  );
  if (!token && !local)
    return (
      <>
        {" "}
        <header>{brand}</header>
        <main>
          {message && <p role="alert">{message}</p>}
          <section className="login">
            <aside>
              <small>BUSINESS WORKSPACE</small>
              <h1>
                Run your business
                <br />
                your way.
              </h1>
              <p>
                Choose a template, add your own fields, and keep your team’s
                records together.
              </p>
              <div className="tiles">
                {[Dumbbell, Coffee, GraduationCap, Store, Blocks].map(
                  (Icon, i) => (
                    <span key={i}>
                      <Icon />
                    </span>
                  ),
                )}
              </div>
            </aside>
            <form
              onSubmit={form(async (f) => {
                const { error } = await client!.auth.signInWithOtp({
                  email: String(f.get("email")),
                  options: { emailRedirectTo: location.origin },
                });
                if (error) throw error;
                E("Check your inbox for a sign-in link.");
              })}
            >
              <h2>Sign in or register</h2>
              <label>
                Work email
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="you@business.com"
                />
              </label>
              <button className="cta" disabled={busy || !client}>
                Email me a link <ArrowRight size={18} />
              </button>
              {!client && (
                <p>Sign-in is unavailable until the server is configured.</p>
              )}
            </form>
          </section>
        </main>
      </>
    );

  if (!loaded)
    return (
      <main>
        {message ? (
          <>
            {message}
            <button onClick={() => location.reload()}>Retry</button>
          </>
        ) : (
          "Opening workspace…"
        )}
      </main>
    );
  if (!space || settings)
    return (
      <Wizard
        local={local}
        settings={settings}
        initial={
          space
            ? {
                ...space,
                step: 2,
                details: space.details ?? ({} as Setup["details"]),
              }
            : draft
        }
        exit={() => (settings ? configure(false) : client?.auth.signOut())}
        save={async (d, finish) => {
          if (settings) {
            if (!finish) return;
            const updated = await request("/" + id + "/settings", {
              before: space!.modules,
              modules: d.modules,
            });
            S(spaces.map((s) => (s.id === id ? updated : s)));
            configure(false);
            switchTo(id);
            return;
          }
          const result = await request(
            finish ? "/onboarding/complete" : "/onboarding/draft",
            { draft: d, revision },
          );
          if (!finish) {
            setRevision(result.revision);
            setDraft(d);
            return;
          }
          S([result]);
          switchTo(result.id);
        }}
      />
    );
  return (
    <div className="shell">
      <div className="rail">
        {brand}
        {spaces.length > 1 && (
          <select
            aria-label="Workspace"
            value={id}
            disabled={busy}
            onChange={(e) => switchTo(e.target.value)}
          >
            {!space && <option value="">Choose workspace</option>}
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <button
          className={index === -1 ? "active" : ""}
          onClick={() => switchTo(id)}
        >
          <Blocks />
          Overview
        </button>
        <small>COLLECTIONS</small>
        <div className="links">
          {space?.modules.map((m, i) => {
            if (m.enabled === false) return null;
            const Icon = icons[i % icons.length];
            return (
              <button
                key={m.name}
                disabled={busy}
                className={index === i ? "active" : ""}
                onClick={() => switchTo(id, i)}
              >
                <Icon />
                {m.name}
              </button>
            );
          })}
        </div>
        <button onClick={() => configure(true)}>
          <Columns3 />
          Feature settings
        </button>
        <div className="foot">
          {local ? (
            "Local preview · This browser only"
          ) : (
            <button onClick={() => client?.auth.signOut()}>
              <LogOut />
              Sign out
            </button>
          )}
        </div>
      </div>
      <article>
        <div className="bar">
          {space?.category || "Setup"} <span>/</span>{" "}
          {space?.name || "Workspace"}
          {space.details?.logo ? (
            <img src={space.details.logo} alt="Business logo" width={40} />
          ) : (
            <b>{space?.name.slice(0, 2).toUpperCase() || "OB"}</b>
          )}
        </div>
        {message && !panel && <p role="alert">{message}</p>}
        {space && mod ? (
          <>
            <div className="bar heading">
              <h1>{mod.name}</h1>
              {allowed(mod, "add") && (
                <button
                  className="cta"
                  onClick={() => {
                    U(null);
                    P("Add record");
                  }}
                >
                  <Plus />
                  Add record
                </button>
              )}
            </div>
            <div className="stats">
              {[
                [Users, rows.length, "Loaded records"],
                [Columns3, mod.fields.length, "Fields"],
                [
                  Blocks,
                  space.modules.filter((m) => m.enabled !== false).length,
                  "Collections",
                ],
              ].map(([Icon, count, title]: any) => (
                <div key={title}>
                  <Icon />
                  <div>
                    {title}
                    <b>{count}</b>
                  </div>
                </div>
              ))}
            </div>
            {computed && (
              <p className="calcHint">
                {computed} is calculated automatically.{" "}
                {mod.name === "Decants"
                  ? "Profit uses the selling price minus packaging and the proportional cost of perfume."
                  : mod.name === "Stylist schedule"
                    ? "Enter start time as HH:MM in 24-hour format."
                    : "Enter all calculation inputs, including zero where applicable."}
              </p>
            )}
            <section className="data">
              <div className="bar tools">
                <label>
                  <Search />
                  <input
                    type="search"
                    placeholder="Search records"
                    value={query}
                    onChange={(e) => Q(e.target.value)}
                  />
                </label>
                <button onClick={() => P("Add field")}>
                  <Columns3 />
                  Add field
                </button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {mod.fields.map((f) => (
                        <th key={f.name}>{f.name}</th>
                      ))}
                      {computed && <th>{computed}</th>}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.id}>
                        {mod.fields.map((f, i) => (
                          <td key={f.name}>
                            {i === 0 && (
                              <span className="avatar">
                                {String(r.fields[0]).slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            {r.fields[i] ?? "—"}
                          </td>
                        ))}
                        {computed && (
                          <td>
                            <b>{result(mod, r.fields, today)}</b>
                          </td>
                        )}
                        <td>
                          {allowed(mod, "edit") && (
                            <button
                              aria-label={"Edit " + r.fields[0]}
                              onClick={() => {
                                U(r);
                                P("Edit record");
                              }}
                            >
                              <Pencil />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!visible.length && (
                <p>
                  {query
                    ? "No matching records."
                    : allowed(mod, "add")
                      ? "Add your first record to get started."
                      : "No records yet."}
                </p>
              )}
              <footer>{visible.length} shown · Latest 100 records</footer>
            </section>
          </>
        ) : (
          <Dashboard
            key={space.id}
            space={space}
            load={(day) => request("/" + id + "/overview/" + day)}
            settings={() => configure(true)}
            open={(i, add) => {
              switchTo(id, i);
              if (add) {
                U(null);
                P("Add record");
              }
            }}
          />
        )}
      </article>
      {panel && (
        <div className="veil">
          <section role="dialog" aria-label={panel}>
            <div className="bar">
              <h2>{panel}</h2>
              <button
                disabled={busy}
                aria-label="Close"
                onClick={() => {
                  P("");
                  E("");
                }}
              >
                <X />
              </button>
            </div>
            {message && <p role="alert">{message}</p>}
            <form
              onSubmit={form(async (f) => {
                const name = String(f.get("name") || "").trim();
                if (space && mod) {
                  if (panel === "Add field") {
                    if (
                      !name ||
                      !unique([...mod.fields.map((f) => f.name), name]) ||
                      mod.fields.length >= 30
                    )
                      throw Error("Check field name or limit.");
                    const updated = await request("/" + id + "/fields", {
                      module: mod.name,
                      field: {
                        name,
                        type: f.get("type"),
                        required: f.has("required"),
                      },
                    });
                    S(spaces.map((s) => (s.id === id ? updated : s)));
                  } else {
                    const fields = f
                      .getAll("value")
                      .map((v) => String(v).trim());
                    if (fields.some((v, i) => !v && mod.fields[i].required))
                      throw Error("Fill all required fields.");
                    const row = await request("/" + id + "/records", {
                      module: mod.name,
                      fields,
                      recordId: edit?.id,
                    });
                    R((old) =>
                      edit
                        ? old.map((r) => (r.id === edit.id ? row : r))
                        : [row, ...old].slice(0, 100),
                    );
                    Q("");
                  }
                }
                P("");
              })}
            >
              {panel.endsWith("record") ? (
                mod?.fields.map((f, i) => (
                  <label key={f.name}>
                    {f.name}
                    {f.required ? " *" : ""}
                    <input
                      name="value"
                      type={f.type}
                      placeholder={
                        f.name === "Start time" ? "HH:MM" : undefined
                      }
                      step="any"
                      defaultValue={edit?.fields[i] ?? ""}
                      required={f.required}
                      maxLength={500}
                    />
                  </label>
                ))
              ) : (
                <>
                  <label>
                    Name
                    <input required name="name" maxLength={70} />
                  </label>
                  {panel === "Add field" && (
                    <>
                      <label>
                        Type
                        <select name="type">
                          <option>text</option>
                          <option>number</option>
                          <option>date</option>
                        </select>
                      </label>
                      <label>
                        <input type="checkbox" name="required" /> Required
                      </label>
                    </>
                  )}
                </>
              )}
              <button className="cta" disabled={busy}>
                Save
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
function localRequest(path: string, data: any) {
  const key = "openbase-preview-1";
  const state: {
    spaces: Space[];
    records: Record<string, Row[]>;
    draft?: Setup;
    revision: number;
  } = JSON.parse(localStorage.getItem(key) || "null") ?? {
    spaces: [],
    records: {},
    revision: 0,
  };
  state.revision ??= 0;
  function save(value: any) {
    localStorage.setItem(key, JSON.stringify(state));
    return value;
  }
  if (path === "/onboarding") return state;
  if (path.startsWith("/onboarding/")) {
    if (state.spaces.length || state.revision !== data.revision)
      throw Error("Setup changed. Reload to continue.");
    state.revision++;
    if (path.endsWith("/draft")) {
      state.draft = data.draft;
      return save({ revision: state.revision });
    }
    const { step, ...rest } = data.draft;
    const space = { ...rest, id: crypto.randomUUID() };
    state.spaces.push(space);
    delete state.draft;
    return save(space);
  }
  const [, id, action] = path.split("/");
  const space = state.spaces.find((s) => s.id === id)!;
  if (action === "overview" && path.split("/")[3])
    return space.modules
      .filter((m) => allowed(m, "view"))
      .map((m) =>
        summarize(
          m,
          (state.records[id + "/" + m.name] ?? []).map((r) => r.fields),
          path.split("/")[3],
        ),
      );
  if (action === "settings" && data) {
    if (
      JSON.stringify(space.modules) !== JSON.stringify(data.before) ||
      !compatible(space.modules, data.modules)
    )
      throw Error("Reload before changing settings.");
    space.modules = data.modules;
    return save(space);
  }
  const name = data?.module ?? decodeURIComponent(action);
  const mod = space.modules.find((m) => m.name === name)!;
  if (
    !allowed(
      mod,
      !data || action === "fields" ? "view" : data.recordId ? "edit" : "add",
    )
  )
    throw Error("This action is disabled.");
  const rows = (state.records[id + "/" + name] ??= []);
  if (!data) return rows.slice(0, 100);
  if (action === "fields") {
    mod.fields.push(data.field);
    return save(space);
  }
  const row = {
    id: data.recordId ?? crypto.randomUUID(),
    fields: data.fields.map((v: string, i: number) =>
      !v ? null : mod.fields[i].type === "number" ? Number(v) : v,
    ),
  };
  if (data.recordId) rows[rows.findIndex((r) => r.id === row.id)] = row;
  else rows.unshift(row);
  return save(row);
}
