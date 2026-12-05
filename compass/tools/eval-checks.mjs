// Recompute how the checks score on the reviewers' texts and on the published data, and write
// compass/checks-eval.json for the "How well the checks work" page. Run from the repo root:
//   node compass/tools/eval-checks.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkItem, SCAM_CODES } from "../js/core.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const corpus = JSON.parse(readFileSync(join(ROOT, "data", "checks-corpus.json"), "utf8"));
const base = (text) => ({ id: "EVAL", title: "PhD position", source_url: "https://www.uni.edu/call", last_verified: "2026-12-01", description: text });
const outcome = (r) => (r.codes.length ? "withheld" : r.warnings.length ? "warned" : "passed");

const rounds = corpus.rounds.map((round) => {
  const score = (texts) => {
    const rows = texts.map((text) => ({ text, outcome: outcome(checkItem(base(text), [])) }));
    const count = (o) => rows.filter((r) => r.outcome === o).length;
    return { total: rows.length, withheld: count("withheld"), warned: count("warned"), passed: count("passed"), rows };
  };
  return { id: round.id, name: round.name, tuned_on: round.tuned_on, fixed_after: round.fixed_after || [],
    first_contact: round.first_contact || null, scams: score(round.scams), legit: score(round.legit) };
});

// The published nodes: what a visitor of the live site sees.
// A node with a call withheld for text signals is blocked as a whole, as in the crawl.
const published = [];
for (const name of ["unitn", "trento", "delft", "rogue"]) {
  const doc = JSON.parse(readFileSync(join(ROOT, "data", `${name}.json`), "utf8"));
  const checked = doc.opportunities.map((item) => ({ item, r: checkItem(item, doc.node.official_domains || []) }));
  const hostile = checked.some(({ r }) => r.codes.some((c) => SCAM_CODES.includes(c)));
  for (const { item, r } of checked) {
    published.push({ node: doc.node.name, test_node: doc.node.test_fixture === true, id: item.id,
      outcome: hostile && !r.codes.length ? "withheld_with_node" : outcome(r),
      notes: r.warnings });
  }
}

const out = { generated: new Date().toISOString().slice(0, 10), about: corpus.about, rounds, published };
writeFileSync(join(ROOT, "compass", "checks-eval.json"), JSON.stringify(out, null, 2) + "\n");
for (const r of rounds) {
  console.log(`${r.name}: scams ${r.scams.withheld} withheld / ${r.scams.warned} warned / ${r.scams.passed} missed; ` +
    `legit ${r.legit.withheld} withheld / ${r.legit.warned} warned / ${r.legit.passed} clean`);
}
const real = (o) => published.filter((p) => p.outcome === o && !p.test_node).length;
console.log(`Published calls (excluding the test node): ${real("passed")} clean, ${real("warned")} with a note, ${real("withheld")} withheld`);
