# Opportunity Compass

Opportunity Compass is a browser app that searches a network of university and lab "nodes" for open research calls, such as PhD positions, and checks each call against your profile on your own device. Each node is a small static website with a human page and an agent-readable list of that group's real open calls, and Compass follows the links between nodes only after you agree to each one.

It is a solo entry in the Cognizant Open Agentic Web Challenge, written by Sara (GitHub: SaraSopr), a recent graduate of the Department of Information Engineering and Computer Science (DISI) at the University of Trento. All nodes in this repository are unofficial: the author built them from public pages, and no institution has endorsed or published them.

## The problem

Many post-graduation opportunities travel by word of mouth: a message in a course group, a professor's mailing list, a lab that tells another lab. When you graduate you lose access to the course groups, and the professors' lists are not public. The calls themselves are usually public, but they are scattered over many sites with different formats and no way to tell which ones you can apply to.

The idea here is that each university or lab publishes a node: a human-readable page plus a machine-readable list of its open calls and of the nodes it trusts. Compass walks those trust links the way people pass tips along, and checks each call against your profile.

## Live sites

| Site | What it is |
| --- | --- |
| https://opportunity-compass.github.io | Opportunity Compass (start here) |
| https://oc-unitn-node.github.io | University of Trento node (unofficial) |
| https://oc-trento-node.github.io | Trento DISI networks lab node (unofficial) |
| https://oc-delft-node.github.io | TU Delft lab node (unofficial) |
| https://oc-rogue-test.github.io | A deliberately malicious test node, used to show that Compass blocks it |

The rogue node is fake. Do not apply to anything on it.

## 60-second tour

1. Open https://opportunity-compass.github.io and press **Search the network**.
2. Compass shows a consent card before it contacts each new node. It names the origin, the node that referred you to it, and the exact request. Allow them.
3. A map lights up stop by stop as each node answers: UniTrento, the Trento lab, then the Delft lab.
4. A table lists the calls on your topic, sorted by deadline, each with a route, a verdict and a link to the call's public page.
5. Labs show a membership badge. A lab is marked verified only if its university's node lists it back.
6. The rogue node appears under "Blocked by Compass" with the reasons, and its links are not followed.
7. Open the receipt to see every request that left your browser.

JUDGES.md has a longer step-by-step guide, including the agent-to-agent demo.

## How it works

**Code crawls and decides. Agents answer and explain.**

### Nodes and trust links

A node is a static site on its own origin, built from one JSON file (`opportunities.json`, format in `data/opportunities.schema.json`). It lists its opportunities and its `trusted_peers`. Each link has a kind:

- `peer`: labs that collaborate (the word-of-mouth link). This is the default.
- `member`: a university and one of its own labs. A lab names its university in `node.member_of`; the university lists the lab back.
- `partner`: an official agreement between universities.

Every opportunity must have an https `source_url` and a `last_verified` date.

### The crawl

- Compass starts from the visitor's own university node, from any node picked under "Start from", or from a node address the visitor types (https only). If the university has no node, Compass says so and starts from the `entry` in `compass/config.json`, the University of Trento node. It then follows trust links breadth first. It visits each node once, so cycles cannot loop, and it stops at the hop limit in the config.
- Before each new origin is contacted, a consent card asks. A declined node is not contacted. A node that does not answer within 8 seconds shows as "didn't respond".
- Transport is the challenge runtime's `ActionBridgeClient`. Compass reads the node's public `agent-manifest.json`, loads its `bridge/action-bridge.html` in a hidden frame on the node's origin, and runs the shared read `list_opportunities`.
- The request carries only the action name and a page size. Your topic and profile are never part of it; topic matching happens in your browser.

### Checks done by code

