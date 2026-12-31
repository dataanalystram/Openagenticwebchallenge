// The OpenList finder page: the search form, the no-key check of practices' status
// files, the visitor's record of answers, and the country guide. The page's buttons
// and the assistant call the same methods on App.page.
import { NextSteps, PHONE_OUTCOMES } from "./next-steps.js";
import { AnswerChain, OpenListRules } from "./openlist-core.js";
import { COUNTRIES, DIRECTORY } from "./hub-data.js";
import { RecordStore } from "./record-store.js";
import { Directory } from "./directory.js";
import { FinderTools } from "./finder-tools.js";

/**
 * Plain words for each decision.
 */
export const DECISION_WORDS = {
  can_register: "Taking patients like you",
  waitlist: "Waiting list open",
  closed: "Not taking patients like you",
  out_of_area: "Outside its area",
  out_of_network: "Not in your insurance network",
  not_offered: "Does not list this patient type",
  unreachable: "Could not be reached",
};

/**
 * Short words for each answer, as a letter lists them.
 */
const LETTER_WORDS = {
  closed: "said no",
  waitlist: "waiting list only",
  out_of_area: "outside its area",
  out_of_network: "not in my insurance network",
  not_offered: "does not take this patient type",
  unreachable: "could not be reached",
};

/**
 * The finder page.
 */
export class FinderPage {
  /**
   * :param doc: The document, or a stand-in in tests.
   * :param record: The record store.
   * :param fetcher: The fetch function used to read practices' status files.
   */
  constructor(doc, record, fetcher = globalThis.fetch?.bind(globalThis)) {
    this.doc = doc;
    this.record = record;
    this.fetcher = fetcher;
    this.lastResults = [];
    this.busy = false;
    this.search = { country: "IE", patientType: "medical_card", area: "", plan: "" };
  }

