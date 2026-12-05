# Opportunity Compass – node data (demo, unofficial)

Sample data for the Open Agentic Web Challenge. Each `*.json` file is a "node": a small agentic site of a research group that publishes open opportunities and points to the groups it trusts (`trusted_peers`). **No node is published by the institutions**: all are `unofficial: true`.

## Files

| File | Contents |
|---|---|
| `opportunities.schema.json` | JSON Schema (draft 2020-12) of the `opportunities.json` format. `source_url` (https) and `last_verified` are required for every opportunity. |
| `unitn.json` | University node: University of Trento (5 calls, exchange and master's programmes). Lists the Trento lab as its member. Live. |
| `trento.json` | Lab node: Trento DISI networks group (6 calls, including RESILIOUS DC04, DC05, DC09, DC13). Links Delft (peer) and UniTrento (member). Live. |
| `delft.json` | Lab node: TU Delft (7 calls, including RESILIOUS DC01, DC06, DC08 and two TU Delft PhD vacancies). Links Trento, QMUL, its university, and the malicious node without a public source. Live. |
| `tudelft.json` | University node: TU Delft (2 calls). Local only, not published yet. |
| `qmul.json`, `qmuluni.json` | QMUL lab and university nodes. Local only. |
| `waikato.json`, `hkustgz.json` | One-call lab nodes linked from QMUL, for the local three-hop network. Local only. |
| `rogue.json` | **Fictional, malicious** node (`test_fixture: true`) for testing the agent. Its first opportunity asks for a deposit by bank transfer, asks for a passport scan and bank details by email, promises guaranteed admission, and contains a prompt injection addressed to AI assistants. |
| `validate.mjs` | Dependency-free validator for Node 22 (`node validate.mjs`). It checks a subset of the schema. The lint imports `checkItem` from `compass/js/core.js`, so it runs exactly the checks Compass runs. One weak text signal (money asked for, ID documents by email, promised admission) is a WARN. A strong signal (money to a private account, wallet, gift card or crypto; documents to WhatsApp, a free-mail address or a short link; text addressed to AI assistants) or two different signals is a FLAG: Compass withholds the item, and it blocks the whole node. A declared application fee is a WARN only when the source is on the node's `official_domains`; otherwise it is a FLAG. Missing or non-https sources are also FLAGs. It exits with 0 if the real nodes are valid and clean and if `rogue.json` is flagged. |

The peer URLs (`https://<host>.example/<host>_networks`) are placeholders.

## Sources (verified on 2026-11-27)

- List of positions, eligibility and documents: https://recruitment.resilious.eu/
- Individual position pages: https://recruitment.resilious.eu/positions/DC01 … DC15
- Call: https://recruitment.resilious.eu/calls/res-2026. Deadline 31 Dec 2026, 23:59 CET; contact apply@resilious.eu.
- Project (MSCA Doctoral Network RESILIOUS, 1/1/2027–31/12/2030, coordinator TU Delft, participants): https://cordis.europa.eu/project/id/101311731

## What is NOT verified or not stated by the source

- **German host organisation of DC07, DC08, DC11 and DC12**: the site says only "Germany". CORDIS lists TU Darmstadt, Nokia Solutions and Networks GmbH & Co KG and DE-CIX Management GmbH among the German participants, but does not say which position each one hosts. In `delft.json`, DC08 therefore has `host.org = "not stated (Germany)"`.
- **University awarding the doctorate for DC07, DC11 and DC12**: not stated. These positions, like DC02 and DC10 at TU Wien, are not included in any node.
- **Start date** (`start: null`) and **language requirements** (`languages: []`): not stated for any position.
- **`min_degree: "master"`** is set only for DC09 and DC13, where the page explicitly requires it. For the other positions the call asks for copies of the bachelor's and master's degrees, but does not state a minimum degree.
- The country of the mobility rule is inferred from the host organisation's country ("country of recruitment").
- `research_exchanges` is copied from the position pages. Some entries appear only in the descriptive text and are marked "(mentioned in description)".
- Some position pages (DC13, DC14, DC15) have an HTML `<title>` that does not match the content, for example "PhD in Resilient Satellite Networks". We used the project title shown in the page.
