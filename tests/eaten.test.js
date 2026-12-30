import test from "node:test";
import assert from "node:assert/strict";
import { eatenOf } from "../src/eaten.js";

const meal = { id: "tj-paneer-tikka-masala", name: "Trader Joe's Paneer Tikka Masala" };

test("a meal is eaten when an entry names its recipe, or has no recipe and the same name", () => {
  const entries = [
    { id: "c", what: "Something else", time: "12:00" },
    { id: "b", food: "pp:tj-paneer-tikka-masala", what: "Renamed in the food log", qty: 2, time: "19:00" },
    { id: "a", what: "trader joes  paneer tikka masala", kcal: 400, time: "13:05" },
    { id: "d", food: "my:1", what: "Trader Joe's Paneer Tikka Masala", time: "20:00" },
  ];
  const mine = eatenOf(entries, meal);
  assert.deepEqual(mine.map((e) => e.id), ["a", "b"]);
  // the one found by name can be changed like the others
  assert.equal(mine[0].food, "pp:tj-paneer-tikka-masala");
  assert.equal(entries[2].food, undefined);
});

test("nothing is eaten on an empty day, and a meal without a name matches nothing by name", () => {
  assert.deepEqual(eatenOf([], meal), []);
  assert.deepEqual(eatenOf([{ id: "x", what: "", time: "08:00" }], { id: "m", name: "" }), []);
});