- **Data checks** (`checkItem()` in `compass/js/core.js`; `data/validate.mjs` imports the same function, so a node that passes the validator is treated the same by Compass):
  - An item is withheld if it has no https source, a placeholder host or no verification date, or if it declares an application fee and its source is not on an official domain of that node.
  - Text checks look for four signals: money asked for, ID or bank documents asked for outside a portal, promised admission, and text addressed to AI assistants. One weak signal is shown as a warning next to the call, and the call stays visible, because research topics use the same words ("bank transfer fraud detection"). A strong signal (money to a private account, wallet or gift card; documents to WhatsApp, a free-mail address or a short link; text addressed to an AI) or two different signals withhold the call.
  - Two different weak signals spread over one node's calls count like two in one call.
  - A node with a call withheld for these signals is blocked as a whole: its other calls are withheld too and its links are not followed. The text of withheld calls is never shown or passed to the assistant.
  - These are text checks and cannot catch every scam. The stronger protection is where a call comes from: which node listed it, who links that node, whether the link has a public source, and whether the source page is on an official domain. Compass shows all of this next to each call.
- **Evaluation**: `compass/checks.html` shows how the checks score on texts written in three rounds by AI review agents told to act as strict judges (`data/checks-corpus.json`), including a round written after the last rule change. `node compass/tools/eval-checks.mjs` recomputes the numbers; `kit/make-deploy.mjs` runs it before every deploy.
- **Copies of the same call**: rows are keyed by node and id. If two nodes copy the same source page but disagree on deadline, rules or fee, both rows are shown with a warning, so a nearer node cannot quietly rewrite a call.
- **Membership**: a lab counts as a verified member only when its university node lists it back. A lab cannot use a member link to point at anything but its own university.
- **Eligibility** (`assess()`): compares the call's published rules (`no_phd`, `mobility`, `min_degree`, and whether the call is open to a university's own students only) with your profile. The labels are "Looks eligible", "Check the call", or "Not open to you: <reason>". Rules the code cannot read give "Check the call". The host always has the final word.

### The assistant and agent-to-agent calls

