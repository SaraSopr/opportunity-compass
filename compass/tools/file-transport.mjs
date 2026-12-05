// A transport for Node: answers list_opportunities for a node base from its data file, with
// the nodes' own action code (kit/static/opportunity-actions.js). Used by the snapshot tool
// and the tests, so no server or browser is needed.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Opportunities } from "../../kit/static/opportunity-actions.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..");

/** The local origins of the four nodes, as kit/make-local.mjs serves them. */
export const LOCAL = {
  "http://127.0.0.1:8081": "unitn",
  "http://127.0.0.1:8082": "tudelft",
  "http://127.0.0.1:8083": "qmuluni",
  "http://127.0.0.1:8091": "trento",
  "http://127.0.0.1:8092": "delft",
  "http://127.0.0.1:8093": "qmul",
  "http://127.0.0.1:8095": "waikato",
  "http://127.0.0.1:8096": "hkustgz",
  "http://[::1]:8094": "rogue",
};

/**
 * Build a transport over local-data/<node>.json.
 *
 * :param overrides: Optional {origin: data | "silent" | (args) => result} for mocked nodes.
 */
export function fileTransport(overrides = {}) {
  const calls = [];
  return {
    calls,
    async list(base, args) {
      const origin = new URL(base).origin;
      calls.push({ origin, args: JSON.parse(JSON.stringify(args)) });
      const override = overrides[origin];
      if (override === "silent") return new Promise(() => {});
      if (typeof override === "function") return override(args);
      const data = override || (LOCAL[origin] && JSON.parse(readFileSync(join(ROOT, "local-data", `${LOCAL[origin]}.json`), "utf8")));
      if (!data) throw new Error("unreachable");
      Opportunities.useData(data);
      return Opportunities.list(args);
    },
  };
}

/** Look up a node in compass/config.json by origin. */
export function directoryFrom(config) {
  return (origin) => config.nodes.find((n) => n.origins.includes(origin)) || null;
}
