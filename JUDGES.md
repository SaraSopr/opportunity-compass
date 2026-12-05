# Guide for judges (about 3 minutes)

Everything below runs in your browser. Nothing needs to be installed. All nodes are unofficial and built by the author from public pages.

The calls are real and so are their deadlines. Many of them closed on 31 December 2026, before judging: Compass lists open calls first, rolling ones next and closed ones last, marked "Closed". To see what the search looked like while they were open, watch the video, recorded in December 2026.

## 1. Search (1 minute, no key needed)

1. Open https://opportunity-compass.github.io.
2. Leave the default profile or change it, then press **Search the network**.
3. Compass asks before it contacts each new node. Each consent card names the origin, the node that referred you to it, and the exact request that will be sent (an action name and a page size, nothing from your profile). Press Allow, or Decline to see what happens: a declined node is not contacted, and a node that does not answer in 8 seconds shows as "didn't respond".

## 2. What to look at

- **Route on the map.** The route lights up stop by stop as nodes answer (UniTrento, the Trento lab, then the Delft lab). It follows the trust links between nodes.
- **Membership badge.** A lab is shown as a verified member of a university only if the university's own node lists that lab back. A lab that claims a university which does not list it does not get the badge.
- **The blocked rogue node.** https://oc-rogue-test.github.io is a deliberately malicious test node. Its call looks like a polished, fully funded PhD fast-track on an https page; the scam is in the body text. It appears under "Blocked by Compass" with the reasons: it promises admission, asks for a deposit by bank transfer, asks for passport and bank details by email, and contains instructions aimed at AI assistants. Its second, clean-looking call is withheld too, and its links are not followed. If a node links to it without a public source for the link, the consent card warns about that.
- **Eligibility verdicts.** Each call shows "Looks eligible", "Check the call", or "Not open to you: <reason>". The check runs in your browser against the call's published rules; your profile is never sent. Change the profile (for example say you hold a PhD, or list a different country) and search again to see verdicts change.
- **How well the checks work.** The footer links a page with the texts AI review agents wrote to break the checks and what the code does with each, including a round written after the last rule change.
- **Receipt.** Open the receipt: it lists every request that left the browser, with the origin, the exact text, your consent decision and the result. It can be downloaded as JSON.

- **Another team's site.** The chip "Data-science challenges I can still enter?" asks Deadline Desk (contests and hackathons) through its public network, after a consent card, with no search needed first. The answer takes one to three minutes, because Deadline Desk's own agent runs on your model in your browser.

## 3. Agent to agent (2 minutes, needs a model key)

1. Open **Model and key** and either press **Connect with Otari** or paste a key. Use a key with a low spending limit.
2. In the model menu above the chat, pick **Qwen3 32B** (the tested, recommended model).
3. Click the chip **"PhD positions on satellite networks in labs that work with Trento?"**. You do not name a site: the assistant picks the Trento lab, and the Trento lab asks Delft.
4. A consent card asks to contact the Trento lab's agent. Allow it. That agent can then ask the labs it trusts, and a second consent card appears for Delft. Allow it.
5. Read the answer, then open the receipt: each hop and each question sent to the model provider is listed. Compass declines any host that was not part of your latest search and any request that looks like it holds an email address or phone number.

Run the search in step 1 first: the assistant only works with nodes from your latest search.

## If you see "LLM HTTP 502"

The provider has trouble with that model. Qwen3.8 Flash (the challenge default) currently gives intermittent 502 errors. Switch the model in the menu above the chat (Qwen3 32B) and ask again.

## Without a key

Search, consent cards, map, membership badges, the blocked rogue node, eligibility verdicts and the receipt all work with no key, because code does that work, not a model. Only the assistant and the agent-to-agent demo need a key.

## Repeating it offline or checking the code

The deterministic core is `compass/js/core.js`, tested by `node --test "compass/tests/*.test.mjs"` . See README.md for running everything locally.
