# OpenList: Devpost submission kit

## Name
OpenList: find a GP who will actually take you

## Tagline (under 200 characters)
GP practices publish their own agents. OpenList asks them for you, with your OK for each, and turns every "sorry, we're full" into dated proof you can use.

## Site URL
https://openlist.somarajuramprasadie.workers.dev/

## Agent network URL
https://openlist.somarajuramprasadie.workers.dev/openlist_guide

## Source
https://github.com/dataanalystram/Openagenticwebchallenge

## Description

### The problem
Finding a family doctor has become a full-time job in several countries. In Ireland, three in
four GPs were not taking new medical card patients (Irish College of GPs research, reported by
The Irish Times, May 2025), and 5,775 people asked the HSE for help finding a GP between
January and July 2026 (RTÉ). Canada has 5.9 million adults with no regular primary care
(OurCare 2025). In the US, 102 million people live in primary care shortage areas (HRSA,
September 2026).

The work is the same everywhere. You phone practice after practice. Nobody keeps track. When
nobody can take you, the official route (in Ireland, the HSE assigns a GP to a medical card
holder refused by three practices) needs evidence you never wrote down.

### What OpenList does
- **Every practice runs its own agent on its own website.** With the OpenList Practice Kit, a
  practice fills in one JSON file and gets a full open agentic website: its page, a public
  status file (`openlist.json`), its own agent network, and an action bridge that lets other
  agent sites ask it questions. There is no central platform, and the practice's own rules
  decide every answer.
- **OpenList asks practices for you.** The OpenList agent calls each practice's agent network
  in your browser, on your own key, after you approve a consent card naming the practice.
  Only a short question is sent, never your name.
- **Every answer becomes evidence.** Answers are dated and hash-chained into a record that
  stays in your browser, with what it means under your country's rules ("3 refusals
  recorded: the HSE can now assign you a GP, 1800 700 700").
- **You join on the practice's own site.** When a practice can take you, its window opens.
  You check the request and type your details there, never in the chat.
- **It works with no AI key too.** "Check practices now" reads every practice's public status
  file after a consent dialog, and applies the same rules in the page.
- **Four countries, one model:** Ireland, England, Ontario and the US, each with its own
  patient types and official route when you are refused.

### How it uses the open agentic web
- 8 sites on 8 origins: the finder plus 7 demo practices, each with `agent-manifest.json`, a
  resolved network file and the browser runtime. All 8 pass the Stage 1 conformance check.
- Partner calls: the finder lists every practice in `allowed_peers` (closed peer policy) and
  calls them only after consent cards. Practices share `get_practice_state` and
  `check_eligibility` with every site, and `request_place` only with the finder, opening in
  the practice's own window.
- Grounded site actions with real effects: reads, reversible writes (`set_search`,
  `record_answer`) and irreversible actions (`request_registration`, `clear_record`) that the
  visitor confirms in a dialog showing the site's own check.
- Two agents per site: a front agent and a specialist that owns the irreversible action.

### Readable by any agent, not just ours
Every site also publishes `llms.txt`, an A2A agent card, schema.org `MedicalClinic` data with
`isAcceptingNewPatients`, and WebMCP page tools. The finder runs a read-only MCP server at
`/mcp` (`find_gp_practices`, `get_country_guide`).

### Shared tools for the community
- **OpenList Practice Kit**: one command turns any practice's JSON into a conforming
  agentic site. The same pattern works for any capacity-limited local service: childcare,
  dentists, home care.
- **OpenList status format** with a JSON Schema, and a tamper-evident answer record anyone
  can reuse.

### Honest limits
The practices are demos with made-up data. The record proves what was saved in your browser
and in what order, not a signed statement from a practice.

## Video script (under 2 minutes, you on camera, the browser on screen)

0:00 to 0:15, on camera: "In Ireland, three in four GPs weren't taking new medical card
patients. I live in Limerick. Finding a GP means phoning practice after practice, and when they
all say no, you need proof for the HSE."

0:15 to 0:35, browser, finder: pick Ireland, Medical card, V94. Click "Check practices now". Show
the consent dialog naming each practice. Allow. Four answers appear, one open and three full.
Scroll to Your record: "Three refusals, dated and chained. The HSE route is right here."

0:35 to 1:05, browser, assistant: "Same thing, but with the agent." Type "I have a medical card
and live in V94. Who can take me?" Show the consent card for each practice, the table that
comes back, and the record growing. "Each practice answered from its own website. OpenList has
no database."

1:05 to 1:25: "Ask Curragower to add me." The practice's own window opens. Type the name there.
"My details never go into the chat. The chat just gets a reference."

1:25 to 1:45: switch the country tabs to the UK, Canada and the US. "Same problem, different
rules." Show the Practice Kit section: "Any practice can publish this in ten minutes."

1:45 to 1:55, on camera: "OpenList. The open web, asking for you, and keeping the receipts."