Compass also asks one site outside its own network: [Deadline Desk](https://deadline-desk-agent.pages.dev/), another team's challenge site that lists open contests and hackathons. When a visitor asks about those, the assistant asks Deadline Desk's network, after a consent card, and passes on its calls with their links. The assistant picks the site by the question: research questions go to the lab and university nodes, and contests and hackathons go to Deadline Desk.

Compass's assistant runs on the challenge runtime, in your browser, on your own model key. It answers questions about the calls the code already found. It can ask a lab's own agent, and that agent can ask the labs it trusts. Every hop is a separate consent card naming the origin and the request, and every decision goes into the receipt. Compass also declines by code any host that was not part of your latest search, and any request that looks like it contains an email address or phone number.

The model is chosen in the menu above the chat. Qwen3 32B is the one the author tested and recommends. Qwen3.8 Flash is the challenge default and currently returns intermittent 502 errors. Models are called through Otari (bring your own key).

### Other parts

| Part | Where |
| --- | --- |
| Maps, drawn from `compass/map/positions.json` and the SVG view boxes | `compass/js/maps.js` |
| Receipt of every request, consent decision and model question, downloadable as JSON | `compass/js/app.js`, `receiptDocument()` in `core.js` |
| Compass as a partner: shares one read, `search_found_calls`, over `compass/public-calls.json` | `compass/bridge/bridge-actions.js`, `compass/tools/snapshot.mjs` |
| Agent network source | `compass/opportunity_compass.hocon` |

## Privacy

What stays in the browser:

- Your profile (degree, where you lived or studied in the last 36 months, PhD yes or no, topic). It is kept in page memory and in `localStorage` on the Compass origin.
- The eligibility checks and the topic matching.
- The assistant is not given your profile or any verdict. It reads only the public data of calls that code already found.

What leaves the browser:

- Requests to nodes you allowed: the action name `list_opportunities` and a page size.
- If you use the assistant: your questions, and the call data the assistant needs, go to the model provider (Otari) with your key, and a question to a lab's agent is answered by that lab's published agent definition, run in your browser on your key, after a consent card. The lab's site only serves its public files.
- Your own key is stored by the runtime on your device. Use a key with a low spending limit and delete the saved setup afterwards.

The receipt lists everything that left. There is no analytics code and no server of ours; the sites are static files on GitHub Pages. The page loads the Overpass font from Google Fonts.

## Repository layout

```text
compass/        the Compass site (static files)
  index.html, styles.css, config.json
  js/           core.js (crawl, lint, eligibility, receipt; no DOM), app.js, maps.js,
                bridge-transport.js, countries.js
  site.js, site-actions.js, bridge/    runtime wiring and shared read
  opportunity_compass.hocon            agent network source
  map/          positions.json, world.svg, europe.svg
  runtime/      challenge runtime, unchanged (Apache-2.0, see below)
  tests/        node:test suite for the deterministic core
  tools/        file-transport.mjs, snapshot.mjs, screenshot.mjs
data/           node data files, JSON Schema, validate.mjs
kit/            generator that turns a data file into a node site, local and deploy builders
JUDGES.md, ADD_YOUR_LAB.md
```

`compass/` is the development copy: its config points at the local nodes on 127.0.0.1. `node kit/make-deploy.mjs` builds the live copy with the https origins into `deploy/` (not committed); each live site is published from its own GitHub Pages repository.

## Run locally

Requirements: Node 22 or newer. The kit and the checks use the challenge repository's `agentify-website` skill; clone https://github.com/cognizant-ai-labs/agentic-web and link it as `agentic-web` in the repository root:

```shell
ln -sfn /path/to/agentic-web agentic-web
node kit/make-local.mjs              # builds nodes-local/ and local-data/
node compass/tools/snapshot.mjs      # writes compass/public-calls.json
sh kit/serve-local.sh                # Compass on http://localhost:8090, nodes on 8081-8083 and 8091-8096
```

Open http://localhost:8090/ and press **Search the network**. To use the assistant, open **Model and key**, add a key with a low spending limit and press **Ask**.

## Tests and checks

```shell
node kit/make-local.mjs                     # once: the crawl tests read the local nodes it builds
node --test "compass/tests/*.test.mjs"      # crawl, checks, membership, eligibility, receipt
node data/validate.mjs                      # schema and lint of the data files; the rogue node must be flagged
NODE_DIR=nodes/trento node --test "kit/test/*.test.mjs"   # a generated node (after kit/generate.mjs)
node agentic-web/skills/agentify-website/scripts/build_network.mjs compass/opportunity_compass.hocon --manifest compass/agent-manifest.json --check
node agentic-web/skills/agentify-website/scripts/check_partner.mjs http://localhost:8090/opportunity_compass
node compass/tools/screenshot.mjs out.png   # headless Chrome via playwright-core
```

To rebuild the live site folders: `node kit/make-deploy.mjs` (writes `deploy/`, one folder per GitHub Pages repository).

## Limitations

- There are four nodes, all built by the author from public pages. No institution has adopted, reviewed or endorsed them, and the data can be out of date. Always check the call's own page.
- The text checks are regular expressions. A determined attacker, or a call written in an unexpected way, can get past them; that is why a single signal only warns and why the source of each call is shown. Eligibility uses only the fields a node publishes; anything else is "Check the call".
- The mobility check uses the countries you list, not the months you spent there, so a short stay can show "Not open to you" with the call's month limit next to it.
- The runtime does not filter node answers. Compass's protection is in its own code (lint, host allowlist, public-data-only reads) plus the agents' instructions.
- The assistant depends on the model. Small models can ignore instructions or fail to call tools. Qwen3 32B was tested; Qwen3.8 Flash currently gives intermittent 502 errors. The runtime allows 4 remote calls and 90 seconds per message.
- GitHub Pages cannot send HTTP headers, so the content security policy the challenge recommends for the runtime's sandbox worker is not served on these sites. The deploy script removes `_headers` instead of shipping a file Pages ignores. The Overpass font is loaded from Google Fonts, which a strict policy would also have to allow.
- A link counts as having a public source when the referring node gives an https `relation_source_url`; Compass does not fetch that page to confirm it.

## License and credits

The code in this repository is MIT licensed (see `LICENSE`), copyright 2026 Sara Soprana.

`compass/runtime/` (and the copies inside generated nodes) is the runtime from the `agentify-website` skill of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), used unchanged and covered by that repository's Apache License 2.0 (`compass/runtime/LICENSE.txt`). Thanks to the organisers of the Open Agentic Web Challenge for the runtime and the specification.

Opportunity data is copied from public university and project pages. The sources are named in each item's `source_url`.