  /**
   * Wire the page's own controls. The page works without the assistant.
   */
  mount() {
    const form = this.doc?.querySelector("#search-form");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.readForm();
      this.checkWithConsent();
    });
    this.doc?.querySelector("#search-country")?.addEventListener("change", () => {
      this.readForm();
      const area = this.doc?.querySelector("#search-area");
      if (area) {
        area.value = "";
      }
      this.search.area = "";
      this.lastResults = [];
      this.doc?.querySelector("#results")?.replaceChildren();
      this.setNotice("");
      this.renderPatientTypes();
      this.showCountry(this.search.country);
    });
    this.doc?.querySelector("#search-type")?.addEventListener("change", () => this.readForm());
    for (const tab of (this.doc?.querySelectorAll("[data-country-tab]") ?? [])) {
      tab.addEventListener("click", () => this.showCountry(tab.dataset.countryTab));
    }
    this.doc?.querySelector("#record-print")?.addEventListener("click", () => globalThis.print?.());
    this.doc?.querySelector("#record-download")?.addEventListener("click", () => this.downloadRecord());
    this.doc?.querySelector("#record-clear")?.addEventListener("click", () => this.clearFromPage());
    this.doc?.querySelector("#ask-assistant")?.addEventListener("click", () => {
      this.readForm();
      this.doc?.querySelector("#assistant")?.scrollIntoView({ behavior: "smooth" });
      const input = this.doc?.querySelector("#ns-input");
      if (input && !input.value) {
        input.value = this.assistantPrompt();
        input.focus();
      }
    });
    this.doc?.querySelector("#phone-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = this.doc.querySelector("#phone-practice");
      const outcome = this.doc.querySelector("#phone-outcome");
      this.readForm();
      this.logPhone({ name: name?.value }, outcome?.value).then((ok) => {
        if (ok && name) {
          name.value = "";
        }
      });
    });
    this.doc?.querySelector("#letter-open")?.addEventListener("click", () => this.openLetter());
    this.doc?.querySelector("#letter-close")?.addEventListener("click", () => this.doc.querySelector("#letter-dialog")?.close());
    this.doc?.querySelector("#letter-copy")?.addEventListener("click", async () => {
      const text = this.doc.querySelector("#letter-text")?.textContent || "";
      const said = this.doc.querySelector("#letter-said");
      try {
        await globalThis.navigator?.clipboard?.writeText(text);
        if (said) said.textContent = "Copied.";
      } catch {
        if (said) said.textContent = "Select the text and copy it.";
      }
    });
    this.renderPatientTypes();
    this.applyLink(globalThis.location?.search || "");
    this.showCountry(this.search.country);
    this.renderRecord();
  }

  /**
   * Fill the search from a shared link, such as ?country=IE&type=medical_card&area=V94.
   * It only fills the form: nothing is contacted until the visitor asks.
   *
   * :param query: The page's query string.
   * :return: The search, or null when the link names no valid search.
   */
  applyLink(query) {
    const params = new URLSearchParams(query);
    const country = (params.get("country") || "").toUpperCase();
    if (!COUNTRIES[country]) {
      return null;
    }
    const types = COUNTRIES[country].patient_types;
    const type = types.some((t) => t.id === params.get("type")) ? params.get("type") : types[0].id;
    const area = OpenListRules.normaliseArea(params.get("area") || "");
    const result = this.setSearch({ country, patientType: type, area, plan: (params.get("plan") || "").slice(0, 80) });
    return result.ok ? result.search : null;
  }

  /**
   * A first message for the assistant, from the search form.
   *
   * :return: The message.
   */
  assistantPrompt() {
    const country = COUNTRIES[this.search.country];
    const type = country.patient_types.find((t) => t.id === this.search.patientType)?.label || this.search.patientType;
    const area = this.search.area || country.area_example;
    return `I'm looking for a GP in ${country.name}. Patient type: ${type}. I live in ${area}. Which practices can take me?`;
  }

  /**
   * Read the search form into this.search.
   *
   * :return: The search.
   */
  readForm() {
    const value = (selector) => this.doc?.querySelector(selector)?.value ?? "";
    const country = value("#search-country") || this.search.country;
    this.search = {
      country: COUNTRIES[country] ? country : "IE",
      patientType: value("#search-type") || this.search.patientType,
      area: value("#search-area"),
      plan: value("#search-plan"),
    };
    return this.search;
  }

  /**
   * Fill the patient type list for the chosen country.
   */
  renderPatientTypes() {
    const select = this.doc?.querySelector("#search-type");
    if (!select) {
      return;
    }
    const types = COUNTRIES[this.search.country].patient_types;
    const keep = types.some((t) => t.id === this.search.patientType) ? this.search.patientType : types[0].id;
    select.replaceChildren(...types.map((t) => {
      const option = this.doc.createElement("option");
      option.value = t.id;
      option.textContent = t.label;
      return option;
    }));
    select.value = keep;
    this.search.patientType = keep;
    const area = this.doc?.querySelector("#search-area");
    if (area) {
      area.placeholder = COUNTRIES[this.search.country].area_example;
    }
    const areaLabel = this.doc?.querySelector("#search-area-label");
    if (areaLabel) {
      areaLabel.textContent = COUNTRIES[this.search.country].area_label;
    }
    const plan = this.doc?.querySelector("#search-plan-row");
    if (plan) {
      plan.hidden = this.search.country !== "US";
    }
  }

  /**
   * Show one country's guide.
   *
   * :param code: The country code.
   */
  showCountry(code) {
    for (const tab of (this.doc?.querySelectorAll("[data-country-tab]") ?? [])) {
      tab.setAttribute("aria-selected", tab.dataset.countryTab === code ? "true" : "false");
    }
    for (const panel of (this.doc?.querySelectorAll("[data-country-panel]") ?? [])) {
      panel.hidden = panel.dataset.countryPanel !== code;
    }
  }

  /**
   * Put values in the search form. Reversible: it contacts nobody.
   *
   * :param args: {country, patientType, area, plan}.
   * :return: The search, or {ok: false, reason}.
   */
  setSearch(args) {
    const country = COUNTRIES[args?.country];
    if (!country) {
      return { ok: false, reason: "OpenList covers IE, UK, CA and US." };
    }
    if (!country.patient_types.some((t) => t.id === args.patientType)) {
      return { ok: false, reason: `In ${country.name} the patient types are ${country.patient_types.map((t) => t.id).join(", ")}.` };
    }
    if (args.area && !OpenListRules.validArea(args.country, args.area)) {
      return { ok: false, reason: `That doesn't look like a valid ${country.area_label} for ${country.name}. Example: ${country.area_example}.` };
    }
    const set = (selector, value) => {
      const control = this.doc?.querySelector(selector);
      if (control) {
        control.value = value;
      }
    };
    set("#search-country", args.country);
    this.search.country = args.country;
    this.search.patientType = args.patientType;
    this.renderPatientTypes();
    set("#search-type", args.patientType);
    set("#search-area", args.area || "");
    set("#search-plan", args.plan || "");
    this.showCountry(args.country);
    return { ok: true, search: this.readForm() };
  }

  /**
   * The practices OpenList knows in a country, those serving the area first.
   *
   * :param args: {country, area}.
   * :return: The list.
   */
  listPractices(args) {
    return Directory.list({ country: args?.country || this.search.country, area: args?.area || "" });
  }

  /**
   * The guide for one country.
   *
   * :param args: {country}.
   * :return: The guide.
   */
  countryGuide(args) {
    return Directory.guide({ country: args?.country || this.search.country });
  }

  /**
   * Ask before contacting other sites, then read each practice's status file.
   *
   * :return: A promise of the results, or null when the visitor said no.
   */
  async checkWithConsent() {
    if (this.busy) {
      return null;
    }
    if (!OpenListRules.validArea(this.search.country, this.search.area)) {
      const country = COUNTRIES[this.search.country];
      this.setNotice(`That doesn't look like a valid ${country.area_label} for ${country.name} (for example ${country.area_example}). Check it and try again.`);
      return null;
    }
    const practices = DIRECTORY.filter((p) => p.country === this.search.country);
    const hosts = practices.map((p) => new URL(p.status_file).host);
    const allowed = await this.confirmContact(hosts);
    if (!allowed) {
      this.setNotice("Nothing was sent. Your search stays on this page.");
      return null;
    }
    return this.checkStatusFiles();
  }

  /**
   * Show the page's own consent dialog before any other site is contacted.
   *
   * :param hosts: The hosts that would be contacted.
   * :return: A promise of true when the visitor agrees.
   */
  confirmContact(hosts) {
    const dialog = this.doc?.querySelector("#consent-dialog");
    if (!dialog || typeof dialog.showModal !== "function") {
      return Promise.resolve(globalThis.confirm ? globalThis.confirm(`Read the public status files of: ${hosts.join(", ")}?`) : false);
    }
    const list = this.doc?.querySelector("#consent-hosts");
    list.replaceChildren(...hosts.map((host) => {
      const item = this.doc.createElement("li");
      item.textContent = host;
      return item;
    }));
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => resolve(dialog.returnValue === "allow"), { once: true });
      dialog.showModal();
    });
  }

  /**
   * Read every practice's status file in the chosen country and decide, with the same
   * rules each practice publishes. Nothing about the visitor is sent: it is a plain GET.
   *
   * :return: A promise of the results.
   */
  async checkStatusFiles() {
    this.busy = true;
    try {
      return await this.runCheck();
    } finally {
      this.busy = false;
    }
  }

  /**
   * The check itself.
   *
   * :return: A promise of the results.
   */
  async runCheck() {
    const search = { ...this.search };
    const practices = DIRECTORY.filter((p) => p.country === search.country);
    this.setNotice(`Reading ${practices.length} status file${practices.length === 1 ? "" : "s"}…`);
    const results = await Promise.all(practices.map((p) => this.checkOne(p, search)));
    this.lastResults = results;
    const rank = { can_register: 0, waitlist: 1 };
    this.renderResults([...results].sort((a, b) => (rank[a.decision] ?? 2) - (rank[b.decision] ?? 2)));
    for (const result of results) {
      await this.record.add({
        practiceId: result.id,
        practiceName: result.name,
        origin: result.origin,
        country: search.country,
        patientType: search.patientType,
        outcome: result.decision,
        detail: result.decision === "unreachable" ? result.reason : `${result.reason} (status file updated ${result.updated}, sha256 ${result.fileHash.slice(0, 16)}…)`,
        via: "status file",
      });
    }
    this.renderRecord();
    this.setNotice(`Checked ${results.length} practice${results.length === 1 ? "" : "s"}. Each answer is in your record below.`);
    this.showRealGps();
    return results;
  }

  /**
   * Read and decide for one practice.
   *
   * :param practice: The directory entry.
   * :param search: The search.
   * :return: A promise of the result.
   */
  async checkOne(practice, search) {
    const base = { id: practice.id, name: practice.name, city: practice.city, page: practice.page, origin: new URL(practice.status_file).origin };
    try {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
      let response;
      try {
        response = await this.fetcher(practice.status_file, { credentials: "omit", cache: "no-store", signal: controller?.signal });
      } finally {
        if (timer) {
          clearTimeout(timer);
        }
      }
      if (!response.ok) {
        throw new Error(`answered ${response.status}`);
      }
      const text = await response.text();
      const data = JSON.parse(text);
      const problems = OpenListRules.validateStatus(data);
      if (problems.length) {
        throw new Error(`status file is not valid: ${problems[0]}`);
      }
      if (data.id !== practice.id || data.country !== practice.country) {
        throw new Error("status file belongs to a different practice");
      }
      const decision = OpenListRules.decide(data, { patientType: search.patientType, area: search.area, plan: search.plan || undefined });
      return { ...base, ...decision, updated: data.updated, fileHash: await AnswerChain.sha256(text) };
    } catch (error) {
      const why = error?.name === "AbortError" ? "no answer within 8 seconds" : error.message;
      return { ...base, decision: "unreachable", status: "", reason: `Could not read its status file (${why}).`, nextStep: "Try its page, or ask again later.", updated: "", fileHash: "" };
    }
  }

  /**
   * The page's state, for the assistant.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      search: this.readForm(),
      countries: Object.fromEntries(Object.entries(COUNTRIES).map(([code, c]) => [code, { name: c.name, patientTypes: c.patient_types, areaLabel: c.area_label, areaExample: c.area_example }])),
      lastPageCheck: this.lastResults.map((r) => ({ practice: r.name, decision: r.decision, reason: r.reason, page: r.page })),
      record: this.record.summary(this.search.country, this.search.patientType),
      links: {
        page: this.doc.URL || "",
        record: `${this.doc.URL || ""}#record`.replace(/##/, "#"),
        practiceKit: "https://github.com/dataanalystram/Openagenticwebchallenge/tree/main/kit",
      },
    };
  }

  /**
   * Add one practice's answer to the record.
   *
   * :param args: {practiceId, outcome, detail, patientType}.
   * :return: A promise of the record summary, or {ok: false, reason}.
   */
  async recordAnswer(args) {
    const practice = DIRECTORY.find((p) => p.id === args?.practiceId);
    if (!practice) {
      return { ok: false, reason: "Use a practice id from website_list_practices." };
    }
    await this.record.add({
      practiceId: practice.id,
      practiceName: practice.name,
      origin: new URL(practice.page).origin,
      country: practice.country,
      patientType: args.patientType || this.search.patientType,
      outcome: args.outcome,
      detail: args.detail || "",
      via: "practice assistant",
    });
    this.renderRecord();
    return { ok: true, ...this.record.summary(practice.country, args.patientType || this.search.patientType) };
  }

  /**
   * The read-only check before clearing: what would be deleted.
   *
   * :return: {ok, entries}.
   */
  reviewClear() {
    return { ok: true, entries: this.record.entries.length };
  }

  /**
   * Delete the whole record and the saved search from this browser. It cannot be undone.
   *
   * :return: {ok, removed}.
   */
  clearRecord() {
    const removed = this.record.clear();
    this.lastResults = [];
    const area = this.doc?.querySelector("#search-area");
    if (area) {
      area.value = "";
    }
    this.doc?.querySelector("#results")?.replaceChildren();
    this.renderRecord();
    return { ok: true, removed: removed, note: "The record and the search on this page are cleared." };
  }

  /**
   * Clear from the page's own button, after the browser's confirm.
   */
  clearFromPage() {
    if (globalThis.confirm && globalThis.confirm("Delete your whole record from this browser? This cannot be undone.")) {
      this.clearRecord();
    }
  }

  /**
   * Download the record as JSON, with its chain check.
   */
  async downloadRecord() {
    const check = await AnswerChain.verify(this.record.entries);
    const blob = new Blob([JSON.stringify({ format: "openlist-record/1", verified: check.ok, entries: this.record.entries }, null, 2)], { type: "application/json" });
    const link = this.doc.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "openlist-record.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  /**
   * Show a one-line notice above the results.
   *
   * :param text: The notice.
   */
  setNotice(text) {
    const notice = this.doc?.querySelector("#results-notice");
    if (notice) {
      notice.textContent = text;
    }
  }

  /**
   * Show the results as cards.
   *
   * :param results: The results.
   */
  renderResults(results) {
    const box = this.doc?.querySelector("#results");
    if (!box) {
      return;
    }
    const order = ["can_register", "waitlist", "out_of_network", "out_of_area", "closed", "not_offered", "unreachable"];
    const sorted = [...results].sort((a, b) => order.indexOf(a.decision) - order.indexOf(b.decision));
    box.replaceChildren(...sorted.map((result) => {
      const card = this.doc.createElement("article");
      card.className = `result-card ${result.decision}`;
      const title = this.doc.createElement("h3");
      title.textContent = result.name;
      const chip = this.doc.createElement("span");
      chip.className = `chip ${result.decision}`;
      chip.textContent = DECISION_WORDS[result.decision];
      const reason = this.doc.createElement("p");
      const extra = result.firstAppointmentDays ? ` First appointment in about ${result.firstAppointmentDays} days.` : result.waitWeeks ? ` Wait about ${result.waitWeeks} weeks.` : "";
      reason.textContent = `${result.reason}${extra}`;
      const next = this.doc.createElement("p");
      next.className = "muted";
      next.textContent = result.nextStep;
      const link = this.doc.createElement("a");
      link.href = result.page;
      link.textContent = OpenListRules.canRequest(result.decision) ? "Ask this practice to take you" : "Open the practice's page";
      link.className = "button-link";
      card.append(chip, title, reason, next, link);
      return card;
    }));
    box.hidden = false;
  }

  /**
   * In Ireland, show the real HSE list of medical card GPs for the visitor's area, so they
   * can phone them and log each answer. The list does not say who is taking patients.
   *
   * :return: A promise of the number of practices shown.
   */
  async showRealGps() {
    const box = this.doc?.querySelector("#real-gps");
    if (!box) {
      return 0;
    }
    if (this.search.country !== "IE") {
      box.hidden = true;
      return 0;
    }
    if (!this.gmsData) {
      try {
        const response = await this.fetcher("ie-gms-gps.json");
        this.gmsData = await response.json();
      } catch {
        box.hidden = true;
        return 0;
      }
    }
    const place = NextSteps.lhosFor(this.gmsData, this.search.area);
    const lhos = place.lhos.length ? place.lhos : Object.keys(this.gmsData.areas);
    const pick = box.querySelector("#real-gps-area");
    const keep = lhos.includes(pick?.value) ? pick.value : lhos[0];
    pick.replaceChildren(...lhos.map((name) => {
      const option = this.doc.createElement("option");
      option.value = name;
      option.textContent = `${name} (${this.gmsData.areas[name].length})`;
      return option;
    }));
    pick.value = keep;
    box.querySelector("#real-gps-place").textContent = place.town ? `near ${place.town}` : "in Ireland";
    box.querySelector("#real-gps-published").textContent = this.gmsData.published;
    if (!pick.dataset.wired) {
      pick.dataset.wired = "1";
      pick.addEventListener("change", () => this.renderRealGps());
      box.querySelector("#real-gps-filter").addEventListener("input", () => this.renderRealGps());
      box.querySelector("#real-gps-more").addEventListener("click", () => this.renderRealGps(true));
    }
    box.hidden = false;
    return this.renderRealGps();
  }

  /**
   * Draw the real GP list for the chosen health office.
   *
   * :param all: True to show every practice, not just the first 8.
   * :return: The number of practices that match.
   */
  renderRealGps(all = false) {
    const box = this.doc.querySelector("#real-gps");
    const lho = box.querySelector("#real-gps-area").value;
    const matches = NextSteps.practicesIn(this.gmsData, lho, box.querySelector("#real-gps-filter").value);
    const shown = all ? matches : matches.slice(0, 8);
    box.querySelector("#real-gps-list").replaceChildren(...shown.map((practice) => {
      const item = this.doc.createElement("li");
      const name = this.doc.createElement("strong");
      name.textContent = practice.address;
      const gps = this.doc.createElement("span");
      gps.className = "muted";
      gps.textContent = practice.gps.join(", ");
      const actions = this.doc.createElement("div");
      actions.className = "log-actions";
      for (const [outcome, label] of Object.entries(PHONE_OUTCOMES)) {
        const button = this.doc.createElement("button");
        button.type = "button";
        button.className = "small ghost";
        button.textContent = label;
        button.addEventListener("click", async () => {
          await this.logPhone({ id: practice.id, name: `${practice.gps[0]}${practice.gps.length > 1 ? " and others" : ""}, ${practice.address.split(",").slice(0, 2).join(",")}` }, outcome);
          button.textContent = `${label}: saved`;
        });
        actions.append(button);
      }
      item.append(name, gps, actions);
      return item;
    }));
    const more = box.querySelector("#real-gps-more");
    more.hidden = all || matches.length <= shown.length;
    more.textContent = `Show all ${matches.length}`;
    box.querySelector("#real-gps-count").textContent = `${matches.length} practice${matches.length === 1 ? "" : "s"} on the HSE medical card list in ${lho}.`;
    return matches.length;
  }

  /**
   * Log an answer the visitor got by phone or in person.
   *
   * :param practice: {id?, name}.
   * :param outcome: A key of PHONE_OUTCOMES.
   * :return: A promise of true when it was saved.
   */
  async logPhone(practice, outcome) {
    const fields = NextSteps.phoneEntry(practice, outcome, this.search);
    if (!fields) {
      this.setNotice("Type the practice's name and choose what they said.");
      return false;
    }
    await this.record.add(fields);
    this.renderRecord();
    return true;
  }

  /**
   * Open the letter built from the record.
   *
   * :return: The letter.
   */
  openLetter() {
    this.readForm();
    const summary = this.record.summary(this.search.country, this.search.patientType);
    const label = COUNTRIES[this.search.country]?.patient_types.find((t) => t.id === this.search.patientType)?.label || this.search.patientType;
    const letter = NextSteps.letter(this.search.country, label, summary.latest, LETTER_WORDS);
    const text = this.doc?.querySelector("#letter-text");
    if (text) {
      text.textContent = letter.body;
    }
    const said = this.doc?.querySelector("#letter-said");
    if (said) {
      said.textContent = "";
    }
    this.doc?.querySelector("#letter-dialog")?.showModal?.();
    return letter;
  }

  /**
   * Show the record and what it means in this country.
   */
  async renderRecord() {
    const table = this.doc?.querySelector("#record-rows");
    if (!table) {
      return;
    }
    table.replaceChildren(...this.record.entries.map((entry) => {
      const row = this.doc.createElement("tr");
      const cells = [
        String(entry.n),
        new Date(entry.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
        entry.practiceName,
        COUNTRIES[entry.country]?.patient_types.find((t) => t.id === entry.patientType)?.label || entry.patientType,
        DECISION_WORDS[entry.outcome] || entry.outcome,
        entry.via,
        entry.hash.slice(0, 12),
      ];
      for (const text of cells) {
        const cell = this.doc.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      return row;
    }));
    const empty = this.doc?.querySelector("#record-empty");
    if (empty) {
      empty.hidden = this.record.entries.length > 0;
    }
    const summary = this.record.summary(this.search.country, this.search.patientType);
    const advice = this.doc?.querySelector("#record-advice");
    if (advice) {
      advice.textContent = summary.advice;
    }
    const verify = this.doc?.querySelector("#record-verify");
    if (verify) {
      const check = await AnswerChain.verify(this.record.entries);
      verify.textContent = this.record.entries.length === 0 ? "" : check.ok ? "Chain verified: no entry has been changed or removed." : `Chain broken at entry ${check.brokenAt}.`;
    }
  }
}

/**
 * The page object that site-actions.js and site.js import.
 */
export class App {
  static page = new FinderPage(globalThis.document, new RecordStore());
}

if (typeof window !== "undefined") {
  App.page.mount();
  FinderTools.register(App.page);
}
