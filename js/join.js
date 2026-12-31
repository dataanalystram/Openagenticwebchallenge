// "Join as a practice": a form that writes the practice's OpenList file in the browser.
// Nothing is sent anywhere. The practice downloads the file, or opens a prefilled request
// on GitHub, and the Practice Kit turns it into its own agent site.

const REPO = "https://github.com/dataanalystram/Openagenticwebchallenge";
const form = document.getElementById("join-form");
const out = document.getElementById("join-json");
const typesBox = document.getElementById("join-types");
const countrySel = document.getElementById("j-country");
const areaHint = document.getElementById("j-area-hint");
const errorBox = document.getElementById("join-error");
let countries = {};

function slug(text) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "your-practice";
}

function list(text) {
  return text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function renderTypes() {
  const info = countries[countrySel.value];
  if (!info) return;
  areaHint.textContent = `${info.area_label}, for example ${info.area_example.split(" ")[0]}. Separate several with commas.`;
  typesBox.replaceChildren();
  for (const t of info.patient_types) {
    const row = document.createElement("fieldset");
    row.className = "join-type";
    row.innerHTML = `
      <legend>${t.label}</legend>
      <label>Status
        <select name="status-${t.id}">
          <option value="open">Taking new patients</option>
          <option value="waitlist">Waiting list open</option>
          <option value="closed" selected>Not taking new patients</option>
        </select>
      </label>
      <label>Weeks to wait or days to first visit <input name="wait-${t.id}" type="number" min="0" max="520" inputmode="numeric"></label>
      <label class="wide">Short note for patients <input name="note-${t.id}" maxlength="160" placeholder="For example: taking patients who live in V94."></label>`;
    typesBox.append(row);
  }
}

function build() {
  const data = new FormData(form);
  const info = countries[countrySel.value];
  const name = String(data.get("name") || "").trim();
  const id = slug(name);
  const accepting = {};
  for (const t of info?.patient_types || []) {
    const status = String(data.get(`status-${t.id}`) || "closed");
    const wait = Number(data.get(`wait-${t.id}`));
    const note = String(data.get(`note-${t.id}`) || "").trim();
    const entry = { status };
    if (Number.isFinite(wait) && String(data.get(`wait-${t.id}`)) !== "") {
      if (status === "waitlist") entry.wait_weeks = wait;
      if (status === "open") entry.first_appointment_days = wait;
    }
    if (note) entry.note = note;
    accepting[t.id] = entry;
  }
  return {
    id,
    name: name || "Your Practice",
    network: `${id.replace(/-/g, "_")}_desk`,
    country: countrySel.value,
    city: String(data.get("city") || "").trim(),
    address: String(data.get("address") || "").trim(),
    areas: list(String(data.get("areas") || "")).map((a) => a.toUpperCase()),
    languages: list(String(data.get("languages") || "English")),
    hours: list(String(data.get("hours") || "")),
    accessibility: list(String(data.get("accessibility") || "")),
    services: list(String(data.get("services") || "General consultations")),
    accepting,
    updated: today(),
  };
}

function problems(doc) {
  const info = countries[doc.country];
  const issues = [];
  if (!doc.name || doc.name === "Your Practice") issues.push("Add the practice name.");
  if (!doc.address) issues.push("Add the address.");
  if (!doc.areas.length) issues.push(`Add at least one ${info.area_label} area.`);
  const pattern = new RegExp(info.area_pattern);
  const bad = doc.areas.filter((a) => !pattern.test(a));
  if (bad.length) issues.push(`These areas don't look like ${info.area_label} areas: ${bad.join(", ")}.`);
  return issues;
}

function update() {
  const doc = build();
  out.textContent = JSON.stringify(doc, null, 2);
  const issues = problems(doc);
  errorBox.textContent = issues.join(" ");
  errorBox.hidden = issues.length === 0;
  return { doc, issues };
}

function download() {
  const { doc, issues } = update();
  if (issues.length) { errorBox.focus(); return; }
  const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${doc.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function request() {
  const { doc, issues } = update();
  if (issues.length) { errorBox.focus(); return; }
  const body = `Please add our practice to OpenList.\n\n\`\`\`json\n${JSON.stringify(doc, null, 2)}\n\`\`\`\n`;
  const url = `${REPO}/issues/new?title=${encodeURIComponent(`Add practice: ${doc.name}`)}&body=${encodeURIComponent(body)}`;
  window.open(url, "_blank", "noopener");
}

async function copy() {
  const { doc } = update();
  const button = document.getElementById("j-copy");
  try {
    await navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
    button.textContent = "Copied";
  } catch {
    button.textContent = "Select the text to copy";
  }
  setTimeout(() => { button.textContent = "Copy"; }, 2000);
}

async function start() {
  const res = await fetch("countries.json");
  countries = (await res.json()).countries;
  renderTypes();
  update();
  countrySel.addEventListener("change", () => { renderTypes(); update(); });
  form.addEventListener("input", update);
  form.addEventListener("submit", (e) => { e.preventDefault(); download(); });
  document.getElementById("j-request").addEventListener("click", request);
  document.getElementById("j-copy").addEventListener("click", copy);
}

start().catch(() => {
  errorBox.hidden = false;
  errorBox.textContent = "The country list didn't load. Reload the page to try again.";
});
