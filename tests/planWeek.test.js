import test from "node:test";
import assert from "node:assert/strict";
import {
  mondayOf, addDays, readStamp, makeStamp, weekForEdit, weekState, weekRange, keepLocalPlan, sameGrid,
} from "../src/planWeek.js";

const grid = (d = "chili", f = "oats") => Array.from({ length: 7 }, () => ({ dinner: d, flex: f }));
const plan = (d, f) => ({ dinners: [d], flex: [f], grid: grid(d, f) });
const WED = new Date(2026, 11, 30, 12); // Wednesday, December 30, 2026

test("the week starts on Monday, in local time", () => {
  assert.equal(mondayOf(WED), "2026-12-28");
  assert.equal(mondayOf(new Date(2026, 11, 28, 0, 0, 1)), "2026-12-28"); // Monday just after midnight
  assert.equal(mondayOf(new Date(2027, 0, 3, 23, 59)), "2026-12-28");    // Sunday night
  assert.equal(mondayOf(new Date(2027, 0, 4)), "2027-01-04");
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
  assert.equal(addDays("2027-03-08", 7), "2027-03-15"); // across a daylight-saving change
});

test("a stamp is always later than the one it replaces", () => {
  const a = makeStamp(plan("a", "b"), "2026-12-28", "sam", null, 1000);
  assert.deepEqual(a, { week: "2026-12-28", at: 1000, by: "sam", grid: grid("a", "b") });
  assert.equal(makeStamp(plan("a", "b"), "2026-12-28", "sam", a, 500).at, 1001); // clock went back
  assert.equal(makeStamp(plan("a", "b"), "2026-12-28", "sam", a, 5000).at, 5000);
});

test("what is stored is checked before it is believed", () => {
  assert.equal(readStamp(null), null);
  assert.equal(readStamp({ week: "next", at: 1, grid: grid() }), null);
  assert.equal(readStamp({ week: "2026-12-28", at: "1", grid: grid() }), null);
  assert.equal(readStamp({ week: "2026-12-28", at: 1, grid: [] }), null);
  assert.equal(readStamp({ week: "2026-12-28", at: 1, grid: grid() }).by, "");
  const odd = readStamp({ week: "2026-12-28", at: 1, grid: [{}, null, { dinner: 3 }, {}, {}, {}, { dinner: "x" }] });
  assert.deepEqual(odd.grid[2], { dinner: null, flex: null });
  assert.deepEqual(odd.grid[6], { dinner: "x", flex: null });
});

test("where the plan stands", () => {
  const p = plan("a", "b");
  const s = (week) => makeStamp(p, week, "sam", null, 1);
  assert.equal(weekState(null, p, WED), "none");
  assert.equal(weekState(s("2026-12-28"), null, WED), "none");
  assert.equal(weekState(s("2026-12-21"), p, WED), "past");
  assert.equal(weekState(s("2026-12-28"), p, WED), "this");
  assert.equal(weekState(s("2027-01-04"), p, WED), "next");
  assert.equal(weekState(s("2027-01-11"), p, WED), "later");
  assert.equal(weekState(s("2026-12-28"), plan("c", "b"), WED), "changed");
  // next week becomes this week when Monday comes
  assert.equal(weekState(s("2027-01-04"), p, new Date(2027, 0, 4, 0, 1)), "this");
});

test("an empty slot and a missing one are the same plan", () => {
  assert.ok(sameGrid([{ dinner: "a" }], [{ dinner: "a", flex: null }]));
  assert.ok(!sameGrid([{ dinner: "a", flex: "b" }], [{ dinner: "a", flex: null }]));
});

test("an edit stays in its week until that week is over", () => {
  const p = plan("a", "b");
  assert.equal(weekForEdit(null, WED), "2026-12-28");
  assert.equal(weekForEdit(makeStamp(p, "2026-12-21", "", null, 1), WED), "2026-12-28");
  assert.equal(weekForEdit(makeStamp(p, "2026-12-28", "", null, 1), WED), "2026-12-28");
  assert.equal(weekForEdit(makeStamp(p, "2027-01-04", "", null, 1), WED), "2027-01-04");
});

test("a later choice here is kept over an older one arriving", () => {
  const p = plan("a", "b");
  const old = makeStamp(p, "2026-12-28", "", null, 100), fresh = makeStamp(p, "2026-12-28", "", null, 200);
  assert.equal(keepLocalPlan(fresh, old), true);
  assert.equal(keepLocalPlan(old, fresh), false);
  assert.equal(keepLocalPlan(fresh, undefined), false); // an older version of the app sent it: take its plan
  assert.equal(keepLocalPlan(null, old), false);
});

test("the week reads as a range", () => {
  assert.equal(weekRange("2026-12-28"), "Dec 28 to Jan 3");
});
