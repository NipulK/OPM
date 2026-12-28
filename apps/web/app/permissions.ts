import type { Feature } from "../../api/src/catalog";
export const roles = ["Manager", "Staff", "Viewer"] as const;
export type Role = (typeof roles)[number];
export type Grant = {
  name: string;
  view: boolean;
  add: boolean;
  edit: boolean;
};
export type Employee = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  grants: Grant[];
  workflow: boolean;
};
export type TeamSpace = { id: string; modules: Feature[]; team?: Employee[] };
export function preset(role: Role, modules: Feature[]): Grant[] {
  return modules
    .filter((m) => m.enabled !== false)
    .map((m) => ({
      name: m.name,
      view: true,
      add: role !== "Viewer" && m.add !== false,
      edit: role === "Manager" && m.edit !== false,
    }));
}
export function member(b: TeamSpace, id: string) {
  const employee = b.team?.find((e) => e.id === id && e.active);
  if (!employee)
    throw Error("This employee is inactive or no longer available.");
  return employee;
}
export function permitted(b: TeamSpace, id: string) {
  if (!id) return b.modules;
  const e = member(b, id);
  return b.modules.map((m) => {
    const g = e.grants.find((x) => x.name === m.name);
    const enabled = m.enabled !== false && !!g?.view;
    return {
      ...m,
      enabled,
      add: enabled && m.add !== false && !!g?.add,
      edit: enabled && m.edit !== false && !!g?.edit,
    };
  });
}
export function workflowAllowed(b: TeamSpace, id: string, source: string) {
  if (!id) return true;
  if (!member(b, id).workflow) return false;
  const mods = permitted(b, id);
  if (!mods.some((m) => m.name === source && m.enabled && m.edit)) return false;
  if (
    ["Products", "Bottle stock"].includes(source) &&
    b.modules.some(
      (m) => m.name === "Orders" && m.enabled !== false && m.add !== false,
    )
  )
    return mods.some((m) => m.name === "Orders" && m.enabled && m.add);
  return true;
}
export function replaceMember(b: TeamSpace, e: Employee) {
  if (!e.name.trim() || !e.email.trim()) throw Error("Enter a name and email.");
  if (
    b.team?.some(
      (x) =>
        x.id !== e.id && x.email.toLowerCase() === e.email.trim().toLowerCase(),
    )
  )
    throw Error("That email already belongs to a team member.");
  if (!e.grants.some((g) => g.view) && e.active)
    throw Error("Allow at least one feature before activating this employee.");
  return [
    ...(b.team ?? []).filter((x) => x.id !== e.id),
    { ...e, name: e.name.trim(), email: e.email.trim().toLowerCase() },
  ];
}
