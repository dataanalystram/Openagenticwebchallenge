# OpenList guide for practice staff

For a receptionist or practice manager. No technical knowledge is needed, and it takes about five minutes.

## What it does for you

Patients and their assistants stop phoning to ask "are you taking new patients?". Your own page answers
for you, using the rules you set, and it never collects personal details on anyone else's site.

## 1. Fill in the form

Open **Join as a practice** on the OpenList site (`join.html`) and fill in:

- your practice name, address and the areas you serve (Eircode routing keys like `V94`, UK postcode
  districts like `LS5`, the first three characters of a Canadian postal code, or the first three digits of a US ZIP)
- for each patient type: **taking new patients**, **waiting list open** or **not taking new patients**,
  plus how long the wait is and a short note

The form runs in your browser. Nothing is sent until you choose to.

## 2. Get your page online (free)

Pick one:

- **Ask us to host it.** Press "Ask us to host it (GitHub)". It opens a request with your file already filled in.
- **Host it yourself.** Download your file, then whoever looks after your website runs
  `node kit/build-practice.mjs your-file.json --out site` and uploads the `site` folder to any free
  static host, such as Cloudflare Pages or GitHub Pages.

## 3. Keep it up to date

When your list opens or closes, change the status in the form and do step 2 again. That's the only upkeep.
Every answer shows the date you last updated it, so patients know how fresh it is.

## What patients see and what you control

- Patients see your status for their patient type and area, and the next step you give them.
- Assistants (AI agents) ask your page through its own small agent, which follows your rules.
- If a patient asks for a place, it opens in **your** page's own window, where they type their details for you.
  OpenList never sees them.
- You can remove your page at any time.

Questions or problems: open an issue on the project's GitHub page.
