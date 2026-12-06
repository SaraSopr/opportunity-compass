#!/usr/bin/env node
// Pre-refresh / pre-deploy check of the node files in data/.
//   node kit/check-data.mjs [--today YYYY-MM-DD]
// Exit code 1 if a live node (unitn, trento, delft) has no open call. No dependencies
// (it reuses the topic matcher of compass/js/core.js, so the result is the same as the site's).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTopics, matchesTopic } from "../compass/js/core.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const NODES = ["unitn", "trento", "delft", "tudelft", "qmul", "qmuluni", "waikato", "hkustgz"];
const LIVE = ["unitn", "trento", "delft"];
const SOON = 14, STALE = 30;

const args = process.argv.slice(2);
const i = args.indexOf("--today");
const p2 = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = i >= 0 ? args[i + 1] : `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
if (!/^\d{4}-\d{2}-\d{2}$/.test(today ?? "") || isNaN(Date.parse(today))) {
  console.error("usage: node kit/check-data.mjs [--today YYYY-MM-DD]"); process.exit(2);
}
const day = (s) => Date.parse(`${s}T00:00:00Z`) / 864e5;
const addDays = (s, n) => new Date((day(s) + n) * 864e5).toISOString().slice(0, 10);
// The deadline's own calendar date (as written in the call), like the site does.
const dl = (o) => (typeof o.deadline === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.deadline) ? o.deadline.slice(0, 10) : null);

const lines = [`Data check as of ${today}`, ""];
const calls = []; // open calls on live nodes, for the default topic check
const total = { soon: 0, closed: 0, rolling: 0, stale: 0 };
const empty = [];
let liveEmpty = false;

for (const id of NODES) {
  let d;
  try { d = JSON.parse(readFileSync(join(root, "data", `${id}.json`), "utf8")); }
  catch (e) { lines.push(`${id}: cannot read (${e.message})`, ""); if (LIVE.includes(id)) liveEmpty = true; continue; }
  const ops = d.opportunities ?? [];
  const soon = [], closed = [], rolling = [], stale = [];
  let open = 0;
  for (const o of ops) {
    const date = dl(o);
    if (date === null) { rolling.push(o); open++; }
    else if (day(date) < day(today)) closed.push(o);
    else { open++; if (day(date) - day(today) <= SOON) soon.push(o); }
    const ageDays = o.last_verified ? day(today) - day(o.last_verified.slice(0, 10)) : Infinity;
    if (ageDays > STALE) stale.push([o, ageDays]);
    if (LIVE.includes(id) && (date === null || day(date) >= day(today))) calls.push(o);
  }
  const live = LIVE.includes(id);
  lines.push(`${id}${live ? " [live]" : ""}: ${ops.length} calls, ${open} open`);
  const list = (label, arr, fmt) => { if (arr.length) { lines.push(`  ${label}:`); arr.forEach((x) => lines.push(`    - ${fmt(x)}`)); } };
  list(`closing within ${SOON} days`, soon, (o) => `${o.id}  ${dl(o)} (${day(dl(o)) - day(today)} d)`);
  list("already closed", closed, (o) => `${o.id}  ${dl(o)}`);
  list("rolling (no deadline)", rolling, (o) => o.id);
  list(`last_verified older than ${STALE} days`, stale, ([o, a]) => `${o.id}  ${o.last_verified ?? "missing"}${isFinite(a) ? ` (${a} d)` : ""}`);
  if (open === 0) { lines.push("  ZERO open calls"); empty.push(id); if (live) liveEmpty = true; }
  if (!soon.length && !closed.length && !rolling.length && !stale.length && open > 0) lines.push("  nothing to flag");
  lines.push("");
  total.soon += soon.length; total.closed += closed.length; total.rolling += rolling.length; total.stale += stale.length;
}

// Default topic of the site: when would it show no open calls on the live nodes?
let topicLine;
try {
  const html = readFileSync(join(root, "compass", "index.html"), "utf8");
  const topic = /name="topic" value="([^"]*)"/.exec(html)?.[1] ?? "";
  const hits = calls.filter((c) => matchesTopic(c, parseTopics(topic)));
  if (!hits.length) topicLine = `Default topic "${topic}": no open matching calls on live nodes already at ${today}.`;
  else if (hits.some((c) => dl(c) === null)) topicLine = `Default topic "${topic}": ${hits.length} open matching calls; a rolling call matches, so it never runs dry.`;
  else {
    const last = hits.map(dl).sort().pop();
    topicLine = `Default topic "${topic}": ${hits.length} open matching calls; none left from ${addDays(last, 1)} (last deadline ${last}).`;
  }
} catch (e) { topicLine = `Default topic: not checked (${e.message})`; }
lines.push(topicLine, "");

lines.push(`Summary (${today}): ${total.soon} closing within ${SOON} d, ${total.closed} closed, ${total.rolling} rolling, ${total.stale} stale, ` +
  `zero-open nodes: ${empty.length ? empty.join(", ") : "none"}${liveEmpty ? " - LIVE NODE EMPTY" : ""}`);
console.log(lines.join("\n"));
process.exit(liveEmpty ? 1 : 0);
