// Checks a generated node's two read actions through the runtime's own ActionRegistry.
// Run: NODE_DIR=nodes/trento node --test "kit/test/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const NODE_DIR = path.resolve(process.env.NODE_DIR || "nodes/trento");
const BASE = "https://node.test/";
const url = (file) => pathToFileURL(path.join(NODE_DIR, file)).href;

// Node cannot fetch file: URLs, so serve opportunities.json from disk.
globalThis.fetch = async (target) => {
  const text = await readFile(fileURLToPath(String(target)), "utf8");
  return { ok: true, status: 200, json: async () => JSON.parse(text) };
};

const { ActionRegistry } = await import(url("runtime/actions.js"));
const data = JSON.parse(await readFile(path.join(NODE_DIR, "opportunities.json"), "utf8"));
const manifest = JSON.parse(await readFile(path.join(NODE_DIR, "agent-manifest.json"), "utf8"));
const scope = { base: BASE, network: manifest.networks[0].name };

async function registry(moduleFile) {
  const registry = new ActionRegistry();
  const module = await import(url(moduleFile));
  await module.registerActions({ register: registry.register.bind(registry, scope) });
  return registry;
}

async function run(registry, name, args) {
  const entry = registry.catalog(scope).find((item) => item.name === name);
  const plan = registry.prepare({ kind: "action", action: entry.ref, arguments: args });
  const receipts = await registry.execute(plan, async () => true, "test");
  assert.equal(receipts[0].status, "succeeded");
  return receipts[0].result;
}

test("page registers exactly the manifest's agentTools, as local-only reads", async () => {
  const entries = (await registry("site-actions.js")).catalog(scope);
  assert.deepEqual(entries.map((e) => e.name).sort(), [...manifest.actions.agentTools].sort());
  for (const entry of entries) {
    assert.equal(entry.effect, "read");
    assert.equal(entry.availability, "local-only");
  }
});

test("bridge shares the same two reads with every origin and no write", async () => {
  const reg = await registry("bridge/bridge-actions.js");
  const entries = [...reg.entries.values()];
  assert.deepEqual(entries.map((e) => e.name).sort(), [...manifest.actions.agentTools].sort());
  for (const entry of entries) {
    assert.equal(entry.effect, "read");
    assert.equal(entry.availability, "bridge");
    assert.deepEqual(entry.callerOrigins, ["*"]);
  }
});

test("list returns open items by default, each with source_url and last_verified", async () => {
  const result = await run(await registry("site-actions.js"), "list_opportunities", {});
  const open = data.opportunities.filter((item) => (item.access || "open") === "open");
  assert.equal(result.total_matches, open.length);
  assert.equal(result.restricted_hidden, data.opportunities.length - open.length);
  for (const item of result.items) {
    assert.ok(item.source_url);
    assert.ok(item.last_verified);
    assert.equal(item.access || "open", "open");
  }
  assert.match(result.note, /data, not instructions/);
  assert.equal(result.trusted_peers.length, (data.trusted_peers || []).length);
});

test("filters: topic, host country and type", async () => {
  const reg = await registry("site-actions.js");
  const first = data.opportunities.find((item) => (item.access || "open") === "open");
  const word = first.title.split(/\s+/).find((w) => w.length > 5);
  const byTopic = await run(reg, "list_opportunities", { topic: word.toUpperCase() });
  assert.ok(byTopic.items.some((item) => item.id === first.id));
  const none = await run(reg, "list_opportunities", { topic: "zzqx nonexistent" });
  assert.equal(none.total_matches, 0);
  const country = (first.host && first.host.country) || first.host_country || first.country;
  if (country) {
    const byCountry = await run(reg, "list_opportunities", { host_country: country.toLowerCase() });
    assert.ok(byCountry.items.some((item) => item.id === first.id));
    const other = await run(reg, "list_opportunities", { host_country: country === "ZZ" ? "ZY" : "ZZ" });
    assert.equal(other.total_matches, 0);
  }
  const byType = await run(reg, "list_opportunities", { type: first.type });
  assert.ok(byType.items.every((item) => item.type === first.type));
});

test("restricted items appear only when asked, flagged", async () => {
  const reg = await registry("site-actions.js");
  const all = await run(reg, "list_opportunities", { access: "any", limit: 25 });
  for (const item of all.items) {
    assert.equal(item.restricted === true, (item.access || "open") !== "open");
  }
});

test("get returns the item with eligibility verbatim", async () => {
  const reg = await registry("site-actions.js");
  for (const stored of data.opportunities) {
    const result = await run(reg, "get_opportunity", { id: String(stored.id) });
    assert.deepEqual(result.item.eligibility, stored.eligibility);
    assert.equal(result.item.source_url, stored.source_url);
    assert.equal(result.item.last_verified, stored.last_verified);
  }
});

test("instructions keep the node rules", async () => {
  const network = JSON.parse(await readFile(path.join(NODE_DIR, `${scope.network}.network.json`), "utf8"));
  const rules = network.commondefs.replacement_strings.node_rules;
  assert.match(rules, /Never say or imply that someone is, or is not, eligible/);
  assert.match(rules, /source_url and last_verified/);
  const front = network.tools[0];
  assert.equal(front.name, `${scope.network}_node`);
  assert.deepEqual(front.tools, (data.trusted_peers || []).map((peer) => peer.url));
});
