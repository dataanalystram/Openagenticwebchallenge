// The practice page: its check form, its request form and the list of requests made
// here. The page's buttons and the assistant call the same methods on App.page.
import { OpenListRules } from "./openlist-core.js";
import { PracticeStore } from "./practice-store.js";
import { PRACTICE } from "./practice-data.js";
import { WebTools } from "./web-tools.js";

/**
 * Words for each decision, shown on the page.
 */
const DECISION_TEXT = {
  can_register: "Yes, we can take you",
  waitlist: "Our list is full, but you can join the waiting list",
  closed: "Sorry, we cannot take you right now",
  out_of_area: "You live outside our area",
  out_of_network: "We are not in that insurance network",
  not_offered: "We do not list this kind of patient",
};

/**
 * One practice page.
 */
export class PracticePage {
  /**
   * :param doc: The document, or a stand-in in tests.
   * :param store: The practice store.
   */
  constructor(doc, store) {
    this.doc = doc;
    this.store = store;
    this.lastCheck = null;
  }

  /**
   * Wire the page's own forms. The page works without the assistant.
   */
  mount() {
    this.doc?.querySelector("#check-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.checkEligibility(this.formArgs());
    });
    this.doc?.querySelector("#request-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitFromPage();
    });
    this.renderRequests();
  }

  /**
   * Read the check form.
   *
   * :return: {patientType, area, plan}.
   */
  formArgs() {
    const args = {
      patientType: this.doc?.querySelector("#check-type")?.value || "",
      area: this.doc?.querySelector("#check-area")?.value || "",
    };
    const plan = this.doc?.querySelector("#check-plan")?.value || "";
    if (plan) {
      args.plan = plan;
    }
    return args;
  }

  /**
   * The page's state for the assistant.
   *
   * :return: Plain JSON data, with the page links the assistant may give.
   */
  getState() {
    return {
      ...this.store.state(),
      checkForm: this.formArgs(),
      lastCheck: this.lastCheck,
      links: {
        page: this.doc.URL || "",
        statusFile: new URL("openlist.json", this.doc.URL || "http://localhost/").href,
        finder: PRACTICE.finder_url || "",
      },
    };
  }

  /**
   * Check whether the practice can take someone, and show it on the page.
   *
   * :param args: {patientType, area, plan}.
   * :return: The decision.
   */
  checkEligibility(args) {
    const check = this.store.check(args);
    this.lastCheck = check;
    this.renderCheck(check);
    return check;
  }

  /**
   * Put values in the check form and show the answer. Reversible: it changes no request.
   *
   * :param args: {patientType, area, plan}.
   * :return: The decision, or {ok: false, reason}.
   */
  fillCheckForm(args) {
    if (!PracticeStore.patientTypeIds().includes(args?.patientType)) {
      return { ok: false, reason: "Pick a patient type this practice lists." };
    }
    this.setValue("#check-type", args.patientType);
    this.setValue("#check-area", args.area || "");
    if (args.plan) {
      this.setValue("#check-plan", args.plan);
    }
    return { ok: true, ...this.checkEligibility(args) };
  }

  /**
   * Set a form control's value when it exists.
   *
   * :param selector: The control's selector.
   * :param value: The value.
   */
  setValue(selector, value) {
    const control = this.doc?.querySelector(selector);
    if (control) {
      control.value = value;
    }
  }

  /**
   * The read-only check a request runs first, for the confirmation dialog.
   *
   * :param args: {patientType, area, plan, fullName, contact}.
   * :return: {ok, lines} or {ok: false, reason}.
   */
  reviewRequest(args) {
    const problem = this.store.problem(args);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const errors = PracticeStore.detailErrors(args);
    if (Object.keys(errors).length) {
      return { ok: false, reason: Object.values(errors).join(" ") };
    }
    return { ok: true, lines: this.store.summaryLines(args) };
  }

  /**
   * Ask the practice to register the visitor or add them to the waiting list.
   *
   * :param args: {patientType, area, plan, fullName, contact}.
   * :return: The receipt, or {ok: false, reason}.
   */
  submitRequest(args) {
    const result = this.store.submit(
      { patientType: args.patientType, area: args.area, plan: args.plan },
      { fullName: args.fullName, contact: args.contact },
    );
    this.renderRequests();
    const status = this.doc?.querySelector("#request-result");
    if (status) {
      status.textContent = result.ok
        ? `Done. Your reference is ${result.reference}. ${result.summary} (Demo: no real practice received it.)`
        : result.reason;
    }
    return result;
  }

  /**
   * Submit the page's own request form.
   */
  submitFromPage() {
    const args = {
      ...this.formArgs(),
      fullName: this.doc?.querySelector("#request-name")?.value || "",
      contact: this.doc?.querySelector("#request-contact")?.value || "",
    };
    const review = this.reviewRequest(args);
    if (!review.ok) {
      const out = this.doc?.querySelector("#request-result");
      if (out) {
        out.textContent = review.reason;
      }
      return;
    }
    this.submitRequest(args);
  }

  /**
   * Show a decision under the check form.
   *
   * :param check: The decision from the store.
   */
  renderCheck(check) {
    const box = this.doc?.querySelector("#check-result");
    if (!box) {
      return;
    }
    box.dataset.decision = check.decision;
    const extra = [];
    if (check.firstAppointmentDays !== null) {
      extra.push(`First appointment usually within about ${check.firstAppointmentDays} days.`);
    }
    if (check.waitWeeks !== null) {
      extra.push(`Current wait about ${check.waitWeeks} weeks.`);
    }
    box.textContent = `${DECISION_TEXT[check.decision]}. ${check.reason} ${extra.join(" ")} ${check.nextStep}`.replace(/\s+/g, " ").trim();
    box.hidden = false;
    const request = this.doc?.querySelector("#request-panel");
    if (request) {
      request.hidden = !OpenListRules.canRequest(check.decision);
    }
  }

  /**
   * Show the requests made on this device, without names.
   */
  renderRequests() {
    const list = this.doc?.querySelector("#my-requests");
    if (!list) {
      return;
    }
    list.replaceChildren();
    for (const request of this.store.state().requestsOnThisDevice) {
      const item = this.doc.createElement("li");
      item.textContent = `${request.reference}: ${request.kind}, ${PracticeStore.label(request.patientType)}, ${new Date(request.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
      list.append(item);
    }
    const empty = this.doc?.querySelector("#my-requests-empty");
    if (empty) {
      empty.hidden = this.store.requests.length > 0;
    }
  }
}

/**
 * The page object that site-actions.js and site.js import.
 */
export class App {
  static page = new PracticePage(globalThis.document, new PracticeStore());
}

if (typeof window !== "undefined") {
  App.page.mount();
  WebTools.registerPractice(App.page);
}
