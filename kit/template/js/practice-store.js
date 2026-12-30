// The practice's data and its own rules for registration requests.
// No DOM: the page, the action bridge's hidden frame and the Node tests all use it.
import { OpenListRules } from "./openlist-core.js";
import { PRACTICE, PATIENT_TYPES } from "./practice-data.js";

/**
 * Keeps a practice's published status and the requests made on this browser.
 *
 * This is a demo practice with no server, so requests live in this browser's storage.
 * A real practice sends them to its own system in submit().
 */
export class PracticeStore {
  /**
   * :param storage: A Storage-like object (localStorage), or null to keep requests in memory.
   */
  constructor(storage = PracticeStore.defaultStorage()) {
    this.storage = storage;
    this.key = `openlist:${PRACTICE.id}:requests`;
    this.requests = this.load();
    this.version = 0;
  }

  /**
   * The browser's localStorage when it can be used, else null.
   *
   * :return: Storage or null.
   */
  static defaultStorage() {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  }

  /**
   * The patient type ids this practice lists, for enums in action schemas.
   *
   * :return: The ids.
   */
  static patientTypeIds() {
    return Object.keys(PRACTICE.accepting);
  }

  /**
   * The readable label of a patient type.
   *
   * :param id: The patient type id.
   * :return: The label, or the id when the country does not name it.
   */
  static label(id) {
    return PATIENT_TYPES.find((type) => type.id === id)?.label || id;
  }

