import React from "react";
import { Check, Minus, Plus, Utensils } from "lucide-react";
import { clock12, eatenOf, servingsText } from "./foodLog.js";

/* "Ate this" for one meal, and what it turns into once it has been eaten today:
   the time, a way to change the servings, and an undo. Only drawn when the food
   log is on this phone (see foodLog.js). One tap logs one serving, now. */
export default function EatRow({ meal, log, onFail }) {
  const mine = eatenOf(log.entries, meal.id);
  const last = mine[mine.length - 1];
  const fail = () => onFail && onFail("That did not reach your food log. Try again.");

  if (!last) {
    return (
      <button className="pp-eat" onClick={() => log.eat(meal).catch(fail)}>
        <Utensils size={15} strokeWidth={2.2} /> Ate this
      </button>
    );
  }

  const q = Number(last.qty) > 0 ? Number(last.qty) : 1;
  const when = clock12(last.time);
  return (
    <div className="pp-eaten" role="group" aria-label={`${meal.name}, eaten`}>
      <div className="pp-eaten-top">
        <b><Check size={14} strokeWidth={3} /> {mine.length > 1 ? `Eaten ${mine.length} times, last at ${when}` : `Eaten, ${when}`}</b>
        <button className="pp-eaten-undo" onClick={() => log.undo(last).catch(fail)}>Undo</button>
      </div>
      <div className="pp-eaten-qty">
        <button aria-label="Half a serving less" disabled={q <= 0.5} onClick={() => log.setQty(last, q - 0.5).catch(fail)}>
          <Minus size={16} strokeWidth={2.6} />
        </button>
        <span aria-live="polite">{servingsText(q)}{last.kcal != null ? `, about ${Math.round(last.kcal)} kcal` : ""}</span>
        <button aria-label="Half a serving more" disabled={q >= 10} onClick={() => log.setQty(last, q + 0.5).catch(fail)}>
          <Plus size={16} strokeWidth={2.6} />
        </button>
      </div>
    </div>
  );
}
