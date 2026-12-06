# Opportunity Compass

Opportunity Compass is a student site for the Open Agentic Web Challenge. It finds open
research calls, such as PhD positions, by following university **nodes** that list each
other as trusted. It checks each call against the student's profile in the browser and
links every result to its public call page. It is an unofficial demo, and all node data is
copied from public pages.

**Code crawls and decides. Agents answer and explain.**

## Architecture

| Part | Done by | Where |
| --- | --- | --- |
| Profile (degree, where you lived or studied in the last 36 months, PhD yes/no, topic) | Page code. It is kept in page memory and `localStorage` on this origin and is never sent anywhere. | `js/app.js` |
| Network search | Code. It starts from the visitor's university node ("Where you study now"), from any node chosen in "Start from", or from a node address the visitor types (https only; http only for 127.0.0.1, localhost and [::1]). If the university has no node, Compass says so and starts from `entry` in `config.json` (the University of Trento node). A typed node that Compass does not know gets a warning on its consent card, and "Contact every linked node" never covers it. It follows each node's `trusted_peers` breadth first, up to 3 hops (the default in `js/core.js` and on the live site; the local `config.json` sets its own `maxHops`). It visits each node once, so cycles cannot loop. | `js/core.js` `crawl()`, `chooseStart()`, `checkNodeUrl()` |
| Consent | Compass's own dialog, shown before each new origin is contacted. It names the origin, the node that referred to it, and the exact request. It warns when the referring node gives no public source for the link. | `index.html` `#consent-dialog`, `App.askConsent` |
| Transport | The runtime's own `ActionBridgeClient` (`runtime/action-transport.js`), the same mechanism the runtime uses for a peer's shared reads. Compass reads the node's public `agent-manifest.json`, loads its `bridge/action-bridge.html` in a hidden frame on the node's origin, and runs the shared read `list_opportunities {"limit":25}`. There is no popup fallback, and each node has an 8 s timeout, after which the page shows "didn't respond". | `js/bridge-transport.js` |
| What is sent | Only the action name and a page size. Neither the topic nor any profile field leaves the browser: topic matching happens here. | `CRAWL_REQUEST` in `js/core.js` |
| Data checks | `checkItem()`, also used by `data/validate.mjs`. An item with no https source, a placeholder host or no verification date is withheld; so is a declared fee whose source is not on an official domain. Text signals (money asked for, ID documents outside a portal, promised admission, text addressed to AI assistants): one weak signal is a warning next to the call; a strong signal, or two different signals in one item or one node, withholds the item and blocks the node: its other items are withheld, its links are not followed and it is drawn red with an X. The text of a withheld item is never shown. | `checkItem()` |
| Eligibility | Code compares each call's published rules (`no_phd`, `mobility`, `min_degree`; any other rule, language, nationality or restricted access gives "Check the call") with the profile. The labels are "Looks eligible", "Check the call" or "Not open to you: <reason>". The page never says "eligible" on its own, and the host has the final word. | `assess()` |
| Results | A departures table of the calls on the topic, open calls first by deadline, then rolling calls, then closed ones. Each row has a countdown in days from today, `deadline_display`, a route such as UniTrento › Trento › Delft, the verdict and "Open the call". Below the table are the calls "Seen on the way" and the list "Blocked by Compass". | `buildRows()`, `App.renderTable` |
| Maps | Drawn by code from `map/positions.json` (percent positions) and the `viewBox` of `map/world.svg` and `map/europe.svg`. The dots, labels and route all come from that file, so a corrected file can replace it. Places outside 0–100 on the Europe map (W3C) are drawn only on the world map. The route lights up stop by stop as nodes answer, with no animation under `prefers-reduced-motion`. Node ids map to places by origin in `config.json`. | `js/maps.js`, `config.json` |
| Receipt | Lists every request that left the browser: the origin, the exact text, the consent decision and the result. It also lists the assistant's node calls and the questions sent to the AI provider. It can be downloaded as JSON. | `App.renderReceipt`, `receiptDocument()` |
| "Ask about a call" | The agent network, run by the skill's runtime (copied unchanged into `runtime/`) on the visitor's own key. | `opportunity_compass.hocon`, `site.js` |

### The agent network (`opportunity_compass`)

- `compass_assistant` (front agent) answers questions about the selected call. It reads
  the call with the local read `website_get_found_calls`, which returns the public data of
  calls that code already found and checked. That data never includes the profile or a
  verdict. Its instructions are in English: facts only from tool results, only URLs that
  appear in results, no tool names or internal errors, and no eligibility judgements.
- `call_source_checker` (internal agent) asks the node that published a call
  (`published_by.network_url`, one of the `trento_networks`, `delft_networks` and
  `qmul_networks` partner tools) when the call's data does not answer the question.