  /**
   * Read saved requests.
   *
   * :return: The saved requests, or an empty list.
   */
  load() {
    if (!this.storage) {
      return [];
    }
    try {
      const saved = JSON.parse(this.storage.getItem(this.key) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  /**
   * Save requests.
   */
  save() {
    if (this.storage) {
      this.storage.setItem(this.key, JSON.stringify(this.requests));
    }
  }

  /**
   * The practice's public facts, as every reader sees them.
   *
   * :return: Plain JSON data.
   */
  publicStatus() {
    return {
      id: PRACTICE.id,
      name: PRACTICE.name,
      demo: true,
      country: PRACTICE.country,
      city: PRACTICE.city,
      address: PRACTICE.address,
      areasServed: [...PRACTICE.areas],
      languages: [...PRACTICE.languages],
      hours: [...PRACTICE.hours],
      accessibility: [...PRACTICE.accessibility],
      services: [...PRACTICE.services],
      insuranceNetworks: [...(PRACTICE.insurance_networks || [])],
      accepting: Object.entries(PRACTICE.accepting).map(([id, offer]) => ({
        patientType: id,
        label: PracticeStore.label(id),
        status: offer.status,
        firstAppointmentDays: offer.first_appointment_days ?? null,
        waitWeeks: offer.wait_weeks ?? null,
        note: offer.note,
      })),
      updated: PRACTICE.updated,
    };
  }

  /**
   * The page's whole state: public facts plus this browser's requests, without names.
   *
   * :return: Plain JSON data.
   */
  state() {
    return {
      ...this.publicStatus(),
      version: this.version,
      requestsOnThisDevice: this.requests.map((request) => ({
        reference: request.reference,
        kind: request.kind,
        patientType: request.patientType,
        at: request.at,
      })),
    };
  }

  /**
   * Decide what the practice can do for one person.
   *
   * :param args: {patientType, area, plan}.
   * :return: The decision with the patient type's label and the practice name.
   */
  check(args) {
    const decision = OpenListRules.decide(PRACTICE, args || {});
    return {
      practice: PRACTICE.name,
      patientType: args?.patientType || "",
      patientTypeLabel: PracticeStore.label(args?.patientType),
      area: OpenListRules.routingKey(PRACTICE.country, args?.area || ""),
      ...decision,
    };
  }

  /**
   * Why a request cannot be made, or "" when it can.
   *
   * :param args: {patientType, area, plan}.
   * :return: The practice's reason, or "".
   */
  problem(args) {
    if (!PracticeStore.patientTypeIds().includes(args?.patientType)) {
      return "Pick a patient type this practice lists.";
    }
    if (!OpenListRules.validArea(PRACTICE.country, args?.area || "")) {
      return `Give the area code where you live (such as ${PRACTICE.areas[0]}), so the practice can check its area.`;
    }
    const check = this.check(args);
    if (!OpenListRules.canRequest(check.decision)) {
      return `${check.reason} ${check.nextStep}`.trim();
    }
    return "";
  }

  /**
   * The lines a visitor reads before confirming a request.
   *
   * :param args: {patientType, area, plan}.
   * :return: Plain sentences.
   */
  summaryLines(args) {
    const check = this.check(args);
    const lines = [
      `Practice: ${PRACTICE.name}, ${PRACTICE.city}`,
      `Patient type: ${check.patientTypeLabel}`,
      `Your area: ${check.area}`,
    ];
    if (check.decision === "can_register") {
      lines.push("Request: register as a new patient.");
      if (check.firstAppointmentDays !== null) {
        lines.push(`Usual first appointment: about ${check.firstAppointmentDays} days after the practice confirms.`);
      }
    } else {
      lines.push("Request: join the waiting list.");
      if (check.waitWeeks !== null) {
        lines.push(`Current wait: about ${check.waitWeeks} weeks.`);
      }
    }
    lines.push("This is a demo practice: nobody receives the request, and it stays in this browser.");
    return lines;
  }

  /**
   * Check the visitor's own details.
   *
   * :param details: {fullName, contact}.
   * :return: {field: message} for each problem, empty when fine.
   */
  static detailErrors(details) {
    const errors = {};
    const name = String(details?.fullName || "").trim();
    const contact = String(details?.contact || "").trim();
    if (name.length < 2 || name.length > 80) {
      errors.fullName = "Enter your full name (2 to 80 characters).";
    }
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
    const phone = /^\+?[0-9 ()-]{7,20}$/.test(contact);
    if (!email && !phone) {
      errors.contact = "Enter an email address or a phone number.";
    }
    return errors;
  }

  /**
   * Make a registration or waiting-list request.
   *
   * :param args: {patientType, area, plan}.
   * :param details: {fullName, contact}, typed by the visitor on this site.
   * :param now: The time, as an ISO string.
   * :return: {ok, reference, kind, summary} or {ok: false, reason}.
   */
  submit(args, details, now = new Date().toISOString()) {
    const problem = this.problem(args);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const errors = PracticeStore.detailErrors(details);
    if (Object.keys(errors).length) {
      return { ok: false, reason: Object.values(errors).join(" ") };
    }
    const check = this.check(args);
    const contact = String(details.contact).trim().toLowerCase();
    const earlier = this.requests.find((r) => r.patientType === args.patientType && String(r.contact || "").toLowerCase() === contact);
    if (earlier) {
      return { ok: false, reason: `This device already sent a request for that contact (${earlier.reference}). The practice will be in touch, so there's no need to ask again.` };
    }
    const kind = check.decision === "can_register" ? "registration request" : "waiting list place";
    const reference = `${PRACTICE.id.slice(0, 3).toUpperCase()}-${PracticeStore.code()}`;
    this.requests.push({
      reference: reference,
      kind: kind,
      patientType: args.patientType,
      area: check.area,
      at: now,
      fullName: String(details.fullName).trim(),
      contact: String(details.contact).trim(),
    });
    this.version += 1;
    this.save();
    return {
      ok: true,
      reference: reference,
      kind: kind,
      summary: `${kind[0].toUpperCase()}${kind.slice(1)} at ${PRACTICE.name}. Patient type: ${check.patientTypeLabel}. Area: ${check.area}.`,
      demo: true,
    };
  }

  /**
   * A short random code without look-alike characters.
   *
   * :return: Four characters.
   */
  static code() {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  }
}
