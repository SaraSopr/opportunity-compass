#!/usr/bin/env node
// Writes compass/public-calls.json: the calls Compass's crawler finds from the entry node
// (same code as the page: 2 hops, data lint), for the search_found_calls read that Compass
// shares with other agent sites. Public node data only; no profile, no verdicts.
// Usage: node compass/tools/snapshot.mjs   (after node kit/make-local.mjs)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crawl, publicCall, localDate } from "../js/core.js";
import { fileTransport, directoryFrom, ROOT } from "./file-transport.mjs";

const config = JSON.parse(readFileSync(join(ROOT, "compass", "config.json"), "utf8"));
const directory = directoryFrom(config);
const result = await crawl({ entry: config.entry, transport: fileTransport(), consent: async () => true, directory, maxHops: config.maxHops });
const seen = new Set();
const calls = [];
for (const entry of result.items) {
  if (seen.has(entry.item.id)) continue;
  seen.add(entry.item.id);
  const node = result.nodes.find((n) => n.base === entry.nodeBase);
  const known = directory(entry.origin);
  calls.push(publicCall(entry, () => (known?.network && node?.state === "live" ? `${entry.nodeBase}/${known.network}` : null)));
}
const out = {
  crawled_on: localDate(),
  entry: config.entry,
  note: "Calls found by Opportunity Compass's crawler that passed its checks. Public node data only.",
  blocked: result.blocked.map((b) => ({ id: b.id, node: b.node, reasons: b.reasons })),
  calls,
};
writeFileSync(join(ROOT, "compass", "public-calls.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`public-calls.json: ${calls.length} calls, ${out.blocked.length} blocked (${result.nodes.map((n) => `${n.label}:${n.state}`).join(", ")})`);
