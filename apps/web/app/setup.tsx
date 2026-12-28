import { useState } from "react";
import { Check, ArrowRight, Layers, Plus } from "lucide-react";
import {
  templates,
  choices,
  core,
  allIndustry,
  calculation,
  group,
  collection,
  unique,
  type Setup,
  type Feature,
} from "../../api/src/catalog";

const steps = [
  "Business details",
  "Business type",
  "Features",
  "Functions",
  "Review",
];
const blank: Setup = {
  step: 0,
  name: "",
  category: "Gym",
  details: {
    ownerName: "",
    phone: "",
    country: "Sri Lanka",
    currency: "LKR",
    address: "",
    contact: "",
    logo: "",
  },
  modules: templates.Gym.map(collection),
};

const actions = (m: Feature) =>
  [
    "View",
    m.calculate !== false && calculation(m),
    m.add !== false && "Add",
    m.edit !== false && "Edit",
  ]
    .filter(Boolean)
    .join(" · ");
export default function Wizard({
  initial,
  settings,
  local,
  save,
  exit,
}: {
  initial?: Setup;
  settings?: boolean;
  local: boolean;
  save: (d: Setup, finish: boolean) => Promise<void>;
  exit: () => void;
}) {
  const [d, set] = useState(initial ?? blank),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [custom, write] = useState("");
  const { step, modules, details } = d;
  const active = modules.filter((m) => m.enabled !== false);
  const groups = choices(d.category, modules);
  function list(names: string[]) {
    return (
      <div className="pair">
        {names.map((name) => {
          const m = modules.find((x) => x.name === name) ?? collection(name);
          return (
            <label className="choice" key={name}>
              <input
                type="checkbox"
                checked={active.some((x) => x.name === name)}
                onChange={() => toggle(name)}
              />
              <span>
                {name}
                <small>
                  {calculation(m) ??
                    (m.fields
                      .slice(1, 4)
                      .map((f) => f.name)
                      .join(" · ") ||
                      "Choose your fields next")}
                </small>
              </span>
            </label>
          );
        })}
      </div>
    );
  }
  function patch(changes: Partial<Setup>) {
    warn("");
    set({ ...d, ...changes });
  }
  function detail(key: string, value: string) {
    patch({ details: { ...details, [key]: value } });
  }
  function update(m: Feature, change: Partial<Feature>) {
    patch({ modules: modules.map((x) => (x === m ? { ...x, ...change } : x)) });
  }
  function toggle(name: string) {
    const m = modules.find((x) => x.name === name);
    if (!m && modules.some((x) => x.name.toLowerCase() === name.toLowerCase()))
      return warn("A feature with this name already exists.");
    if (m) update(m, { enabled: m.enabled === false });
    else if (modules.length >= 20) warn("You can have up to 20 features.");
    else patch({ modules: [...modules, collection(name)] });
  }
  function addCustom() {
    const name = custom.trim();
    if (
      !name ||
      /^\.{1,2}$/.test(name) ||
      !unique([...modules.map((m) => m.name), name])
    )
      return warn("Choose a different feature name.");
    if (
      [...core, ...allIndustry].some(
        (n) => n.toLowerCase() === name.toLowerCase(),
      )
    )
      return warn(
        "This feature is already in the catalog. Select it above or use another name.",
      );
    if (modules.length >= 20)
      return warn("You can store up to 20 features, including hidden ones.");
    toggle(name);
    write("");
  }
  async function move(next: number) {
    if (busy) return;
    if (next > step && step === 2 && custom.trim())
      return warn("Add your custom feature or clear its name first.");
    if (next > step && step >= 2 && !active.length)
      return warn("Choose at least one feature.");
    if (
      step === 3 &&
      next > step &&
      active.some(
        (m) =>
          !unique(m.fields.map((f) => f.name.trim())) ||
          m.fields.some((f) => !f.name.trim()),
      )
    )
      return warn("Use unique field names within each feature.");
    const data = { ...d, name: d.name.trim(), step: Math.min(next, 4) };
    wait(true);
    warn("");
    try {
      if (next > step) await save(data, next === 5);
      if (next < 5) {
        set(data);
        window.scrollTo(0, 0);
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function input(
    key: keyof Setup["details"],
    title: string,
    required = false,
    max = 70,
  ) {
    return (
      <label>
        {title}
        <input
          required={required}
          maxLength={max}
          pattern={
            key === "currency" ? "[A-Z]{3}" : required ? ".*\\S.*" : undefined
          }
          value={details[key]}
          onChange={(e) =>
            detail(
              key,
              key === "currency"
                ? e.target.value.toUpperCase()
                : e.target.value,
            )
          }
        />
      </label>
    );
  }
  return (
    <>
      <header>
        <strong>
          <Layers /> Openbase
        </strong>
        {settings ? (
          <button disabled={busy} onClick={exit}>
            Cancel
          </button>
        ) : local ? (
          "Local preview"
        ) : (
          <button disabled={busy} onClick={exit}>
            Sign out
          </button>
        )}
      </header>
      <main className="setup">
        <aside>
          <small>{settings ? "SETTINGS" : "BUSINESS SETUP"}</small>
          <h2>{d.name || "Your workspace"}</h2>
          {steps.map((s, i) =>
            i < (settings ? 2 : 0) ? null : (
              <div key={s} aria-current={i === step ? "step" : undefined}>
                <b>
                  {i < step ? <Check size={16} /> : i + 1 - (settings ? 2 : 0)}
                </b>
                {s}
              </div>
            ),
          )}
          <p>
            {settings
              ? "Turn off a feature to hide it. Your records will stay saved."
              : local
                ? "Preview data stays in this browser. Use sample details."
                : "Your progress is saved when you continue."}
          </p>
        </aside>
        <section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void move(step + 1);
            }}
          >
            <fieldset disabled={busy}>
              <h2>{steps[step]}</h2>
              {step === 0 && (
                <>
                  <div className="pair">
                    {input("ownerName", "Full name", true)}
                    {input("phone", "Phone (optional)", false, 40)}
                  </div>
                  <label>
                    Business name
                    <input
                      required
                      pattern=".*\S.*"
                      maxLength={70}
                      value={d.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </label>
                  <div className="pair">
                    {input("country", "Country", true)}
                    {input("currency", "Currency code", true, 3)}
                  </div>
                  <details>
                    <summary>Address, business contact and logo</summary>
                    {input("address", "Business address", false, 250)}
                    {input("contact", "Business contact", false, 100)}
                    <label>
                      Logo (PNG, JPEG or WebP, up to 40 KB)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (
                            file.size > 40000 ||
                            !/^image\/(jpeg|png|webp)$/.test(file.type)
                          ) {
                            e.target.value = "";
                            return warn(
                              "Select a PNG, JPEG or WebP under 40 KB.",
                            );
                          }
                          const reader = new FileReader();
                          reader.onload = () =>
                            set((prev) => ({
                              ...prev,
                              details: {
                                ...prev.details,
                                logo: String(reader.result),
                              },
                            }));
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {details.logo && (
                      <button type="button" onClick={() => detail("logo", "")}>
                        Remove logo
                      </button>
                    )}
                  </details>
                </>
              )}
              {step === 1 && (
                <>
                  <p>
                    Choose a starting point. You can change the suggested
                    features next.
                  </p>
                  <div className="pair">
                    {Object.keys(templates).map((c) => (
                      <button
                        type="button"
                        key={c}
                        aria-pressed={d.category === c}
                        onClick={() => {
                          if (d.category === c) return;
                          if (
                            JSON.stringify(modules) !==
                              JSON.stringify(
                                templates[d.category].map(collection),
                              ) &&
                            !confirm(
                              "Replace your feature choices and custom fields with the new suggestions?",
                            )
                          )
                            return;
                          patch({
                            category: c,
                            modules: templates[c].map(collection),
                          });
                        }}
                      >
                        {c}
                        {d.category === c && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <p>
                    {active.length} selected · Choose what appears on your
                    dashboard.
                  </p>
                  <div className="featureGroup">
                    <h3>Core</h3>
                    <p>Available to every business</p>
                    {list(groups.core)}
                  </div>
                  <div className="featureGroup">
                    <h3>Industry-specific</h3>
                    {groups.recommended.length > 0 ? (
                      <>
                        <p>Recommended for {d.category}</p>
                        {list(groups.recommended)}
                      </>
                    ) : (
                      <p>Pick tools from any industry.</p>
                    )}
                    {list(
                      groups.other.filter((n) =>
                        modules.some((m) => m.name === n),
                      ),
                    )}
                    <details>
                      <summary>Browse other industry tools</summary>
                      {list(
                        groups.other.filter(
                          (n) => !modules.some((m) => m.name === n),
                        ),
                      )}
                    </details>
                  </div>
                  <div className="featureGroup">
                    <h3>Custom</h3>
                    <p>
                      Create your own section and add its fields in the next
                      step.
                    </p>
                    {list(groups.custom)}
                  </div>
                  <div className="line">
                    <label>
                      Custom feature
                      <input
                        maxLength={70}
                        value={custom}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustom();
                          }
                        }}
                        onChange={(e) => write(e.target.value)}
                      />
                    </label>
                    <button type="button" onClick={addCustom}>
                      <Plus size={16} />
                      Add
                    </button>
                  </div>
                </>
              )}
              {step === 3 && (
                <>
                  <p>
                    Viewing is always available for selected features. Choose
                    which changes to allow.
                  </p>
                  {active.map((m) => (
                    <details
                      key={m.name}
                      open={active.length === 1 || undefined}
                    >
                      <summary>
                        {m.name} · {actions(m)}
                      </summary>
                      <div className="line">
                        {calculation(m) && (
                          <label>
                            <input
                              type="checkbox"
                              checked={m.calculate !== false}
                              onChange={(e) =>
                                update(m, { calculate: e.target.checked })
                              }
                            />
                            {calculation(m)}
                          </label>
                        )}
                        {(["add", "edit"] as const).map((k) => (
                          <label key={k}>
                            <input
                              type="checkbox"
                              checked={m[k] !== false}
                              onChange={(e) =>
                                update(m, { [k]: e.target.checked })
                              }
                            />
                            {k === "add" ? "Add" : "Edit"} records
                          </label>
                        ))}
                      </div>
                      {m.fields.map((f, i) =>
                        i <
                        (initial?.modules.find(
                          (x) => x.name === m.name && settings,
                        )?.fields.length ??
                          collection(m.name).fields.length) ? (
                          <p key={i}>
                            {f.name} · {f.type}
                          </p>
                        ) : (
                          <div className="pair" key={i}>
                            <input
                              aria-label="Field name"
                              placeholder="Field name"
                              maxLength={70}
                              value={f.name}
                              onChange={(e) =>
                                update(m, {
                                  fields: m.fields.map((x) =>
                                    x === f
                                      ? { ...f, name: e.target.value }
                                      : x,
                                  ),
                                })
                              }
                            />
                            <select
                              aria-label="Field type"
                              value={f.type}
                              onChange={(e) =>
                                update(m, {
                                  fields: m.fields.map((x) =>
                                    x === f
                                      ? { ...f, type: e.target.value }
                                      : x,
                                  ),
                                })
                              }
                            >
                              <option>text</option>
                              <option>number</option>
                              <option>date</option>
                            </select>
                          </div>
                        ),
                      )}
                      <div className="line">
                        <button
                          type="button"
                          disabled={m.fields.length >= 30}
                          onClick={() =>
                            update(m, {
                              fields: [
                                ...m.fields,
                                {
                                  name: "New field",
                                  type: "text",
                                  required: false,
                                },
                              ],
                            })
                          }
                        >
                          Add field
                        </button>
                        {m.fields.length >
                          (settings
                            ? (initial?.modules.find((x) => x.name === m.name)
                                ?.fields.length ??
                              collection(m.name).fields.length)
                            : collection(m.name).fields.length) && (
                          <button
                            type="button"
                            onClick={() =>
                              update(m, { fields: m.fields.slice(0, -1) })
                            }
                          >
                            Undo last field
                          </button>
                        )}
                      </div>
                    </details>
                  ))}
                </>
              )}
              {step === 4 && (
                <>
                  {details.logo && (
                    <img src={details.logo} width="64" alt="Business logo" />
                  )}
                  <h3>{d.name}</h3>
                  <p>
                    {[d.category, details.country, details.currency]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p>
                    {[
                      details.ownerName,
                      details.phone,
                      details.address,
                      details.contact,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {active.map((m) => (
                    <div key={m.name}>
                      <b>{m.name}</b> · {group(m.name)} · {actions(m)}
                      <p>{m.fields.map((f) => f.name).join(", ")}</p>
                    </div>
                  ))}
                </>
              )}
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <div className="bar">
              {step > (settings ? 2 : 0) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => move(step - 1)}
                >
                  Back
                </button>
              )}
              <button className="cta" disabled={busy}>
                {busy
                  ? "Saving…"
                  : step === 4
                    ? settings
                      ? "Save settings"
                      : "Open dashboard"
                    : "Continue"}
                <ArrowRight size={17} />
              </button>
            </div>
          </form>
        </section>
      </main>
    </>
  );
}
