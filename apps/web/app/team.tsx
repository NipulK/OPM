import { useState } from "react";
import { Plus, Users } from "lucide-react";
import {
  roles,
  preset,
  type Employee,
  type Role,
  type TeamSpace,
} from "./permissions";
import { tools } from "./operations";
export default function Team({
  space,
  save,
  preview,
}: {
  space: TeamSpace & { category: string };
  save: (e: Employee) => void;
  preview: (id: string) => void;
}) {
  const [person, set] = useState<Employee>(),
    [error, fail] = useState("");
  const list = space.team ?? [];
  const enabled = space.modules.filter((m) => m.enabled !== false);
  function edit(e: Employee) {
    set({
      ...e,
      grants: [
        ...e.grants,
        ...enabled
          .filter((m) => !e.grants.some((g) => g.name === m.name))
          .map((m) => ({ name: m.name, view: false, add: false, edit: false })),
      ],
    });
    fail("");
  }
  function commit(e: Employee) {
    try {
      save(e);
      set(undefined);
      fail("");
    } catch (err) {
      fail((err as Error).message);
    }
  }
  const tool = tools[space.category];
  return (
    <div className="team">
      <div className="dashTitle">
        <h1>Team & access</h1>
        {!person && (
          <button
            className="cta"
            onClick={() =>
              edit({
                id: crypto.randomUUID(),
                name: "",
                email: "",
                active: true,
                role: "Viewer",
                workflow: false,
                grants: preset("Viewer", enabled),
              })
            }
          >
            <Plus />
            Add employee
          </button>
        )}
      </div>
      <p>
        Local role preview only. Use sample details. No invitations are sent.
        Only the owner manages the team, fields, settings and reversals.
      </p>
      {error && <p role="alert">{error}</p>}
      {person ? (
        <section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commit(person);
            }}
          >
            <h2>
              {list.some((e) => e.id === person.id)
                ? "Edit employee"
                : "New employee"}
            </h2>
            <div className="pair">
              <label>
                Employee name
                <input
                  required
                  maxLength={70}
                  value={person.name}
                  onChange={(e) => set({ ...person, name: e.target.value })}
                />
              </label>
              <label>
                Work email
                <input
                  required
                  type="email"
                  maxLength={200}
                  value={person.email}
                  onChange={(e) => set({ ...person, email: e.target.value })}
                />
              </label>
            </div>
            <label>
              Role preset
              <select
                value={person.role}
                onChange={(e) => {
                  const role = e.target.value as Role;
                  set({
                    ...person,
                    role,
                    grants: preset(role, enabled),
                    workflow: false,
                  });
                }}
              >
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <p>
              Viewer can read and search. Staff can also add. Manager can also
              edit. Changing the preset resets permissions. Adjust individual
              choices below.
            </p>
            <div className="rights">
              <div>
                <b>Feature</b>
                <b>View</b>
                <b>Add</b>
                <b>Edit</b>
              </div>
              {enabled.map((m) => {
                const g = person.grants.find((g) => g.name === m.name)!;
                return (
                  <div key={m.name}>
                    <span>{m.name}</span>
                    {(["view", "add", "edit"] as const).map((k) => (
                      <input
                        type="checkbox"
                        key={k}
                        aria-label={k + " " + m.name}
                        disabled={k !== "view" && (!g.view || m[k] === false)}
                        checked={g[k] && (k === "view" || m[k] !== false)}
                        onChange={(e) => {
                          const next = { ...g, [k]: e.target.checked };
                          if (!next.view) next.add = next.edit = false;
                          set({
                            ...person,
                            grants: person.grants.map((x) =>
                              x === g ? next : x,
                            ),
                          });
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
            {tool && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={person.workflow}
                    onChange={(e) =>
                      set({ ...person, workflow: e.target.checked })
                    }
                  />{" "}
                  Run {tool.title} and see workflow history and totals
                </label>
                <p>
                  Requires Edit for {tool.source}.{" "}
                  {["Products", "Bottle stock"].includes(tool.source) &&
                    "Linked sales also require Add for Orders."}
                </p>
              </>
            )}
            <div className="bar">
              <button
                type="button"
                onClick={() => {
                  set(undefined);
                  fail("");
                }}
              >
                Cancel
              </button>
              <button className="cta">Save employee</button>
            </div>
          </form>
        </section>
      ) : (
        <section>
          <h2>
            <Users /> Employees ({list.filter((e) => e.active).length} active)
          </h2>
          {!list.length && <p>Add an employee to preview their workspace.</p>}
          {list.map((e) => (
            <div className="employee" key={e.id}>
              <div>
                <b>
                  {e.name} · {e.role}
                </b>
                <p>
                  {e.email} · {e.active ? "Active" : "Inactive"}
                </p>
              </div>
              <div className="teamActions">
                <button onClick={() => edit(e)}>Edit</button>
                <button onClick={() => commit({ ...e, active: !e.active })}>
                  {e.active ? "Deactivate" : "Reactivate"}
                </button>
                {e.active && (
                  <button onClick={() => preview(e.id)}>Preview</button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
