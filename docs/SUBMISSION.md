# OpenList: Devpost submission kit

## Name
OpenList: find a GP who will actually take you

## Tagline (under 200 characters)
GP practices publish their own agents. OpenList asks them for you, with your OK for each, and turns every "sorry, we're full" into dated proof you can use.

## Links
- Site: https://openlist.somarajuramprasadie.workers.dev/
- Agent network: https://openlist.somarajuramprasadie.workers.dev/openlist_guide.network.json
- Join as a practice: https://openlist.somarajuramprasadie.workers.dev/join.html
- Source: https://github.com/dataanalystram/Openagenticwebchallenge
- Video: your YouTube link (narrate `docs/video/OpenList-submission-silent.mp4` using `docs/VIDEO.md`)

## Built with
JavaScript, HTML, CSS, Node.js, Cloudflare Workers, GitHub Pages, Neuro SAN network format, the open agentic web browser runtime, Mozilla Otari, MCP, WebMCP, schema.org, A2A agent card, llms.txt

## Description

### The problem
Finding a family doctor has become a full-time job. In Ireland, three in four GPs were not taking new medical card patients (Irish College of GPs research, reported by The Irish Times, May 2025), and 5,775 people asked the HSE for help finding a GP between January and July 2026 (RTÉ). Canada has 5.9 million adults with no regular primary care (OurCare 2025). In the US, 102 million people live in primary care shortage areas (HRSA, September 2026).

It works the same way everywhere. You phone practice after practice, and nobody keeps track. When nobody can take you, the official route (in Ireland, the HSE assigns a GP once three practices have refused a medical card holder) needs evidence you never wrote down.

### What OpenList does
- **Every practice runs its own agent on its own website.** With the Practice Kit, a practice fills in one file, or the no-code join page, and gets a full open agentic site: its page, a public status file, its own agent network and an action bridge. There's no central platform, and the practice's own rules decide every answer.
- **OpenList asks practices for you.** In your browser, on your own key, after a consent card that names each practice. Only a short question is sent, never your name.
- **Every answer becomes evidence.** Answers are dated and hash-chained into a record that stays in your browser, along with what it means under your country's rules.
- **Real data today.** The HSE's list of 2,876 medical card GPs (published 30 Dec 2026) is built in, grouped by Local Health Office. It doesn't say who's taking patients, so you log each phone answer with one tap into the same record.
- **Write my letter.** After refusals, OpenList drafts the letter for the official route from your record: the HSE in Ireland, the ICB in England, Health Care Connect in Ontario, or your health plan in the US. It sends nothing.
- **You join on the practice's own site.** When a practice can take you, its own window opens and you type your details there, never in the chat.
- **It works with no AI key.** "Check practices now" reads each practice's public status after one consent dialog.

### How it uses the open agentic web
- 8 sites on 8 origins: the finder plus 7 demo practices. All 8 pass the Stage 1 conformance check.
- Tested with a real model: on 31 Dec 2026 the live finder ran a full conversation on Mozilla Otari (`alibaba/qwen3.8-flash`). It asked consent for four practices, called each practice's own agent, saved the answers and offered next steps.
- Partner calls use a closed peer policy with consent cards. Practices share read actions with every site and `request_place` only with the finder, in their own window.
- Grounded site actions: reads, reversible writes, and irreversible actions the visitor confirms in a dialog.

### Readable by any agent
Every site publishes `llms.txt`, an A2A agent card, schema.org `MedicalClinic` data and WebMCP tools. The finder also runs a read-only MCP server at `/mcp`.

### Quality
67 automated tests (rules, area codes, misbehaving practices, record integrity, letters, join page). axe-core reports 0 accessibility issues on every page. No third-party requests, and CI on GitHub.

### Shared tools for the community
- The Practice Kit and the no-code join page. The same pattern fits any local service with limited places, such as childcare, dentists and home care.
- The OpenList status format (JSON Schema) and the tamper-evident answer record.

### Honest limits
The 7 practices are demos with made-up data, labelled on every page. The HSE list is real but shows contracts, not availability. The record proves what was saved and in what order, not a signed statement from a practice.

## Otari questions
- Otari account email: somarajuramprasadie@gmail.com
- Problem and improvement: My new account defaulted to the EU region and gave me an EU-only key, while the challenge examples point at api.otari.ai, so it wasn't clear which endpoint my key works with. A clear region note next to each key, plus a small starter credit for new accounts (they get one free request), would make testing the real-model step much easier.

## Screenshots to upload
`docs/screenshots/01-home.png`, `05-results.png`, `11-real-hse-list.png`, `10-letter.png`, `12-real-ai-chat.png`, `13-join.png`
