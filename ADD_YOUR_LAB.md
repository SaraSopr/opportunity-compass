# Add your lab or university

A node is a static website for one lab or university: a human page with the open calls and their sources, plus the files an agent reads. You write one JSON file; the kit generates the site. You need Node 22 or newer and a copy of the challenge repository, which the kit uses for the runtime and the build:

```shell
git clone https://github.com/cognizant-ai-labs/agentic-web
ln -sfn "$PWD/agentic-web" agentic-web     # in this repository's root
```

Node data in this repository is built from public pages and marked `unofficial: true`. The schema requires that field to be `true`. If your institution publishes its own node, keep a note on the page that says who is responsible for it.

## 1. Write the data file

Copy a real example, for example `data/trento.json` (a lab) or `data/unitn.json` (a university), and edit it. The format is in `data/opportunities.schema.json`:

- `node`: `id` (lowercase letters, digits, `-` or `_`), `name`, `unofficial`, `country`, `description`, `updated`. Optional: `kind` (`lab` or `university`), `city`, `official_domains`, and for a lab `member_of {url, name}` pointing at its university node's network URL.
- `opportunities[]`, each with `id`, `title`, `type`, `access`, `host`, `topics`, `eligibility`, `deadline`, `documents`, `how_to_apply`, `source_url`, `last_verified`.
- `trusted_peers[]`, each with `url` (the full network URL of the other node, for example `https://other.github.io/other_networks`), `label`, `relation`, optional `relation_source_url`, and `kind`: `peer` (labs that collaborate), `member` (a university and one of its labs) or `partner` (an official agreement between universities).

Rules Compass enforces, so write for them: every call needs an https `source_url` to a public page and a `last_verified` date. A declared application fee is shown only when the source page is on an official domain of your institution. Text that asks for money or ID documents, promises admission, or addresses AI assistants is flagged: one weak signal becomes a warning next to the call, a strong signal or two signals withhold it, and a withheld call of this kind blocks your whole node. Write calls the way the official page does and you will not trigger them; the validator below tells you if you do.

## 2. Validate

```shell
node data/validate.mjs path/to/your-node.json
```

It checks the schema and runs the same lint as Compass. It exits with 0 when the file is valid and clean.

## 3. Generate the site

```shell
node kit/generate.mjs path/to/your-node.json --out nodes/yourlab --origin https://yourlab.github.io --build
```

`--origin` must be the https origin where you will host it, because the network URL is `https://<origin>/<node.id>_networks` (or the name given with `--network-name`). `--build` also runs the skill's build and its `--check`. The output folder gets the page, `agent-manifest.json`, the network files, the bridge, the runtime and an empty `.nojekyll`. Do not edit generated files by hand; change the JSON and generate again. `kit/README.md` lists all generated files. To test the generated node's two reads:

```shell
NODE_DIR=nodes/yourlab node --test "kit/test/*.test.mjs"
```

## 4. Host it on GitHub Pages

One origin per node. Create a repository named `<user-or-org>.github.io`, put the contents of `nodes/yourlab/` at its root (including `.nojekyll`, which lets GitHub Pages serve `.well-known/`), and turn on Pages from the branch. A project site under `user.github.io/repo` does not work, because the node must sit at the root of its origin. GitHub Pages already sends `Access-Control-Allow-Origin: *`.

Then check it from a machine with internet access:

```shell
node agentic-web/skills/agentify-website/scripts/check_partner.mjs https://yourlab.github.io/yourlab_networks
```

If you change the origin later, generate again with the new `--origin` and update the URL in every node that links to you.

## 5. Join the network

Compass finds nodes by following trust links, so a node nobody links to is not found.

- Labs: ask your university's node to list you with a `member` link, and set `member_of` in your own file. Compass marks a lab as a verified member only when the university lists it back.
- Ask peer labs to add a `peer` link to your network URL, and add links to the labs you trust.
- To have Compass start from or list your node, open an issue or pull request in this repository.
