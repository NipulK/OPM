"use client";
import { useEffect, useState, useMemo } from "react";

import {
  CreditCard,
  Bell,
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
  Plus,
  LogOut,
  Blocks,
} from "lucide-react";
import Dashboard from "./dashboard";
import Notifications, { useInbox } from "./notifications";
import Plans from "./subscription";
import type { Subscription } from "./plans";
import Reports from "./reports";
import Team from "./team";
import { searchRows, localRequest } from "./local";
import { permitted, workflowAllowed, type Employee } from "./permissions";
import { tools } from "./operations";
import Wizard from "./setup";
import {
  allowed,
  calculation,
  result,
  unique,
  type Setup,
  type Feature,
} from "../../api/src/catalog";
export type Space = {
  subscription?: Subscription;
  team?: Employee[];
  id: string;
  name: string;
  category: string;
  modules: Feature[];
  details: Setup["details"];
};
export type Row = {
  operation?: string;
  id: string;
  fields: (string | number | null)[];
};
export default function Workspace({
  token,
  local,
  api,
  signOut,
}: {
  token: string;
  local: boolean;
  api: string;
  signOut: () => Promise<void>;
}) {
  const [spaces, S] = useState<Space[]>([]),
    [id, I] = useState(""),
    [index, M] = useState(-1),
    [draft, setDraft] = useState<Setup>(),
    [revision, setRevision] = useState(0),
    [settings, configure] = useState(false),
    [rows, R] = useState<Row[]>([]),
    [message, E] = useState(""),
    [busy, B] = useState(false),
    [loaded, L] = useState(false);
  const [reportEntry, selectEntry] = useState(-1);
  const [actor, as] = useState("");
  const ownerSpace = spaces.find((s) => s.id === id);
  const space = useMemo(
      () =>
        ownerSpace && actor
          ? { ...ownerSpace, modules: permitted(ownerSpace, actor) }
          : ownerSpace,
      [ownerSpace, actor],
    ),
    mod = space?.modules[index];
  const inbox = useInbox(local ? space : undefined, actor);
  async function request(path: string, data?: unknown) {
    const setup = path.startsWith("/onboarding");
    if (local) return localRequest(path, data, actor, id);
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
  const visible = searchRows(rows, query, computed ? mod : undefined, today);
  const icons = [Users, CalendarDays, Wallet, Package, Briefcase, BookOpen];
  const brand = (
    <strong>
      <Layers /> Openbase
    </strong>
  );
  useEffect(() => {
    if (!local) return;
    function sync(e: StorageEvent) {
      if (e.key !== "openbase-preview-1" && e.key !== null) return;
      const latest = localRequest("/onboarding", undefined).spaces as Space[];
      if (
        actor &&
        !latest
          .find((s) => s.id === id)
          ?.team?.some((x) => x.id === actor && x.active)
      )
        as("");
      S(latest);
      switchTo(id);
      configure(false);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [id, actor, local]);
  if (!loaded)
    return (
      <main>
        {message ? (
          <>
            {message}
            <button onClick={() => location.reload()}>Retry</button>
            <button onClick={signOut}>Sign out</button>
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
        exit={() => (settings ? configure(false) : signOut())}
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
  const entryMod = index === -3 ? space.modules[reportEntry] : mod;
  return (
    <div className="shell">
      <div className="rail">
        {brand}
        {!actor && spaces.length > 1 && (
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
        <nav className="navItems" aria-label="Workspace navigation">
          <button
            className={index === -1 ? "active" : ""}
            onClick={() => switchTo(id)}
          >
            <Blocks />
            Overview
          </button>
          {local && (
            <button
              className={index === -4 ? "active" : ""}
              onClick={() => switchTo(id, -4)}
            >
              <Bell />
              Notifications
              {inbox.unread > 0 && (
                <span
                  className="alertCount"
                  aria-label={inbox.unread + " unread"}
                >
                  {inbox.unread}
                </span>
              )}
            </button>
          )}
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
          {local && !actor && (
            <button
              className={index === -3 ? "active" : ""}
              onClick={() => switchTo(id, -3)}
            >
              <Wallet />
              Financial reports
            </button>
          )}
          {local && !actor && (
            <button
              className={index === -2 ? "active" : ""}
              onClick={() => switchTo(id, -2)}
            >
              <Users />
              Team & access
            </button>
          )}
          {local && !actor && (
            <button
              className={index === -5 ? "active" : ""}
              onClick={() => switchTo(id, -5)}
            >
              <CreditCard />
              Subscription
            </button>
          )}
          {!actor && (
            <button onClick={() => configure(true)}>
              <Columns3 />
              Feature settings
            </button>
          )}
        </nav>
        <div className="foot">
          {local ? (
            <button onClick={signOut}>Exit local demo</button>
          ) : (
            <button onClick={() => signOut()}>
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
        {actor && (
          <div className="rolePreview">
            Previewing {space.team?.find((e) => e.id === actor)?.name} · Changes
            affect local records
            <button
              onClick={() => {
                as("");
                switchTo(id, -2);
              }}
            >
              Return to owner
            </button>
          </div>
        )}
        {local && !actor && index === -5 ? (
          <Plans
            space={space}
            today={today}
            save={(change) => {
              const updated = localRequest("/" + id + "/subscription", {
                before: space.subscription,
                change,
              });
              S(spaces.map((s) => (s.id === id ? updated : s)));
            }}
          />
        ) : local && index === -4 ? (
          <Notifications
            key={space.id + actor}
            inbox={inbox}
            open={(name, plan) =>
              switchTo(
                id,
                plan && !actor
                  ? -5
                  : space.modules.findIndex((m) => m.name === name),
              )
            }
          />
        ) : local && !actor && index === -3 ? (
          <Reports
            space={space}
            db={localRequest("/onboarding", undefined)}
            today={today}
            settings={() => configure(true)}
            open={(i) => {
              selectEntry(i);
              U(null);
              P("Add record");
            }}
          />
        ) : local && !actor && index === -2 ? (
          <Team
            space={space}
            save={(person) => {
              const updated = localRequest("/" + id + "/team", {
                person,
                before: space.team ?? [],
              });
              S(spaces.map((s) => (s.id === id ? updated : s)));
            }}
            preview={(next) => {
              as(next);
              switchTo(id);
            }}
          />
        ) : space && mod ? (
          <>
            <div className="bar heading">
              <div className="headingCopy">
                <p>COLLECTION</p>
                <h1>{mod.name}</h1>
              </div>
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
                {!actor && (
                  <button onClick={() => P("Add field")}>
                    <Columns3 />
                    Add field
                  </button>
                )}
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
                          {r.operation ? (
                            <span>Linked sale</span>
                          ) : (
                            allowed(mod, "edit") && (
                              <button
                                aria-label={"Edit " + r.fields[0]}
                                onClick={() => {
                                  U(r);
                                  P("Edit record");
                                }}
                              >
                                <Pencil />
                              </button>
                            )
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
            local={
              local &&
              workflowAllowed(ownerSpace!, actor, tools[space.category]?.source)
            }
            actor={actor}
            key={space.id + actor}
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
              <h2>
                {index === -3 ? "Add " + entryMod?.name.toLowerCase() : panel}
              </h2>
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
                if (space && entryMod) {
                  if (panel === "Add field") {
                    if (
                      !name ||
                      !unique([...entryMod.fields.map((f) => f.name), name]) ||
                      entryMod.fields.length >= 30
                    )
                      throw Error("Check field name or limit.");
                    const updated = await request("/" + id + "/fields", {
                      module: entryMod.name,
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
                    if (
                      fields.some((v, i) => !v && entryMod.fields[i].required)
                    )
                      throw Error("Fill all required fields.");
                    const row = await request("/" + id + "/records", {
                      module: entryMod.name,
                      fields,
                      recordId: edit?.id,
                      ...(local ? { original: edit?.fields } : {}),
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
                entryMod?.fields.map((f, i) => (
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
                      defaultValue={
                        edit?.fields[i] ??
                        (!edit &&
                        f.name === "Date" &&
                        ["Other income", "Expenses"].includes(entryMod.name)
                          ? today
                          : "")
                      }
                      required={
                        f.required ||
                        (index === -3 && ["Date", "Amount"].includes(f.name))
                      }
                      min={index === -3 && f.name === "Amount" ? 0 : undefined}
                      max={
                        index === -3 && f.name === "Date" ? today : undefined
                      }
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
