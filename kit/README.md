# OpenList Practice Kit

Turn one JSON file into a complete open agentic website for a GP practice:

- the practice page, with "Who we are taking", a "Can you take me?" check and a request form;
- `openlist.json`, its public status in the OpenList format, readable by any site (CORS);
- its own agent network (front desk plus a registrations agent), run in the visitor's browser;
- an action bridge that shares `get_practice_state` and `check_eligibility` with every agent
  site, and `request_place` with the OpenList finder only, in the practice's own window;
- `llms.txt`, an A2A agent card, schema.org `MedicalClinic` data and WebMCP page tools.

## 1. Describe your practice

```json
{
  "id": "your-practice",
  "name": "Your Practice",
  "network": "your_practice_desk",
  "country": "IE",
  "city": "Limerick",
  "address": "1 Main Street, Limerick",
  "areas": ["V94"],
  "languages": ["English"],
  "hours": ["Mon to Fri 9:00 to 17:00"],
  "accessibility": ["Step-free entrance"],
  "services": ["General consultations"],
  "accepting": {
    "private": { "status": "waitlist", "wait_weeks": 10, "note": "Private list full. Waiting list open." },
    "medical_card": { "status": "open", "first_appointment_days": 6, "note": "Taking medical card patients in V94." },
    "gp_visit_card": { "status": "closed", "note": "GP visit card list is full." }
  },
  "theme": "#155e63",
  "updated": "2026-12-30"
}
```

`status` is `open`, `waitlist` or `closed`. Patient types per country are in
`data/countries.json`: IE `private`, `medical_card`, `gp_visit_card`; UK `nhs_in_area`,
`nhs_out_of_area`, `temporary`; CA `provincial_card`; US `private_insurance`, `medicare`,
`medicaid`, `self_pay` (add `insurance_networks` for US practices). `areas` are routing
keys: Eircode routing key, UK postcode district, first three characters of a Canadian postal
code, first three digits of a US ZIP code. The schema is `openlist-status.schema.json`.

## 2. Build

```shell
node kit/build-practice.mjs your-practice.json --base https://your.site/ --finder https://openlist.somarajuramprasadie.workers.dev/ --out site
```

The build validates your file, writes the site, builds the agent network with the runtime's
own validator, and prints any problem.

## 3. Host

Upload `site/` to any static host. Serve the files listed in `site/_headers` with the headers
given there (`Access-Control-Allow-Origin: *` on the public agent files, and the
Content-Security-Policy on `runtime/sandbox-worker.js`). Don't block framing of `bridge/`.

When your list opens or closes, edit the JSON and build again. That's the only upkeep.

## Your rules stay yours

The eligibility rules run in your own site's code (`js/openlist-core.js`), so every caller
gets the same answer as your own page. No visitor details reach any agent: people type them
in your window, and callers get only a reference.
