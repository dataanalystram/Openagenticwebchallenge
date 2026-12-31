# OpenList: find a GP who will actually take you

[![Test](https://github.com/dataanalystram/Openagenticwebchallenge/actions/workflows/test.yml/badge.svg)](https://github.com/dataanalystram/Openagenticwebchallenge/actions/workflows/test.yml)

**Try it:** https://openlist.somarajuramprasadie.workers.dev/ · **GitHub Pages copy:** https://dataanalystram.github.io/Openagenticwebchallenge/ · **Agent network:** `https://openlist.somarajuramprasadie.workers.dev/openlist_guide`

![OpenList home page](docs/screenshots/01-home.png)

**Demo video (silent cut with captions, 1:51):** [docs/video/OpenList-submission-silent.mp4](docs/video/OpenList-submission-silent.mp4). Narration script: [docs/VIDEO.md](docs/VIDEO.md).

## The problem

Finding a family doctor who is taking new patients has turned into a part-time job.

| | The evidence |
| --- | --- |
| Ireland | Three in four GPs were not taking new medical card patients (Irish College of GPs research, reported by The Irish Times, 17 May 2025). 5,775 medical card and GP visit card holders asked the HSE for help finding a GP between January and July 2026 (RTÉ News, 5 August 2026). |
| England | One full-time GP for every 2,220 patients (The BMJ, NHS workforce data, 18 February 2026). Only 56.9% found it easy to reach their practice by phone (GP Patient Survey 2026). |
| Canada | 5.9 million adults have no regular primary care provider (OurCare, 2025). |
| United States | 102 million people live in primary care shortage areas (HRSA, September 2026). New patients also have to match the practice's insurance networks. |

The work is the same in every country:

1. **You phone practice after practice**, during working hours. Most say "we're full", and some never answer.
2. **Nothing tells you who is open to someone like you.** Directories list practices, not whether they take medical card, NHS out-of-area, OHIP or Medicaid patients this week.
3. **Nobody keeps the evidence.** In Ireland, the HSE assigns a GP to a medical card or GP visit card holder refused by 3 practices. People rarely have a dated list of who said no.
4. **Practices answer the same call over and over.**

## What OpenList does

![The problem we solve, as shown on the site](docs/screenshots/02-problem.png)

- **Every practice runs its own agent on its own website.** With the OpenList Practice Kit, a
  practice fills in one JSON file and gets its page, a public status file (`openlist.json`), its
  own agent network and an action bridge. Its own code decides every answer. There's no central
  platform or database.
- **OpenList asks the practices for you.** Its agent calls each practice's agent network in your
  browser, on your own AI key, after you approve a card naming that practice. The practice gets
  a short question such as "Can you take a medical card patient in V94?", and never your name.
- **Every answer becomes evidence.** Answers are dated and hash-chained into a record that stays
  in your browser. OpenList then tells you what the record means under your country's rules,
  for example "3 refusals recorded: the HSE can now assign you a GP, 1800 700 700".
- **You join on the practice's own site.** When a practice can take you, its own window opens.
  You check the request and type your details there, never in the chat.
- **No AI key? It still works.** "Check practices now" reads every practice's public status file
  after one consent dialog, and applies the same rules in the page.

### Real data you can use today

The demo practices show how it works once practices publish a status. To make it useful now,
the Irish finder also loads the **real HSE list of 2,876 GPs with a medical card contract**
(PCRS, published 30 December 2026), grouped by Local Health Office. Your Eircode routing key picks
the health area. The list doesn't say who is taking new patients, so you phone them and log each
answer with one button. Phone answers go into the same chained record, marked "phone call".

When practices say no, **Write my letter** turns the record into a letter to the body that can
help: the HSE (which assigns a GP after 3 refusals), your Integrated Care Board in England,
Health Care Connect in Ontario, or your health plan in the US. You fill in your own details and
send it yourself. OpenList sends nothing.

| Real HSE list, with one-tap logging | A letter built from your record |
| --- | --- |
| ![Real medical card GPs near Limerick](docs/screenshots/11-real-hse-list.png) | ![The letter](docs/screenshots/10-letter.png) |

The list is refreshed with `python3 tools/import-hse-gms.py` (see the file for the steps).

| Consent first | Answers, sorted | A record you can take to the HSE |
| --- | --- | --- |
| ![Consent dialog](docs/screenshots/04-consent.png) | ![Results](docs/screenshots/05-results.png) | ![Record](docs/screenshots/06-record.png) |

## How the agents work

![How the agents work](docs/screenshots/03-how-agents-work.png)

```
 You (your browser, your key)        OpenList site                         Each practice's own site
 ───────────────────────────         ─────────────                         ────────────────────────
 "Medical card, V94.            ──▶  openlist_guide (front agent)
  Who can take me?"                   │  website_list_practices  (directory, by area)
                                      │
                                      │  consent card per practice  ◀── you approve or decline
                                      ├────────────────────────────────▶  curragower_desk
                                      │  "Can you take a medical_card        │ website_check_eligibility
                                      │   patient in V94?"                   │ (practice's own code, own origin)
                                      │◀──────────── "Yes, first appt ~6 days"┘
                                      │
                                      └─▶ openlist_records
                                            website_record_answer  (dated, hash-chained)
                                            "1 open, 3 refused. Ask Curragower?"

 "Ask Curragower to add me"     ──▶  curragower_desk ─▶ request_place: opens the practice's own
                                      window. You type your name there; the chat gets a reference.
```

- **8 sites on 8 origins**: the finder and 7 demo practices (4 Irish, 1 English, 1 Ontario, 1 US).
- **Peers**: the finder lists every practice in `allowed_peers` with a closed peer policy, and the
  runtime asks before every partner call.
- **Site actions grounded in page code**: reads (`check_eligibility`, `list_practices`), reversible
  writes (`set_search`, `record_answer`) and irreversible actions (`request_registration`,
  `clear_record`) that the visitor confirms in a dialog showing the site's own check.
- **Fail-closed**: a refusal returns the site's reason and changes nothing. Personal details never
  reach a partner request or agent-visible state.
- **Two agents per site**: a front agent and a specialist that owns the irreversible action.

## Four countries, one model

![Country guide](docs/screenshots/08-countries.png)

| Country | Patient types | When nobody will take you |
| --- | --- | --- |
| Ireland | Private, medical card, GP visit card | After 3 refusals, the HSE GP Assignment route (card holders) |
| England | NHS in-area, out-of-area, temporary | A written reason within 14 days, then your Integrated Care Board |
| Ontario | OHIP | Health Care Connect |
| United States | Insurance network, Medicare, Medicaid, self-pay | Health centers with sliding fees (HRSA Find a Health Center) |

## For practices: the Practice Kit

**No-code sign-up:** [join.html](https://openlist.somarajuramprasadie.workers.dev/join.html) lets a receptionist fill in who the practice is taking, check the area codes, and download the practice file or open a prefilled request on GitHub. It runs in the browser and sends nothing. A test builds that file into a full practice site. Guide for staff: [docs/PRACTICE-GUIDE.md](docs/PRACTICE-GUIDE.md).

![The join page](docs/screenshots/13-join.png)

![A demo practice built with the kit](docs/screenshots/09-practice.png)

```shell
node kit/build-practice.mjs my-practice.json \
  --base https://my-practice.example/ \
  --finder https://openlist.somarajuramprasadie.workers.dev/ \
  --out site
```

One JSON file in, a complete site out: the page, the "Can you take me?" check, the request form,
the status file, the agent network, the bridge, `llms.txt`, an A2A agent card, schema.org
`MedicalClinic` data and WebMCP tools. See [kit/README.md](kit/README.md) and the
[status schema](kit/openlist-status.schema.json). The same pattern fits any local service
with limited places, such as childcare, dentists and home care.

## Readable by every kind of agent

| Layer | Where |
| --- | --- |
| Open agentic web | `agent-manifest.json`, `<network>.network.json`, action bridge |
| OpenList status format | `openlist.json` on every practice, CORS-open |
| MCP (Streamable HTTP, read-only) | `https://openlist.somarajuramprasadie.workers.dev/mcp`: `find_gp_practices`, `get_country_guide` |
| WebMCP | Finder: `find_gp_practices`, `get_country_guide`. Practice: `get_practice_status`, `check_eligibility` |
| llms.txt | `/llms.txt` on every site |
| A2A agent card | `/.well-known/agent-card.json` on every site |
| schema.org | `MedicalClinic` JSON-LD with `isAcceptingNewPatients` |
| Deep links | `/?country=IE&type=medical_card&area=V94` fills the search and contacts nobody |

## Design

The pages follow [Hallmark](https://github.com/Nutlope/hallmark), an open design system that rejects AI-default patterns. They use its Almanac structure (two rule weights, square corners, tables set like a reference book) in OpenList’s own teal and cream colours. Each practice page uses its own colour from its status file as that accent. Every colour and font is a token, and the fonts are self-hosted, so the pages make no third-party requests.

The pages were checked with Hallmark's `sloplint` at eight widths in a real browser:

| Page | Floor failures | Notes |
| --- | --- | --- |
| Finder | 1 | The country guide screen carries about 150 words. Each line is a sourced figure or an official route, so it stays. |
| Practice | 2 | The first screen carries the practice's status table, which is its answer. The hero count includes the demo banner. |

Every waiver and its reason is recorded at the top of each stylesheet.

**Accessibility:** axe-core (WCAG 2.1 AA plus best practice) reports 0 issues on the finder at desktop and phone widths, on a practice page and on the join page, with no sideways scrolling on a 390 px phone. Checked on 31 Dec 2026.

## For judges: where to look

| Criterion | Evidence |
| --- | --- |
| Technical implementation | 8 live sites pass the Stage 1 conformance check (below). Cross-origin partner calls with consent, a bridge that shares reads with everyone and the request only with the finder, a hash-chained record, an MCP server, WebMCP, and 65 automated tests. |
| Design | One page tells the story: the problem, the search, the answers, the record and how the agents work. Plain language throughout, every figure sourced and dated, and works without a key. |
| Potential impact | A measured problem in four countries. In Ireland it works today on the real HSE list of 2,876 medical card GPs, and turns refusals into a letter for GP assignment. A kit any practice can deploy in minutes, and a status format and record any agent site can reuse. |
| Quality of the idea | Agents ask the practices themselves, so answers come from the source, and every "no" becomes evidence. Privacy is by design: no account, no server-side data, and no names in agent traffic. |

### Try it in two minutes

1. Open the [finder](https://openlist.somarajuramprasadie.workers.dev/?country=IE&type=medical_card&area=V94) and click **Check practices now**. Allow the dialog.
2. Look at **Your record**: four dated, chained lines and what they mean.
3. In **Ask OpenList**, open AI model settings and choose **Connect with OpenRouter** (free model) or paste a key. Ask: "I have a medical card and live in V94. Who can take me?" Approve each practice's card.
4. Say "Ask Curragower to add me". The practice's own window opens.
5. Under **Real medical card GPs near Limerick**, press **Said no** on two real practices, then **Write my letter** in your record.
6. Switch the country to the United States, choose private insurance, ZIP 02115 and plan "Aetna", and see "not in your insurance network".

## Testing

```shell
node tools/build-all.mjs --env live
node --test "tests/*.test.mjs"
```

**67 tests, all passing.** They cover:

- **Rules**: every practice × patient type × area, closed beating out-of-area, missing areas
  flagged, and US plans listed when none is given.
- **Area codes**: Eircodes, UK postcodes with and without spaces, Canadian postal codes and ZIP+4,
  plus wrong-country codes rejected before anyone is contacted.
- **Misbehaving practices**: down (503), slow (8-second timeout), broken JSON, and a status file
  that claims to be another practice. Each is reported as unreachable, never as a refusal.
- **Record**: tampering, reordering and re-dating are detected. Corrupt storage starts fresh. A
  practice that reopens no longer counts as a refusal. Advice is checked for each country.
- **Requests**: duplicate requests, bad contacts and unlisted patient types are refused, and HTML
  in practice data is escaped.
- **Each site**: status, network and manifest agree; every action matches the manifest; the bridge
  shares what it should; no secrets are published.
- **Worker and MCP**: headers, 404s, path traversal, methods, and JSON-RPC errors (parse, unknown
  method, invalid request, oversized body, batches, notifications).

**Conformance (Stage 1 checker, scripted model):** PASS on all 8 sites and on the GitHub Pages copy.

| Site | Result |
| --- | --- |
| openlist (finder) | PASS |
| curragower, abbeyriver, ballinacurra, mungretgate | PASS |
| kirkstall, danforth, riverway | PASS |
| GitHub Pages copy of the finder | PASS |

**Browser runs on the live sites** covered the no-key check, declining consent, a bad Eircode, a
lowercase Eircode with no space, UK in-area and out-of-area, US in-network and out-of-network,
a Canadian waiting list from a deep link, a practice request, a duplicate request, and bad
contact details.

## Run it yourself

Needs Node.js 22 or newer. No npm packages.

```shell
node tools/build-all.mjs --env local --dist /tmp/openlist-local
node tools/serve-local.mjs /tmp/openlist-local     # finder on http://127.0.0.1:8080/, practices on :8081 to :8087
node tools/deploy.mjs                              # each site as its own Cloudflare Worker (needs CLOUDFLARE_API_TOKEN)
CHROME=/path/to/chrome node tools/screenshots.mjs  # regenerate the screenshots from the local build
```

### GitHub Pages copy

The finder also runs from GitHub Pages, on the `gh-pages` branch. It talks to the same practice
sites, which allow both finder addresses to open their request window. GitHub Pages can't run the
MCP server, so the copy points MCP clients at the main site.

```shell
node hub/build-hub.mjs --env pages --out site     # then publish site/ to the gh-pages branch
```

## Repository

| Path | What |
| --- | --- |
| `data/countries.json` | Patient types, sourced figures and the route when refused, for IE, UK, CA and US |
| `data/practices/*.json` | The demo practices, in the OpenList status format |
| `kit/` | The Practice Kit: `build-practice.mjs`, the practice site template and the status schema |
| `hub/` | The OpenList finder: page, actions, bridge and network builder |
| `tools/` | Build, local serve, deploy, screenshots, and the Worker that serves each site with MCP |
| `tests/` | Node tests |
| `vendor/agentify/` | The open agentic web browser runtime and network build tools, vendored unchanged (Apache 2.0) |

## Contest rules check

| Rule (Devpost official rules) | How OpenList meets it |
| --- | --- |
| Public, conforming `.json` agent network, browser `runtime`, interface | Every site publishes `agent-manifest.json`, a network file and `runtime/`, with a chat panel and settings. All 8 pass `conformance/check_site.mjs`. |
| Optional interface to configure LLMs and keys | AI model settings: Connect with OpenRouter or Otari, or paste a key. The key goes only to the chosen router (check P6). No key is ever in the site files. |
| Agents interact with the site, other agentic sites, and can be called | Site actions on every page, cross-origin calls from the finder to 7 practice sites, and a bridge plus MCP so other agents can call them. |
| Free, unrestricted testing until judging ends | Free hosting, no account, and a no-key path for every judge. |
| Original work, open source used within its licence | MIT code. The vendored runtime is Apache 2.0 (see `NOTICE.md`), and Hallmark's tokens are MIT. |
| Third-party data authorised | HSE PCRS list and cited figures are public. Demo practices are made up and labelled. |
| Video under 2 minutes, entrant explaining, no copyrighted music | 1:51 cut with captions in `docs/video/`, narrated by the entrant from the timed script in `docs/VIDEO.md`. No music. |

## Tested with a real AI model

On 31 Dec 2026 the live finder ran a full conversation on a real model (Otari EU, `alibaba/qwen3.8-flash`): it asked the visitor's OK for each practice, called four practices' own agents on their own sites, saved every answer to the record and offered next steps. Screenshot: `docs/screenshots/12-real-ai-chat.png`.

## Limits, honestly

- The 7 status-publishing practices are demos with made-up data, labelled on every page. The
  HSE list is real, but it shows contracts, not who is taking patients. A real rollout needs
  practices to publish their status.
- England: the NHS keeps an "accepting new patients" flag for GP practices, but its API needs NHS approval for each use case, so OpenList links to the NHS finder instead of reading it.
- The record proves what was saved in your browser and in what order. It isn't a signed
  statement from a practice.
- Figures are cited with dates. Check the official pages before relying on a rule.
- Chat needs an AI provider. The no-key check works for everyone.

## License

MIT for OpenList's own code (see `LICENSE`). `vendor/agentify/` is Apache 2.0. `tokens.css` and `base.css` come from Hallmark's scaffold (MIT). The fonts (Hanken Grotesk, Newsreader and IBM Plex Mono) are under the SIL Open Font License.
