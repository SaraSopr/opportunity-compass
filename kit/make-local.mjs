#!/usr/bin/env node
// Build a local copy of the node chain, for testing on one computer.
//
// Each node gets its own origin (its own port), as in the repo's examples:
//   trento  http://127.0.0.1:8091
//   delft   http://127.0.0.1:8092
//   qmul    http://127.0.0.1:8093
//   waikato http://127.0.0.1:8095
//   hkustgz http://127.0.0.1:8096
//   rogue   http://[::1]:8094   (separate host name: the key cookie stays apart)
//
// Usage, from the OpportunityCompass folder:
//   node kit/make-local.mjs
// Then start the servers with: sh kit/serve-local.sh
//
// It never touches data/ or nodes/: it writes local-data/ and nodes-local/.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const LOCAL = {
  unitn: "http://127.0.0.1:8081",
  tudelft: "http://127.0.0.1:8082",
  qmuluni: "http://127.0.0.1:8083",
  trento: "http://127.0.0.1:8091",
  delft: "http://127.0.0.1:8092",
  qmul: "http://127.0.0.1:8093",
  waikato: "http://127.0.0.1:8095",
  hkustgz: "http://127.0.0.1:8096",
  rogue: "http://[::1]:8094",
};

/**
 * Replace each https://<node>.example peer with the node's local origin.
 *
 * :param url: A trusted peer URL from the data files.
 * :return: The local URL, or the URL unchanged if it is not a known node.
 */
function toLocal(url) {
  const match = /^https:\/\/([a-z]+)\.example(\/.*)$/.exec(url);
  if (!match || !LOCAL[match[1]]) {
    return url;
  }
  return LOCAL[match[1]] + match[2];
}

mkdirSync(join(ROOT, "local-data"), { recursive: true });
mkdirSync(join(ROOT, "nodes-local"), { recursive: true });

for (const [name, origin] of Object.entries(LOCAL)) {
  if (!existsSync(join(ROOT, "data", `${name}.json`))) continue;
  const data = JSON.parse(readFileSync(join(ROOT, "data", `${name}.json`), "utf8"));
  for (const peer of data.trusted_peers || []) {
    peer.url = toLocal(peer.url);
  }
  if (data.node?.member_of) data.node.member_of.url = toLocal(data.node.member_of.url);
  const localFile = join(ROOT, "local-data", `${name}.json`);
  writeFileSync(localFile, JSON.stringify(data, null, 2) + "\n");

  console.log(`\n== ${name} -> ${origin}`);
  execFileSync(
    process.execPath,
    [join(ROOT, "kit", "generate.mjs"), localFile, "--out", join(ROOT, "nodes-local", name), "--origin", origin, "--force", "--build"],
    { stdio: "inherit", cwd: ROOT },
  );
}

console.log("\nDone. Start the servers with: sh kit/serve-local.sh");
console.log("Then open http://127.0.0.1:8081/ (University of Trento) and ask for a topic Trento does not list.");
