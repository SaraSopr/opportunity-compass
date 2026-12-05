#!/usr/bin/env node
// Build the sites that go online, one folder per GitHub Pages repository, under deploy/.
//
//   node kit/make-deploy.mjs
//
// Only the nodes in LIVE are published. Links to nodes that are not published are left out,
// so no live site points at a node that does not exist. The other data files stay in data/
// as the network's next nodes. Compass gets the live origins in its config, its agent
// network (tools, link_labels) and its manifest (allowed_peers), then its network is rebuilt.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crawl, publicCall, localDate, parseTopics, matchesTopic, startNodes, chooseStart } from "../compass/js/core.js";
import { fileTransport, directoryFrom } from "../compass/tools/file-transport.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = join(ROOT, "agentic-web", "skills", "agentify-website", "scripts", "build_network.mjs");

/** Published nodes: data file name -> GitHub Pages origin (one organization each). */
export const LIVE = {
  unitn: "https://oc-unitn-node.github.io",
  trento: "https://oc-trento-node.github.io",
  delft: "https://oc-delft-node.github.io",
  rogue: "https://oc-rogue-test.github.io",
};
export const COMPASS = "https://opportunity-compass.github.io";

/** Local origins used during development, mapped to the live ones. */
const LOCAL_TO_LIVE = {
  "http://127.0.0.1:8081": LIVE.unitn,
  "http://127.0.0.1:8091": LIVE.trento,
  "http://127.0.0.1:8092": LIVE.delft,
  "http://[::1]:8094": LIVE.rogue,
};

const repoOf = (origin) => new URL(origin).host;

/** https://<node>.example/<path> -> the live URL, or null when that node is not published. */
function toLive(url) {
  const match = /^https:\/\/([a-z]+)\.example(\/.*)$/.exec(url);
  if (!match) return url;
  return LIVE[match[1]] ? LIVE[match[1]] + match[2] : null;
}

rmSync(join(ROOT, "deploy"), { recursive: true, force: true });
mkdirSync(join(ROOT, "deploy-data"), { recursive: true });

// ---- the nodes ----
for (const [name, origin] of Object.entries(LIVE)) {
  const data = JSON.parse(readFileSync(join(ROOT, "data", `${name}.json`), "utf8"));
  const kept = [];
  for (const peer of data.trusted_peers || []) {
    const url = toLive(peer.url);
    if (url) kept.push({ ...peer, url });
    else console.log(`  ${name}: left out the link to ${peer.url} (not published)`);
  }
  data.trusted_peers = kept;
  if (data.node?.member_of) {
    const url = toLive(data.node.member_of.url);
    if (url) data.node.member_of.url = url;
    else delete data.node.member_of;
  }
  const file = join(ROOT, "deploy-data", `${name}.json`);
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  const out = join(ROOT, "deploy", repoOf(origin));
  console.log(`\n== ${name} -> ${origin}`);
  execFileSync(process.execPath, [join(ROOT, "kit", "generate.mjs"), file, "--out", out, "--origin", origin, "--force", "--build"],
    { stdio: "inherit", cwd: ROOT });
  writeFileSync(join(out, ".nojekyll"), "");
  // GitHub Pages does not read _headers, so shipping it would only suggest a CSP that is not served.
  rmSync(join(out, "_headers"), { force: true });
  if (name === "rogue") {
    // The malicious test node should never turn up in a search engine.
    const page = join(out, "index.html");
    writeFileSync(page, readFileSync(page, "utf8").replace("<head>", '<head>\n<meta name="robots" content="noindex, nofollow">'));
  }
}

// ---- Compass ----
// Recompute the checks evaluation page's numbers from the current code.
execFileSync(process.execPath, [join(ROOT, "compass", "tools", "eval-checks.mjs")], { stdio: "inherit", cwd: ROOT });
const out = join(ROOT, "deploy", repoOf(COMPASS));
cpSync(join(ROOT, "compass"), out, {
  recursive: true,
  filter: (src) => !/[\\/](tests|tools|node_modules)([\\/]|$)/.test(src) && !src.endsWith(".png"),
});
writeFileSync(join(out, ".nojekyll"), "");

