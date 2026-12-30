# OpenList: find a GP who will actually take you

**Live demo:** https://openlist.somarajuramprasadie.workers.dev/

In Ireland, three in four GPs were not taking new medical card patients (Irish College
of GPs research, 2025). 5,775 people asked the HSE for help finding a GP in just the
first seven months of 2026. Canada has 5.9 million adults with no regular primary care.
In the US, 102 million people live in primary care shortage areas. Everywhere the work
is the same: people phone practice after practice, nobody keeps track, and when nobody
can take them they have no evidence to take to the official route.

OpenList fixes that with the open agentic web.

- **Each GP practice runs its own agent, on its own website.** It publishes a small status
  file (`openlist.json`) and an agent network that answers "can you take a medical card
  patient in V94?" from the practice's own rules. There's no platform in the middle and no
  central database.
- **OpenList asks the practices for you.** Its agent calls each practice's agent network
  in your browser, on your own AI key, after a consent card for each one. Only a short
  question is sent, never your name.
- **Every answer becomes evidence.** Answers are dated and hash-chained into a record that
  stays in your browser. In Ireland, medical card and GP visit card holders refused by
  3 GPs can ask the HSE to assign one, and the record shows exactly who said no and when.
- **You join on the practice's own site.** When a practice can take you, its own window
  opens. You check the request and type your details there, never in the chat.
- **It works without an AI key too.** "Check practices now" reads every practice's public
  status file, after a consent dialog, and applies the same rules in the page.
- **Four countries, one model.** Ireland (private, medical card, GP visit card), England
  (NHS in-area, out-of-area, temporary), Ontario (OHIP) and the US (insurance network,
  Medicare, Medicaid, self-pay), each with its official route when you are refused.

## What's in the demo

| Site | Country | What it shows |
| --- | --- | --- |
| [OpenList finder](https://openlist.somarajuramprasadie.workers.dev/) | all | Search, no-key check, agent that asks practices, record, country guides, Practice Kit |
| [Curragower Family Practice](https://openlist-curragower.somarajuramprasadie.workers.dev/) | IE | Open to medical card and GP visit card, private waiting list |
| [Abbey River Medical Centre](https://openlist-abbeyriver.somarajuramprasadie.workers.dev/) | IE | Closed to cards, private waiting list |
| [Ballinacurra Road Surgery](https://openlist-ballinacurra.somarajuramprasadie.workers.dev/) | IE | Open to private only |
| [Mungret Gate Health](https://openlist-mungretgate.somarajuramprasadie.workers.dev/) | IE | Closed, no waiting list |
| [Kirkstall Lane Surgery](https://openlist-kirkstall.somarajuramprasadie.workers.dev/) | UK | NHS in-area and temporary |
| [Danforth Green Family Health](https://openlist-danforth.somarajuramprasadie.workers.dev/) | CA | Through Health Care Connect |
| [Riverway Community Primary Care](https://openlist-riverway.somarajuramprasadie.workers.dev/) | US | Insurance networks, Medicaid, sliding fee |

Every practice is made up and labelled as a demo. No request reaches a real doctor.

## How it meets the open agentic web spec

- Each site publishes `agent-manifest.json` and its resolved `<network>.network.json`, and runs
  the network in the visitor's browser with the browser runtime (no server needed).
- Inference is pluggable: the visitor brings a key (or connects OpenRouter) in AI model
  settings; the key goes only to the chosen router.
- Peers: the finder lists each practice's origin in `allowed_peers` with a closed peer
  policy, and calls each practice network only after a consent card.
- Site actions are grounded in the page's own code: reads (`check_eligibility`), reversible
  writes (`set_search`, `record_answer`) and irreversible actions (`request_registration`,
  `clear_record`) that the visitor confirms in a dialog that shows the site's own check.
- Practices share reads with every site through their action bridge, and share
  `request_place` only with the finder. It opens in the practice's own window.
- Fail-closed: refusals return the site's reason and nothing changes; personal details
  never enter partner requests or agent-visible state.

## Readable by every kind of agent

| Layer | Where |
| --- | --- |
| Open agentic web | `agent-manifest.json`, `<network>.network.json`, action bridge |
| OpenList status format | `openlist.json` on each practice ([schema](kit/openlist-status.schema.json)) |
| MCP (Streamable HTTP, read-only) | `https://openlist.somarajuramprasadie.workers.dev/mcp`: `find_gp_practices`, `get_country_guide` |
| WebMCP | Page tools: `find_gp_practices`, `get_country_guide` (finder), `get_practice_status`, `check_eligibility` (practice) |
| llms.txt | `/llms.txt` on every site |
| A2A agent card | `/.well-known/agent-card.json` on every site |
| schema.org | `MedicalClinic` JSON-LD with `isAcceptingNewPatients` on every practice page |

## For practices: the Practice Kit

```shell
node kit/build-practice.mjs my-practice.json \
  --base https://my-practice.example/ \
  --finder https://openlist.somarajuramprasadie.workers.dev/ \
  --out site
```

Upload `site/` to any static host, with the headers in `site/_headers`. See [kit/README.md](kit/README.md).

## Run it yourself

Needs Node.js 22 or newer.

```shell
node tools/build-all.mjs --env live      # or --env local for 127.0.0.1/localhost addresses
node --test "tests/*.test.mjs"           # 30 tests: rules, record chain, networks, actions, bridges
node vendor/agentify/scripts/serve_site.mjs dist/finder --port 8080
node tools/deploy.mjs                    # each site as its own Cloudflare Worker (needs CLOUDFLARE_API_TOKEN)
```

## Repository

| Path | What |
| --- | --- |
| `data/countries.json` | Patient types, sourced figures and the refused route for IE, UK, CA, US |
| `data/practices/*.json` | The demo practices, in the OpenList status format |
| `kit/` | The Practice Kit: `build-practice.mjs` and the practice site template |
| `hub/` | The OpenList finder: page, actions, bridge, network builder |
| `tools/` | Build-all, deploy, and the Worker that serves each site (with the MCP endpoint) |
| `tests/` | Node tests |
| `vendor/agentify/` | The open agentic web browser runtime and network build tools, vendored unchanged (Apache 2.0) |

## Limits, honestly

- The practices are demos. A real deployment needs real practices to publish their status,
  which the kit makes a ten-minute job.
- The record proves what was saved in your browser and in what order. It isn't a signed
  statement from a practice.
- The figures are cited on the page and in `data/countries.json`. Check the official pages
  before relying on a rule.
- Chat needs an AI key that allows browser calls (CORS). The no-key check works for everyone.

## License

MIT for OpenList's own code (see `LICENSE`). `vendor/agentify/` is Apache 2.0.
