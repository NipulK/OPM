import { guard, changePlan } from "./plans";
import type { Space, Row } from "./workspace";
import { permitted, replaceMember } from "./permissions";
import { result, allowed, compatible, type Setup } from "../../api/src/catalog";
import { summarize } from "../../api/src/overview";
export function searchRows(
  rows: Row[],
  query: string,
  mod: Space["modules"][number] | undefined,
  today: string,
) {
  return rows.filter((r) =>
    [...r.fields, mod ? result(mod, r.fields, today) : ""]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
}
export function localRequest(
  path: string,
  data: any,
  actor = "",
  workspace = "",
) {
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
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event("openbase-change"));
    return value;
  }
  if (actor && path.startsWith("/onboarding"))
    throw Error("Owner access required.");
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
  if (!space || (actor && id !== workspace))
    throw Error("Workspace access denied.");
  const accessible = permitted(space, actor);
  if (
    actor &&
    data &&
    ["team", "fields", "settings", "subscription"].includes(action)
  )
    throw Error("Owner access required.");
  const today = new Date().toLocaleDateString("sv-SE");
  if (action === "subscription" && data) {
    if (JSON.stringify(data.before) !== JSON.stringify(space.subscription))
      throw Error("Subscription changed. Reload to continue.");
    space.subscription = changePlan(space.subscription, data.change, today);
    return save(space);
  }
  if (action === "team" && data) {
    if (JSON.stringify(space.team ?? []) !== JSON.stringify(data.before))
      throw Error("The team changed. Reload before editing.");
    const team = replaceMember(space, data.person);
    guard(space, { ...space, team }, today);
    space.team = team;
    return save(space);
  }
  if (action === "overview" && path.split("/")[3])
    return accessible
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
    guard(space, { ...space, modules: data.modules }, today);
    space.modules = data.modules;
    return save(space);
  }
  const name = data?.module ?? decodeURIComponent(action);
  const mod = accessible.find((m) => m.name === name)!;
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
  if (data.recordId && rows.find((r) => r.id === data.recordId)?.operation)
    throw Error("Reverse the linked sale from Overview instead.");
  if (
    data.recordId &&
    JSON.stringify(rows.find((r) => r.id === data.recordId)?.fields) !==
      JSON.stringify(data.original)
  )
    throw Error("This record changed. Reload before editing.");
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
