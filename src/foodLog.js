/* The food log on the same phone, when there is one.

   The food log is a separate app at the same address. It publishes a small page,
   /food-log/bridge.html, that this app loads in a hidden frame and sends messages
   to: "this was eaten", "undo that", "what was eaten today". The food log keeps
   its own data; nothing about eating is stored by this app or goes to its cloud
   profile, and what comes back is held in memory only.

   All of this is off unless the food log has been opened on this device at least
   once (it leaves the key fl:device behind). For everyone else no frame is loaded
   and nothing new appears. */
import { useCallback, useEffect, useRef, useState } from "react";

const BRIDGE_URL = new URL("../food-log/bridge.html", new URL(import.meta.env.BASE_URL, window.location.href)).href;
const WAIT_MS = 8000;

/** True if the food log has been used on this device. */
export function foodLogHere() {
  try { return window.localStorage.getItem("fl:device") !== null; } catch { return false; }
}

let frame = null;
let ready = false;
let nextId = 1;
const pending = new Map();   // id -> { resolve, reject, timer }
const waiting = new Set();   // calls made before the bridge said it was ready
const listeners = new Set(); // told "ready" and "changed"

function onMessage(e) {
  if (e.origin !== window.location.origin || !frame || e.source !== frame.contentWindow) return;
  const m = e.data;
  if (!m || m.fl !== 1) return;
  if (m.type === "ready") {
    // Also arrives a second time if the food log updated itself and restarted the page in the frame.
    ready = true;
    for (const go of [...waiting]) go();
    listeners.forEach((f) => f("ready"));
  } else if (m.type === "changed") {
    listeners.forEach((f) => f("changed"));
  } else if (pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    clearTimeout(p.timer);
    if (m.ok) p.resolve(m); else p.reject(new Error(m.error || "failed"));
  }
}

function load() {
  if (frame) return;
  window.addEventListener("message", onMessage);
  frame = document.createElement("iframe");
  frame.hidden = true;
  frame.title = "Food log connection";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.src = BRIDGE_URL;
  document.body.appendChild(frame);
}

/** Calls back with "ready" (now, if it already is) and "changed". Returns a function that stops it. */
export function listen(fn) {
  load();
  listeners.add(fn);
  if (ready) fn("ready");
  return () => listeners.delete(fn);
}

/**
 * Sends one request. Waits for the bridge if it is still starting; rejects after
 * eight seconds with no answer (an older food log can't answer at all), and the
 * caller can simply try again later with the same arguments.
 */
export function ask(type, payload = {}) {
  load();
  return new Promise((resolve, reject) => {
    const id = "pp" + nextId++;
    const go = () => {
      waiting.delete(go);
      if (!pending.has(id)) return; // already timed out
      frame.contentWindow.postMessage({ fl: 1, id, type, ...payload }, window.location.origin);
    };
    const timer = setTimeout(() => { pending.delete(id); waiting.delete(go); reject(new Error("no answer")); }, WAIT_MS);
    pending.set(id, { resolve, reject, timer });
    if (ready) go(); else waiting.add(go);
  });
}

const pad = (n) => String(n).padStart(2, "0");
const clockNow = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const newId = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

/** "18:42" -> "6:42 PM" */
export function clock12(t) {
  const m = /^(\d\d):(\d\d)$/.exec(t || "");
  if (!m) return "";
  const h = Number(m[1]);
  return (h % 12 || 12) + ":" + m[2] + (h < 12 ? " AM" : " PM");
}

/** "1 serving", "1½ servings", "2 servings" */
export function servingsText(q) {
  const whole = Math.floor(q), half = q - whole >= 0.5;
  const n = (whole || !half ? String(whole) : "") + (half ? "½" : "");
  return n + (q === 1 ? " serving" : " servings");
}

const EMPTY = { entries: [], corrections: {} };

/**
 * What the screens need: whether to show anything, what was eaten on `date`,
 * the food log's own numbers for a recipe where it has them, and the three
 * things a person can do. `status` is "off" (no food log here), "starting",
 * "on", or "away" (it didn't answer; controls are hidden until it does).
 */