const swap = (text) => Object.entries(LOCAL_TO_LIVE).reduce((t, [from, to]) => t.split(from).join(to), text);

const config = JSON.parse(readFileSync(join(ROOT, "compass", "config.json"), "utf8"));
config.entry = swap(config.entry);
config.nodes = config.nodes
  .filter((n) => Object.keys(LIVE).includes(n.id))
  .map((n) => ({ ...n, origins: [LIVE[n.id]] }));
config.maxHops = 3;
// "Start from" offers live nodes with a network only; the default entry must be one of them,
// and the malicious test node never is.
const starts = startNodes(config).map((n) => n.id);
if (starts.includes("rogue") || !config.nodes.find((n) => n.id === "rogue")?.test) {
  console.error("ERROR: the test node must be marked test and never offered as a start.");
  process.exit(1);
}
if (!chooseStart(config, { university: "" }).known) {
  console.error(`ERROR: the default entry ${config.entry} is not a live node in config.json.`);
  process.exit(1);
}
console.log(`Start from: ${starts.join(", ")} (default ${config.entry})`);
writeFileSync(join(out, "config.json"), JSON.stringify(config, null, 2) + "\n");

const hocon = join(out, "opportunity_compass.hocon");
writeFileSync(hocon, swap(readFileSync(hocon, "utf8")));
const manifestFile = join(out, "agent-manifest.json");
const manifest = JSON.parse(swap(readFileSync(manifestFile, "utf8")));
manifest.allowed_peers = [LIVE.unitn, LIVE.trento, LIVE.delft, "https://deadline-desk-agent.pages.dev"];
writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n== compass -> ${COMPASS}`);
execFileSync(process.execPath, [BUILD, hocon, "--manifest", manifestFile], { stdio: "inherit", cwd: ROOT });
execFileSync(process.execPath, [BUILD, hocon, "--manifest", manifestFile, "--check"], { stdio: "inherit", cwd: ROOT });

// The map: places of nodes that are not published become project partners again (or go,
// if they were never on a project page), so no dot claims to be a live node that is not.
const posFile = join(out, "map", "positions.json");
const positions = JSON.parse(readFileSync(posFile, "utf8"));
const livePlaces = new Set(config.nodes.map((n) => n.place));
for (const [key, place] of Object.entries(positions)) {
  if (key.startsWith("_") || place.state !== "live" || livePlaces.has(key)) continue;
  if (["hamilton", "guangzhou"].includes(key)) delete positions[key];
  else place.state = "partner";
}
writeFileSync(posFile, JSON.stringify(positions, null, 2) + "\n");

// "Where you study now": TU Delft stays (its students get the "no node yet" note and can start
// from the Delft lab); QMUL goes, because nothing from London is published.
const indexFile = join(out, "index.html");
let html = readFileSync(indexFile, "utf8");
for (const [id, label] of [["qmuluni", "Queen Mary University of London"]]) {
  if (!LIVE[id]) html = html.replace(`          <option value="${id}">${label}</option>\n`, "");
}
writeFileSync(indexFile, html);

// The public snapshot other sites search through Compass's bridge: crawl the live data.
const liveData = Object.fromEntries(Object.entries(LIVE).map(([name, origin]) =>
  [origin, JSON.parse(readFileSync(join(ROOT, "deploy-data", `${name}.json`), "utf8"))]));
const directory = directoryFrom(config);
const result = await crawl({ entry: config.entry, transport: fileTransport(liveData), consent: async () => true, directory, maxHops: config.maxHops });
const seen = new Set();
const calls = [];
for (const entry of result.items) {
  if (seen.has(entry.item.id)) continue;
  seen.add(entry.item.id);
  const node = result.nodes.find((n) => n.base === entry.nodeBase);
  const known = directory(entry.origin);
  calls.push(publicCall(entry, () => (known?.network && node?.state === "live" ? `${entry.nodeBase}/${known.network}` : null)));
}
writeFileSync(join(out, "public-calls.json"), JSON.stringify({
  crawled_on: localDate(), entry: config.entry,
  note: "Calls found by Opportunity Compass's crawler that passed its checks. Public node data only.",
  blocked: result.blocked.map((b) => ({ id: b.id, node: b.node, reasons: b.reasons })), calls,
}, null, 2) + "\n");
console.log(`public-calls.json: ${calls.length} calls, ${result.blocked.length} blocked (${result.nodes.map((n) => `${n.label}:${n.state}`).join(", ")})`);

// The default topic must find something on the live network, or a first visit shows an empty table.
const topic = /name="topic" value="([^"]*)"/.exec(html)?.[1] || "";
const hits = calls.filter((c) => matchesTopic(c, parseTopics(topic))).length;
console.log(`Default topic "${topic}": ${hits} matching calls on the live network.`);
if (!hits) { console.error("ERROR: the default topic finds nothing on the live network."); process.exit(1); }
// Judging runs after the deadline: say how many of those calls are still open then.
for (const day of ["2027-01-11", "2027-02-01"]) {
  const open = calls.filter((c) => matchesTopic(c, parseTopics(topic)) && (c.deadline == null || c.deadline.slice(0, 10) >= day)).length;
  console.log(`  open on ${day}: ${open}`);
}

// Compass's own README describes the local setup; the live site gets a short one.
writeFileSync(join(out, "README.md"), `# Opportunity Compass (live demo)