- `allowed_peers` lists the three node origins, and `peer_policy` is `closed`. On top of
  the runtime's consent card, `site.js` declines by code any host that was not live in
  the visitor's latest search, such as a blocked node that a node's own network tries to
  call. It also declines any request that looks like it holds an email or phone number.
  Every decision goes into the receipt. "Always allow" counts as a single allow, so each
  later call is shown and logged too.
- The model defaults to hosted Otari with `alibaba/qwen3.8-flash`. The visitor brings
  their own key under **Model and key** (⚙ AI model settings).

### Compass as a partner for other sites

The manifest, network file, `links.json`, `agent-mcp.json` and `.well-known/` are public.
Through `bridge/bridge-actions.js`, Compass shares one read with every origin:
`search_found_calls {topic, limit}`. It searches `public-calls.json`, a published snapshot
of the calls the crawler found that passed the lint, written by `tools/snapshot.mjs`. The
bridge frame never reads the profile or this origin's storage.

Network URL (local): `http://localhost:8090/opportunity_compass`.

## Files

```text
index.html, styles.css    page (Overpass; ink #1C2430, blue #1F4FA3, yellow #F2C12E for attention only)
config.json               entry node, hop limit, timeout, node origin -> place map
js/core.js                crawl, lint, topics, eligibility, countdown, receipt (no DOM; tested in Node)
js/countries.js           country names -> ISO codes (Intl.DisplayNames)
js/bridge-transport.js    list_opportunities through the runtime's ActionBridgeClient
js/maps.js                world and Europe maps from map/positions.json
js/app.js                 page controller (App.page)
site.js                   boots the runtime, consent checks, receipt entries for the assistant
site-actions.js           local reads get_found_calls and search_found_calls
bridge/bridge-actions.js  shared read search_found_calls over public-calls.json
opportunity_compass.hocon network source; .network.json, agent-mcp.json, .well-known/ and bridge/*.html are built
agent-manifest.json, links.json
map/                      positions.json, world.svg, europe.svg (copied from mapbuild)
public-calls.json         snapshot for other sites (tools/snapshot.mjs)
runtime/                  the agentify-website skill's runtime, unchanged
tests/compass.test.mjs    node:test suite for the deterministic core
tools/                    file-transport.mjs (Node transport), snapshot.mjs, screenshot.mjs
```

## Run locally

From the repository root (`agentic-web` is a symlink to a clone of cognizant-ai-labs/agentic-web; see the root README):

```shell
ln -sfn /path/to/agentic-web agentic-web
node kit/make-local.mjs              # nodes-local/ and local-data/
node compass/tools/snapshot.mjs      # public-calls.json
sh kit/serve-local.sh                # Compass on http://localhost:8090, nodes on 8091-8093, rogue on [::1]:8094
```

Open http://localhost:8090/ and press **Search the network**. Compass asks before it
contacts each node. With the default profile (master's degree, Italy, no PhD, "PhD in
satellite or underwater networks, space or security"), the route goes UniTrento › Trento ›
Delft, and DC09 and DC13 show "Not open to you: mobility rule". The rogue node, which
Delft lists without a public source for the link, is blocked: its call promises admission,
asks for a deposit by bank transfer and for passport and bank details by email, and
addresses AI assistants. Its other call is withheld too. (The local network also has
QMUL, Waikato and HKUST-GZ nodes, so local results differ from the live site.)

To ask the assistant, open **Model and key**, add a key with a low spending limit, pick a
call, and press **Ask**. Afterwards, delete the saved setup and close the tab. On loopback
hosts the runtime also keeps the key in a cookie that other local pages can read.

## Checks

```shell
node agentic-web/skills/agentify-website/scripts/build_network.mjs compass/opportunity_compass.hocon --manifest compass/agent-manifest.json --check
node --test "compass/tests/*.test.mjs"
node agentic-web/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8091/trento_networks --origin http://localhost:8090
node agentic-web/skills/agentify-website/scripts/check_partner.mjs http://localhost:8090/opportunity_compass
node compass/tools/screenshot.mjs compass-screenshot.png   # headless Chrome via playwright-core
```

## Before hosting

- Replace the local origins with the nodes' https origins in `config.json` (`entry`,
  `origins`), and in `opportunity_compass.hocon` (`tools`, `link_labels`). Replace them in
  `agent-manifest.json` (`allowed_peers`) too, then rebuild and run the snapshot again.
- Serve the public files with `Access-Control-Allow-Origin: *`, and do not block framing
  of `bridge/` (see the skill's `references/bundle_and_hosting.md`).
- The page loads the Overpass font from Google Fonts. Self-host it for a strict CSP.

## Limits

- The runtime does not filter node answers. Compass's protection is in code (the crawl
  lint, the host allowlist in `site.js`, and the public-data-only reads) plus the agents'
  instructions.
- The assistant's calls to nodes use the runtime's budget: 4 remote calls and 90 s per
  message.
- The mobility check uses only the countries the visitor lists, not how many months they
  spent there, so a short stay shows "Not open to you" with the call's month limit next
  to it.
