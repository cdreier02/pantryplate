/* Which calendar week the plan is for.

   The plan grid is Monday to Sunday with no dates, so on its own it can't say
   whether it is this week's plan or one from months ago. The stamp answers that:

     meals:planWeek = { week: 'YYYY-MM-DD' (that Monday), at: ms, by: profile id,
                        grid: [{ dinner, flex } x 7] }

   It is written only when a person sets or changes the plan, never on load, on
   sync or for the auto-built starter week, so `at` always means "someone chose
   this then". The grid is a copy of what was chosen: anything that reads the
   stamp (the food log on the same phone does) gets the week and the meals in
   one piece, and an older version of the app on another device, which doesn't
   know the stamp, can't make it describe a plan nobody picked a week for. */

export const PLAN_WEEK_KEY = "meals:planWeek";

const pad = (n) => String(n).padStart(2, "0");
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

// Local dates throughout: a week starts at midnight where the person is.
export function mondayOf(date = new Date()) {
  return isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7)));
}
export function addDays(iso, n) {
  const d = fromIso(iso);
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

const ISO = /^\d{4}-\d\d-\d\d$/;
const slot = (v) => (typeof v === "string" && v ? v : null);
const gridOf = (grid) => grid.map((d) => ({ dinner: slot(d?.dinner), flex: slot(d?.flex) }));

/** The stored stamp if it is one, else null. */
export function readStamp(raw) {
  if (!raw || typeof raw !== "object" || !ISO.test(raw.week) || !Number.isFinite(raw.at)) return null;
  if (!Array.isArray(raw.grid) || raw.grid.length !== 7) return null;
  return { week: raw.week, at: raw.at, by: typeof raw.by === "string" ? raw.by : "", grid: gridOf(raw.grid) };
}

export function sameGrid(a, b) {
  return JSON.stringify(gridOf(a)) === JSON.stringify(gridOf(b));
}

/** A new stamp for `plan`. Always later than the one it replaces, even if the clock went back. */
export function makeStamp(plan, week, by, prev, now = Date.now()) {
  return { week, at: Math.max(now, (prev?.at ?? 0) + 1), by: by || "", grid: gridOf(plan.grid) };
}

/** The week an edit belongs to: the stamped week while it hasn't passed, otherwise this week. */
export function weekForEdit(stamp, today = new Date()) {
  const now = mondayOf(today);
  return stamp && stamp.week >= now ? stamp.week : now;
}

/**
 * Where the plan stands today:
 *   none     no week was ever chosen
 *   changed  the plan differs from what the week was chosen for (edited by an older version elsewhere)
 *   past     its week is over
 *   this | next | later
 */
export function weekState(stamp, plan, today = new Date()) {
  if (!stamp || !plan || !Array.isArray(plan.grid) || plan.grid.length !== 7) return "none";
  if (!sameGrid(stamp.grid, plan.grid)) return "changed";
  const now = mondayOf(today);
  if (stamp.week < now) return "past";
  if (stamp.week === now) return "this";
  return stamp.week === addDays(now, 7) ? "next" : "later";
}

const MONTH_DAY = { month: "short", day: "numeric" };
/** "Dec 28 to Jan 3" */
export function weekRange(week) {
  const a = fromIso(week), b = fromIso(addDays(week, 6));
  return `${a.toLocaleDateString("en-US", MONTH_DAY)} to ${b.toLocaleDateString("en-US", MONTH_DAY)}`;
}
/** "Monday, January 4" for day `i` (Monday = 0) of that week. */
export function dayLong(week, i = 0) {
  return fromIso(addDays(week, i)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}
/** "Dec 28" for day `i` of that week. */
export function dayShort(week, i) {
  return fromIso(addDays(week, i)).toLocaleDateString("en-US", MONTH_DAY);
}

/**
 * When a synced copy arrives: true if the plan here was chosen later than the
 * one arriving, so a device that was offline with an old plan can't put it back.
 */
export function keepLocalPlan(localStamp, remoteStamp) {
  const mine = readStamp(localStamp), theirs = readStamp(remoteStamp);
  return !!mine && !!theirs && mine.at > theirs.at;
}
