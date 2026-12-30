/* Which of today's food log entries are one recipe. Plain data, so it can be tested alone. */

// "Trader Joe's" and "trader joes" are the same words (the food log compares names the same way).
const words = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();

/**
 * Today's entries for one meal, oldest first. An entry counts if it names this
 * recipe, or has no recipe at all and the same name: one typed in the food log
 * by an older version, or written by Claude at a check-in.
 */
export function eatenOf(entries, meal) {
  const food = "pp:" + meal.id, name = words(meal.name);
  return entries
    .filter((e) => e.food === food || (!e.food && name && words(e.what) === name))
    .map((e) => (e.food ? e : { ...e, food }))
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
}
