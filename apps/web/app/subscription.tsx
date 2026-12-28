import { useState } from "react";
import { Check, CalendarDays } from "lucide-react";
import {
  status,
  tiers,
  amount,
  usage,
  type Change,
  type Tier,
  type Cycle,
} from "./plans";
import type { Space } from "./workspace";
const money = (n: number) => "LKR " + n.toLocaleString("en-US");
export default function Plans({
  space,
  today,
  save,
}: {
  space: Space;
  today: string;
  save: (change: Change) => void;
}) {
  const s = space.subscription,
    now = status(s, today),
    used = usage(space);
  const [cycle, setCycle] = useState<Cycle>(now.cycle),
    [pending, select] = useState<Change>(),
    [message, show] = useState("");
  const limits = now.tier ? tiers[now.tier] : null;
  const tier =
    pending?.type === "choose"
      ? pending.tier
      : pending?.type === "trial"
        ? "Business"
        : pending?.type === "cancel"
          ? "Starter"
          : undefined;
  const excess =
    tier &&
    (used.features > tiers[tier].features || used.seats > tiers[tier].seats);
  const description =
    pending?.type === "choose"
      ? tier +
        " starts today at " +
        money(amount(now.rates, pending.tier, pending.cycle)) +
        (tier === "Starter"
          ? "."
          : " per " + (pending.cycle === "Annual" ? "year." : "month."))
      : pending?.type === "trial"
        ? "Business starts today. After 14 days you return to Starter automatically."
        : pending?.type === "cancel"
          ? "Keep your current plan through this period. Switch to Starter on " +
            now.next +
            "."
          : pending?.type === "resume"
            ? "Keep your plan and restore simulated renewals."
            : "Apply these monthly demo prices to this business only. Annual prices will update too.";
  function confirm() {
    if (!pending) return;
    try {
      save(pending);
      select(undefined);
      show("Subscription preview updated.");
    } catch (e) {
      show((e as Error).message);
      select(undefined);
    }
  }
  return (
    <div className="plans">
      <div className="dashTitle">
        <h1>Subscription</h1>
        <b>Local simulation</b>
      </div>
      <p>
        Sample prices in Sri Lankan rupees. No payment details, charges or real
        subscriptions. All plans include the same business tools.
      </p>
      <section className="planCurrent">
        <div>
          <small>CURRENT PLAN</small>
          <h2>
            {now.tier ?? "Local demo"}
            {now.trial ? " trial" : ""}
          </h2>
          {now.next ? (
            <p>
              <CalendarDays />{" "}
              {now.trial || now.cancelling
                ? "Returns to Starter"
                : "Simulated renewal"}{" "}
              · {now.next}
            </p>
          ) : (
            <p>
              {now.tier
                ? "Free · No renewal"
                : "Plan limits start when you select a plan."}
            </p>
          )}
          {now.next && !now.trial && (
            <button
              onClick={() =>
                select({ type: now.cancelling ? "resume" : "cancel" })
              }
            >
              {now.cancelling ? "Resume plan" : "Cancel renewal"}
            </button>
          )}
        </div>
        <div>
          {(["features", "seats"] as const).map((k) => (
            <div key={k}>
              <span>
                {k === "features" ? "Enabled features" : "Active employees"} ·{" "}
                {used[k]}
                {limits ? " / " + limits[k] : ""}
              </span>
              {limits && (
                <progress
                  value={Math.min(used[k], limits[k])}
                  max={limits[k]}
                />
              )}{" "}
              {limits && used[k] > limits[k] && (
                <p>Above limit. Existing access is preserved.</p>
              )}
            </div>
          ))}
        </div>
      </section>
      {message && <p role="status">{message}</p>}
      <div className="dashTitle">
        <h2>Compare plans</h2>
        <div className="switchCycle">
          {(["Monthly", "Annual"] as const).map((c) => (
            <button
              key={c}
              aria-pressed={c === cycle}
              onClick={() => setCycle(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="planGrid">
        {(Object.keys(tiers) as Tier[]).map((t) => {
          const active =
            now.tier === t &&
            !now.trial &&
            (now.cycle === cycle || t === "Starter");
          return (
            <section key={t} className={active ? "selectedPlan" : ""}>
              <h3>{t}</h3>
              <b>{money(amount(now.rates, t, cycle))}</b>
              <p>
                {t === "Starter"
                  ? "Always free"
                  : cycle === "Annual"
                    ? "Per year · 2 months free"
                    : "Per month"}
              </p>
              <span>
                <Check />
                {tiers[t].features} enabled features
              </span>
              <span>
                <Check />
                {tiers[t].seats} active employees
              </span>
              <button
                disabled={active}
                className="cta"
                onClick={() => select({ type: "choose", tier: t, cycle })}
              >
                {active ? "Current plan" : "Choose " + t}
              </button>
            </section>
          );
        })}
      </div>
      <p>
        The owner does not use an employee seat. Downgrades keep all data and
        existing access. New additions are blocked above the limit.
      </p>
      {(!s || (now.tier === "Starter" && !s.usedTrial)) && (
        <button onClick={() => select({ type: "trial" })}>
          Try Business for 14 days
        </button>
      )}
      {s && (
        <>
          <details>
            <summary>Edit sample prices</summary>
            <form
              key={s.history.length}
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                select({
                  type: "rates",
                  growth: Number(d.get("Growth")),
                  business: Number(d.get("Business")),
                });
              }}
            >
              {(["Growth", "Business"] as const).map((t) => (
                <label key={t}>
                  {t} monthly price (LKR)
                  <input
                    type="number"
                    name={t}
                    required
                    min={1}
                    max={10000000}
                    defaultValue={now.rates[t]}
                  />
                </label>
              ))}
              <button>Review prices</button>
            </form>
          </details>
          <details>
            <summary>Plan history ({s.history.length})</summary>
            {s.history.map((x, i) => (
              <p key={i}>
                {x.day} · {x.description}
              </p>
            ))}
          </details>
        </>
      )}
      {pending && (
        <div className="veil">
          <section role="dialog" aria-label="Confirm plan change">
            <h2>Confirm preview change</h2>
            <p>{description}</p>
            {excess && (
              <p>
                Current usage exceeds the new limit. You can keep your existing
                features and employees.
              </p>
            )}
            <p>No money will be collected.</p>
            <div className="bar">
              <button autoFocus onClick={() => select(undefined)}>
                Back
              </button>
              <button className="cta" onClick={confirm}>
                Confirm change
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