Unofficial demo for the Open Agentic Web Challenge. Compass starts at the node of the visitor's university, or at
a node they pick (the University of Trento node when their university has no node yet), follows the links each lab publishes (${Object.values(LIVE).map(repoOf).join(", ")}), checks every call by code and links
each result to its public call. The nodes are unofficial and built from public pages.

Agent network: [opportunity_compass.network.json](opportunity_compass.network.json), [agent-manifest.json](agent-manifest.json).
`);

const left = JSON.stringify(readFileSync(join(out, "config.json"), "utf8")) + readFileSync(hocon, "utf8") + readFileSync(manifestFile, "utf8");
if (/127\.0\.0\.1|\[::1\]|localhost/.test(left)) {
  console.error("ERROR: a local address is still in the Compass files.");
  process.exit(1);
}
// Places and nodes that the live search cannot reach must not be named on the page or in its data.
const pageText = readFileSync(indexFile, "utf8") + readFileSync(join(out, "public-calls.json"), "utf8") + readFileSync(join(out, "README.md"), "utf8");
const stray = pageText.match(/127\.0\.0\.1|localhost|qmul_networks|Hamilton|Guangzhou|Queen Mary|London/g);
if (stray) {
  console.error(`ERROR: the live Compass still names: ${[...new Set(stray)].join(", ")}`);
  process.exit(1);
}
// The old address keeps working: every page of sarasopr.github.io forwards to the same path here.
const OLD = "https://sarasopr.github.io";
const oldOut = join(ROOT, "deploy", repoOf(OLD));
mkdirSync(oldOut, { recursive: true });
const forward = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Opportunity Compass has moved</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${COMPASS}/">
<script>location.replace("${COMPASS}" + location.pathname + location.search + location.hash);</script>
<meta http-equiv="refresh" content="0; url=${COMPASS}/">
</head><body><p>Opportunity Compass has moved to <a href="${COMPASS}/">${COMPASS.replace("https://", "")}</a>.</p></body></html>
`;
writeFileSync(join(oldOut, "index.html"), forward);
writeFileSync(join(oldOut, "404.html"), forward);
writeFileSync(join(oldOut, ".nojekyll"), "");

console.log(`\nDone. ${Object.keys(LIVE).length + 1} sites in deploy/: ${[...Object.values(LIVE), COMPASS].map(repoOf).join(", ")}`);