export function useFoodLog(date) {
  const [here] = useState(foodLogHere);
  const [status, setStatus] = useState(here ? "starting" : "off");
  const [day, setDay] = useState(EMPTY);
  const [, redraw] = useState(0);
  const dateRef = useRef(date);
  dateRef.current = date;
  const seq = useRef(0);
  // A tap shows at once. Each change still on its way is replayed over whatever the
  // food log last reported, so an answer that was already in flight can't undo it.
  const ops = useRef([]);

  const refresh = useCallback(() => {
    const n = ++seq.current, d = dateRef.current;
    return ask("state", { date: d }).then((s) => {
      if (n !== seq.current || d !== dateRef.current) return; // a newer answer is on its way
      const corrections = s.corrections && typeof s.corrections === "object" ? s.corrections : {};
      // The same corrections keep the same object, so the meal list isn't rebuilt on every answer.
      setDay((cur) => ({ entries: Array.isArray(s.entries) ? s.entries : [], corrections: JSON.stringify(cur.corrections) === JSON.stringify(corrections) ? cur.corrections : corrections }));
      setStatus("on");
    }, () => { if (n === seq.current) setStatus((cur) => (cur === "on" ? cur : "away")); });
  }, []);

  useEffect(() => {
    if (!here) return undefined;
    const stop = listen(() => { refresh(); });
    refresh();
    const onShow = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { stop(); document.removeEventListener("visibilitychange", onShow); };
  }, [here, refresh]);

  // A new day: yesterday's entries are no longer "today".
  useEffect(() => { if (here) { setDay(EMPTY); refresh(); } }, [here, date, refresh]);

  const send = useCallback((op, type, payload) => {
    ops.current = [...ops.current, op];
    redraw((n) => n + 1);
    const done = () => { ops.current = ops.current.filter((x) => x !== op); redraw((n) => n + 1); };
    // The list is read again before the change stops being replayed, so it never flickers back.
    return ask(type, payload).then(() => refresh().then(done), (e) => { done(); refresh(); throw e; });
  }, [refresh]);

  /** Logs one meal as eaten now. Rejects if the food log didn't take it. */
  const eat = useCallback((meal, qty = 1) => {
    const entryId = newId(), time = clockNow(), food = "pp:" + meal.id;
    const shown = { id: entryId, food, what: meal.name, qty, kcal: null, time };
    return send((list) => (list.some((x) => x.id === entryId) ? list : [...list, shown]), "log", { entryId, entry: { food, qty, date: dateRef.current, time } });
  }, [send]);

  /** Changes how many servings an entry was. */
  const setQty = useCallback((entry, qty) => {
    const kcal = entry.kcal != null && entry.qty ? Math.round((entry.kcal / entry.qty) * qty) : entry.kcal;
    return send((list) => list.map((x) => (x.id === entry.id ? { ...x, qty, kcal } : x)), "log", { entryId: entry.id, entry: { food: entry.food, qty, date: dateRef.current, time: entry.time } });
  }, [send]);

  const undo = useCallback((entry) => send((list) => list.filter((x) => x.id !== entry.id), "unlog", { entryId: entry.id }), [send]);

  const entries = ops.current.reduce((list, op) => op(list), day.entries);
  return { here, status, entries, corrections: day.corrections, eat, setQty, undo };
}

/** Today's entries for one meal, oldest first. */
export function eatenOf(entries, mealId) {
  const food = "pp:" + mealId;
  return entries.filter((e) => e.food === food).sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/**
 * The meal with the food log's own numbers where it has been corrected there.
 * Applied in memory on this device only: it is never saved with the meal.
 */
export function withCorrection(meal, corrections) {
  const c = corrections && corrections["pp:" + meal.id];
  if (!c) return meal;
  const num = (v, old) => (typeof v === "number" && isFinite(v) ? Math.round(v) : old);
  const next = { ...meal, cal: num(c.kcal, meal.cal), protein: num(c.protein, meal.protein), fiber: num(c.fiber, meal.fiber) };
  if (next.cal === meal.cal && next.protein === meal.protein && next.fiber === meal.fiber) return meal;
  next.corrected = true;
  return next;
}
