import Workflows from "./workflows";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  Users,
  CalendarDays,
  Layers,
  Truck,
  Car,
  BookOpen,
  ReceiptText,
  Plus,
  SlidersHorizontal,
  RefreshCw,
  Flower2,
  Wrench,
} from "lucide-react";
import {
  group,
  calculation,
  allowed,
  type Feature,
  type Setup,
} from "../../api/src/catalog";
import { highlights, type Summary } from "../../api/src/overview";
const icons: Record<string, typeof Users> = {
  Members: Users,
  Customers: Users,
  Students: Users,
  Clients: Users,
  Teachers: Users,
  Trainers: Users,
  Products: Boxes,
  Equipment: Boxes,
  Fragrances: Flower2,
  Orders: ReceiptText,
  Suppliers: Truck,
  Vehicles: Car,
  Bookings: CalendarDays,
  Appointments: CalendarDays,
  Courses: BookOpen,
  Repairs: Wrench,
};
function icon(name: string) {
  return Object.hasOwn(icons, name) ? icons[name] : Layers;
}
export default function Dashboard({
  space,
  actor,
  local,
  load,
  open,
  settings,
}: {
  actor: string;
  local: boolean;
  space: { id: string } & Pick<
    Setup,
    "name" | "category" | "details" | "modules"
  >;
  load: (day: string) => Promise<Summary[]>;
  open: (i: number, add?: boolean) => void;
  settings: () => void;
}) {
  const [data, set] = useState<Summary[]>(),
    [error, fail] = useState(false),
    [refresh, retry] = useState(0);
  const now = new Date(),
    today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  useEffect(() => {
    let live = true;
    fail(false);
    set(undefined);
    load(today)
      .then((result) => {
        if (live) set(result);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [space, refresh, today]);
  const features = space.modules.filter((m) => allowed(m, "view"));
  const go = (name: string, add = false) =>
    open(
      space.modules.findIndex((m) => m.name === name),
      add,
    );
  const metrics = highlights(space.category, data ?? []);
  return (
    <div className="dash">
      <div className="dashTitle">
        <div>
          <h1>{space.name}</h1>
          <p>
            {now.toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <button onClick={() => retry(refresh + 1)}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <h2>Overview</h2>
      {error ? (
        <p role="alert">Couldn’t load totals. Refresh to try again.</p>
      ) : !data ? (
        <p role="status">Loading totals…</p>
      ) : (
        <div className="numbers">
          {metrics.map((k) => {
            const Icon = icon(k.name);
            return (
              <button key={k.name + k.label} onClick={() => go(k.name)}>
                <span>
                  <Icon />
                  {k.label}
                  <ArrowUpRight />
                </span>
                <b>
                  {k.money && space.details?.currency && (
                    <em>{space.details.currency} </em>
                  )}
                  {k.value === null
                    ? "—"
                    : k.value.toLocaleString("en-US", {
                        maximumFractionDigits: k.money ? 2 : 3,
                      })}
                </b>
                <span>{k.note}</span>
              </button>
            );
          })}
        </div>
      )}
      {local && (
        <Workflows
          actor={actor}
          business={space}
          today={today}
          currency={space.details?.currency}
          open={open}
          settings={settings}
          refresh={() => retry((x) => x + 1)}
        />
      )}
      {!features.length && <p>No features are assigned to this employee.</p>}
      <section className="featureList">
        <div className="dashTitle">
          <h2>Business features</h2>
          {!actor && (
            <button onClick={settings}>
              <SlidersHorizontal />
              Customize
            </button>
          )}
        </div>
        <div className="featureRow captions">
          <span>Feature</span>
          <span>Records</span>
          <span>Available functions</span>
          <span />
        </div>
        {features.map((m) => {
          const Icon = icon(m.name),
            stat = data?.find((s) => s.name === m.name);
          return (
            <div className="featureRow" key={m.name}>
              <button className="featureName" onClick={() => go(m.name)}>
                <Icon />
                <span>
                  {m.name}
                  <small>
                    <strong className="origin">{group(m.name)}</strong> · {""}
                    {m.fields
                      .slice(1, 4)
                      .map((f) => f.name)
                      .join(" · ") || m.fields[0]?.name}
                  </small>
                </span>
              </button>
              <b>
                {stat?.count.toLocaleString() ?? "—"}
                <span>{stat?.count === 1 ? " record" : " records"}</span>
              </b>
              <div className="functions">
                {[
                  "View",
                  "Search",
                  allowed(m, "add") && "Add",
                  allowed(m, "edit") && "Edit",
                  !actor && "Add field",
                  m.calculate !== false && calculation(m),
                ]
                  .filter(Boolean)
                  .map((f) => (
                    <span key={String(f)}>{f}</span>
                  ))}
              </div>
              <div className="quick">
                {allowed(m, "add") && (
                  <button
                    title={"Add record to " + m.name}
                    aria-label={"Add record to " + m.name}
                    onClick={() => go(m.name, true)}
                  >
                    <Plus />
                  </button>
                )}
                <button
                  title={"Open " + m.name}
                  aria-label={"Open " + m.name}
                  onClick={() => go(m.name)}
                >
                  <ArrowUpRight />
                </button>
              </div>
            </div>
          );
        })}
      </section>
      {data?.some((s) => s.count > 0) && (
        <section className="recent">
          <h2>Latest entries by feature</h2>
          {data
            .filter((s) => s.count)
            .map((s) => (
              <button key={s.name} onClick={() => go(s.name)}>
                <b>{s.name}</b>
                <span>{s.latest.join(" · ")}</span>
                <ArrowUpRight />
              </button>
            ))}
        </section>
      )}
    </div>
  );
}
