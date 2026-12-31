// The visitor's record of practice answers, kept only in this browser.
import { AnswerChain } from "./openlist-core.js";
import { COUNTRIES } from "./hub-data.js";

/**
 * Outcomes that count as a "no" for the country's refusal route.
 */
const REFUSALS = new Set(["closed", "out_of_network"]);

/**
 * Keeps the record in localStorage, as a hash chain.
 */
export class RecordStore {
  /**
   * :param storage: A Storage-like object, or null to keep the record in memory.
   * :param clock: A function returning the current time as an ISO string.
   */
  constructor(storage = RecordStore.defaultStorage(), clock = () => new Date().toISOString()) {
    this.storage = storage;
    this.clock = clock;
    this.key = "openlist:record";
    this.entries = this.load();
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
   * Read the saved record.
   *
   * :return: The entries.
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
   * Save the record.
   */
  save() {
    if (this.storage) {
      this.storage.setItem(this.key, JSON.stringify(this.entries));
    }
  }

  /**
   * Add one answer.
   *
   * :param fields: The answer's fields.
   * :return: A promise of the new entry.
   */
  async add(fields) {
    this.entries = await AnswerChain.append(this.entries, fields, this.clock());
    this.save();
    return this.entries[this.entries.length - 1];
  }

  /**
   * Delete the record.
   *
   * :return: How many entries were removed.
   */
  clear() {
    const removed = this.entries.length;
    this.entries = [];
    this.save();
    return removed;
  }

  /**
   * Count the answers for one country and patient type, and say what they mean.
   *
   * :param country: The country code.
   * :param patientType: The patient type id.
   * :return: {entries, practicesAsked, practicesSaidNo, practicesOpen, practicesWaitlist, advice, latest}.
   */
  summary(country, patientType) {
    const relevant = this.entries.filter((e) => e.country === country && e.patientType === patientType);
    const latest = new Map();
    for (const entry of relevant) {
      latest.set(entry.practiceId, entry);
    }
    const answers = [...latest.values()];
    const saidNo = answers.filter((e) => REFUSALS.has(e.outcome));
    const open = answers.filter((e) => e.outcome === "can_register");
    const waitlist = answers.filter((e) => e.outcome === "waitlist");
    return {
      entries: this.entries.length,
      practicesAsked: answers.length,
      practicesSaidNo: saidNo.length,
      practicesOpen: open.length,
      practicesWaitlist: waitlist.length,
      advice: RecordStore.advice(country, patientType, saidNo.length, open.length),
      latest: answers.map((e) => ({ practice: e.practiceName, outcome: e.outcome, at: e.at, via: e.via })),
    };
  }

  /**
   * What the record means under the country's rules.
   *
   * :param country: The country code.
   * :param patientType: The patient type id.
   * :param saidNo: How many practices said no.
   * :param open: How many practices can take the visitor.
   * :return: One or two sentences.
   */
  static advice(country, patientType, saidNo, open) {
    const info = COUNTRIES[country];
    if (!info) {
      return "";
    }
    const route = info.refused_route;
    if (open > 0) {
      return `${open} practice${open === 1 ? " is" : "s are"} taking patients like you. Ask on the practice's own page: you confirm and type your details there.`;
    }
    if (!route.who.includes(patientType)) {
      return route.private_text || route.text;
    }
    if (saidNo >= route.threshold) {
      return `${saidNo} practice${saidNo === 1 ? " has" : "s have"} said no. ${route.text} Contact: ${route.contact}.`;
    }
    if (saidNo > 0) {
      return `${saidNo} of ${route.threshold} refusals recorded. ${route.text}`;
    }
    return "No answers recorded yet for this patient type.";
  }
}
