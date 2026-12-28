export const tiers = {
  Starter: { features: 5, seats: 2 },
  Growth: { features: 12, seats: 8 },
  Business: { features: 20, seats: 25 },
};
export type Tier = keyof typeof tiers;
export type Cycle = "Monthly" | "Annual";
export const prices = { Starter: 0, Growth: 1500, Business: 3500 };
type Rates = typeof prices;
export type Subscription = {
  tier: Tier;
  cycle: Cycle;
  start: string;
  trial: boolean;
  usedTrial: boolean;
  cancelOn?: string;
  rates: Rates;
  history: { day: string; description: string }[];
};
export type Change =
  | { type: "choose"; tier: Tier; cycle: Cycle }
  | { type: "trial" | "cancel" | "resume" }
  | { type: "rates"; growth: number; business: number };
type Workspace = {
  subscription?: Subscription;
  modules: { enabled?: boolean }[];
  team?: { active: boolean }[];
};
export function amount(rates: Rates, tier: Tier, cycle: Cycle) {
  return rates[tier] * (cycle === "Annual" ? 10 : 1);
}
function plusDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function anniversary(start: string, n: number) {
  const d = new Date(start + "T00:00:00Z"),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n + 1);
  d.setUTCDate(0);
  d.setUTCDate(Math.min(day, d.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
export function status(s: Subscription | undefined, today: string) {
  const expired =
    (s?.trial && plusDays(s.start, 14) <= today) ||
    (s?.cancelOn && s.cancelOn <= today);
  const tier: Tier | undefined = expired ? "Starter" : s?.tier;
  const trial = !!s?.trial && !expired;
  const cycle: Cycle = tier === "Starter" ? "Monthly" : (s?.cycle ?? "Monthly");
  let next = "";
  if (s && tier !== "Starter") {
    const months =
      (Number(today.slice(0, 4)) - Number(s.start.slice(0, 4))) * 12 +
      Number(today.slice(5, 7)) -
      Number(s.start.slice(5, 7));
    const step = cycle === "Monthly" ? 1 : 12,
      elapsed = Math.floor(months / step) * step;
    const candidate = anniversary(s.start, elapsed);
    next = trial
      ? plusDays(s.start, 14)
      : (s.cancelOn ??
        (candidate > today ? candidate : anniversary(s.start, elapsed + step)));
  }
  return {
    tier,
    trial,
    cycle,
    next,
    cancelling: !!s?.cancelOn && !expired,
    rates: s?.rates ?? prices,
  };
}
export function changePlan(
  prev: Subscription | undefined,
  change: Change,
  today: string,
): Subscription {
  const now = status(prev, today);
  const s: Subscription = {
    tier: now.tier ?? "Starter",
    cycle: now.cycle,
    start: prev?.start ?? today,
    usedTrial: prev?.usedTrial ?? false,
    trial: now.trial,
    rates: now.rates,
    history: prev?.history ?? [],
    cancelOn: now.cancelling ? now.next : undefined,
  };
  let description = "";
  switch (change.type) {
    case "choose":
      if (
        !Object.hasOwn(tiers, change.tier) ||
        !["Monthly", "Annual"].includes(change.cycle)
      )
        throw Error("Unknown plan or billing period.");
      s.tier = change.tier;
      s.cycle = s.tier === "Starter" ? "Monthly" : change.cycle;
      s.start = today;
      s.trial = false;
      delete s.cancelOn;
      description =
        s.tier === "Starter"
          ? "Switched to Starter"
          : s.tier +
            " · " +
            s.cycle +
            " · LKR " +
            amount(s.rates, s.tier, s.cycle);
      break;
    case "trial":
      if (s.usedTrial || s.tier !== "Starter")
        throw Error("Trial unavailable.");
      s.usedTrial = true;
      s.trial = true;
      s.tier = "Business";
      s.start = today;
      description = "Started 14-day Business trial";
      break;
    case "cancel":
      if (s.tier === "Starter" || s.trial || s.cancelOn)
        throw Error("No renewal to cancel.");
      s.cancelOn = now.next;
      description = "Scheduled Starter for " + now.next;
      break;
    case "resume":
      if (!s.cancelOn) throw Error("No scheduled cancellation.");
      delete s.cancelOn;
      description = "Resumed " + s.tier;
      break;
    case "rates":
      if (
        !prev ||
        ![change.growth, change.business].every(
          (n) => Number.isSafeInteger(n) && n > 0 && n <= 10000000,
        ) ||
        change.business <= change.growth
      )
        throw Error("Enter positive whole prices with Business above Growth.");
      s.rates = {
        Starter: 0,
        Growth: change.growth,
        Business: change.business,
      };
      description =
        "Edited demo prices · Growth " +
        change.growth +
        " / Business " +
        change.business;
      break;
    default:
      throw Error("Unknown plan change.");
  }
  s.history = [{ day: today, description }, ...s.history];
  return s;
}
export function usage(b: Workspace) {
  return {
    features: b.modules.filter((m) => m.enabled !== false).length,
    seats: b.team?.filter((e) => e.active).length ?? 0,
  };
}
export function guard(before: Workspace, after: Workspace, today: string) {
  const tier = status(before.subscription, today).tier;
  if (!tier) return;
  const a = usage(before),
    b = usage(after);
  for (const key of ["features", "seats"] as const) {
    if (b[key] > tiers[tier][key] && b[key] > a[key])
      throw Error(
        tier +
          " allows " +
          tiers[tier][key] +
          " " +
          key +
          ". Reduce usage or change your plan in Subscription.",
      );
  }
}
export function planReminder(
  s: Subscription | undefined,
  today: string,
  days: number,
  actor: string,
) {
  if (actor || !s) return;
  const current = status(s, today);
  if (!current.next || current.next > plusDays(today, days)) return;
  const detail = current.trial
    ? "Trial ends · returns to Starter"
    : current.cancelling
      ? "Scheduled switch to Starter"
      : "Simulated plan renewal";
  return {
    id: "plan:" + current.next + detail + current.tier,
    source: "Subscription",
    name: current.tier + " plan",
    detail,
    date: current.next,
    urgent: current.next <= plusDays(today, 1),
  };
}
