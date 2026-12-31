// OpenList core rules, shared by practice sites and the OpenList finder.
// Pure functions only: no DOM, no network, so the page, the action bridge, the
// finder and the Node tests all run the same rules.

/**
 * The statuses a practice can publish for one kind of patient.
 */
export const STATUSES = Object.freeze(["open", "waitlist", "closed"]);

/**
 * The OpenList status file format version that this code reads and writes.
 */
export const FORMAT_VERSION = "1.0";

/**
 * Rules that decide what a practice can offer one person.
 */
export class OpenListRules {
  /**
   * Normalise an area code the way every OpenList site compares them.
   *
   * :param area: What the visitor typed, such as " v94 x2y4 " or "ls5 3ab".
   * :return: The routing part in upper case, such as "V94" or "LS5", or "".
   */
  static normaliseArea(area) {
    if (typeof area !== "string") {
      return "";
    }
    const first = area.trim().toUpperCase().split(/\s+/)[0] || "";
    return first.replace(/[^A-Z0-9]/g, "").slice(0, 4);
  }

  /**
   * Turn a full area code into the routing key a practice lists.
   *
   * :param country: "IE", "UK", "CA" or "US".
   * :param area: The visitor's area code.
   * :return: The routing key, such as "V94", "LS5", "M4J" or "021".
   */
  static routingKey(country, area) {
    if (typeof area !== "string") {
      return "";
    }
    const raw = area.trim().toUpperCase();
    const compact = raw.replace(/[^A-Z0-9]/g, "");
    if (country === "IE" || country === "CA") {
      return compact.slice(0, 3);
    }
    if (country === "US") {
      return raw.replace(/[^0-9]/g, "").slice(0, 3);
    }
    if (country === "UK") {
      // The outward code: the part before the space, or all but the last 3 characters.
      const first = raw.split(/\s+/)[0].replace(/[^A-Z0-9]/g, "");
      if (/\s/.test(raw) || first.length <= 4) {
        return first.slice(0, 4);
      }
      return compact.slice(0, -3).slice(0, 4);
    }
    return OpenListRules.normaliseArea(area);
  }

  /**
   * Whether an area code looks right for a country.
   *
   * :param country: "IE", "UK", "CA" or "US".
   * :param area: The visitor's area code.
   * :return: true when its routing key has the country's shape.
   */
  static validArea(country, area) {
    const key = OpenListRules.routingKey(country, area);
    const shapes = {
      IE: /^[A-Z][0-9][0-9W]$/,
      UK: /^[A-Z]{1,2}[0-9][0-9A-Z]?$/,
      CA: /^[A-Z][0-9][A-Z]$/,
      US: /^[0-9]{3}$/,
    };
    return Boolean(shapes[country]?.test(key));
  }

  /**
   * Decide what this practice can do for one kind of patient in one area.
   *
   * :param practice: The practice's published status (the openlist.json data).
   * :param request: {patientType, area, plan} from the visitor. area and plan are optional.
   * :return: {decision, status, reason, firstAppointmentDays, waitWeeks, nextStep}.
   *   decision is one of can_register, waitlist, closed, out_of_area, out_of_network,
   *   not_offered.
   */
  static decide(practice, request) {
    const patientType = request?.patientType;
    const offer = practice?.accepting?.[patientType];
    if (!offer) {
      return OpenListRules.result("not_offered", "", `${practice?.name || "This practice"} does not list this kind of patient.`, "Pick another patient type, or ask the practice directly.");
    }
    const key = OpenListRules.routingKey(practice.country, request.area || "");
    const inArea = !key || (practice.areas || []).includes(key);
    if (!inArea && offer.status !== "closed") {
      return OpenListRules.result("out_of_area", offer.status, `${practice.name} serves ${practice.areas.join(", ")}, not ${key}.`, "Try a practice that serves your area.");
    }
    if (patientType === "private_insurance" && request.plan) {
      const plans = practice.insurance_networks || [];
      if (!plans.includes(request.plan)) {
        return OpenListRules.result("out_of_network", offer.status, `${practice.name} is not in the ${request.plan} network.`, "Check your plan's directory, or a health center with a sliding-fee scale.");
      }
    }
    const notes = [];
    if (!key) {
      notes.push(`Area not checked: this practice serves ${(practice.areas || []).join(", ")}.`);
    }
    if (patientType === "private_insurance" && !request.plan && (practice.insurance_networks || []).length) {
      notes.push(`Plans accepted: ${practice.insurance_networks.join(", ")}.`);
    }
    const reasonWith = (text) => [text, ...notes].filter(Boolean).join(" ");
    if (offer.status === "open") {
      return {
        ...OpenListRules.result("can_register", "open", reasonWith(offer.note), "Ask to register. The practice confirms by phone or email."),
        firstAppointmentDays: Number.isInteger(offer.first_appointment_days) ? offer.first_appointment_days : null,
      };
    }
    if (offer.status === "waitlist") {
      return {
        ...OpenListRules.result("waitlist", "waitlist", reasonWith(offer.note), "Join the waiting list. The practice contacts you when a place opens."),
        waitWeeks: Number.isInteger(offer.wait_weeks) ? offer.wait_weeks : null,
      };
    }
    return OpenListRules.result("closed", "closed", offer.note, "Keep this answer in your record and try the next practice.");
  }

  /**
   * Build one decision object.
   *
   * :param decision: The decision code.
   * :param status: The practice's published status for this patient type.
   * :param reason: The practice's own words, or a plain explanation.
   * :param nextStep: What the visitor can do next.
   * :return: The decision object.
   */
  static result(decision, status, reason, nextStep) {
    return {
      decision: decision,
      status: status,
      reason: reason || "",
      nextStep: nextStep,
      firstAppointmentDays: null,
      waitWeeks: null,
    };
  }

  /**
   * Whether a decision lets the visitor ask the practice to take them.
   *
   * :param decision: A decision code from decide().
   * :return: true for can_register and waitlist.
   */
  static canRequest(decision) {
    return decision === "can_register" || decision === "waitlist";
  }

  /**
   * Check an OpenList status file and list what is wrong with it.
   *
   * :param data: The parsed openlist.json.
   * :return: A list of problems, empty when the file is valid.
   */
  static validateStatus(data) {
    const problems = [];
    if (!data || typeof data !== "object") {
      return ["The status file is not a JSON object."];
    }
    if (data.openlist !== FORMAT_VERSION) {
      problems.push(`openlist must be "${FORMAT_VERSION}".`);
    }
    for (const field of ["id", "name", "country", "city", "updated"]) {
      if (typeof data[field] !== "string" || !data[field]) {
        problems.push(`${field} is missing.`);
      }
    }
    if (!["IE", "UK", "CA", "US"].includes(data.country)) {
      problems.push("country must be IE, UK, CA or US.");
    }
    if (!Array.isArray(data.areas) || data.areas.length === 0) {
      problems.push("areas must list at least one routing key.");
    }
    const accepting = data.accepting || {};
    if (Object.keys(accepting).length === 0) {
      problems.push("accepting must list at least one patient type.");
    }
    for (const [type, offer] of Object.entries(accepting)) {
      if (!STATUSES.includes(offer?.status)) {
        problems.push(`accepting.${type}.status must be open, waitlist or closed.`);
      }
    }
    return problems;
  }
}

/**
 * A tamper-evident list of practice answers, kept in the visitor's own browser.
 *
 * Each entry stores the SHA-256 of the previous entry, so a changed or removed line
 * breaks the chain. It proves the order and content of what was saved here; it is not
 * a signature from the practice.
 */
export class AnswerChain {
  /**
   * Hash text with SHA-256 using Web Crypto (browsers and Node 22).
   *
   * :param text: The text to hash.
   * :return: A promise of the hex digest.
   */
  static async sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /**
   * The canonical text of an entry, without its own hash.
   *
   * :param entry: The entry.
   * :return: The text that is hashed.
   */
  static canonical(entry) {
    const { hash, ...rest } = entry;
    const keys = Object.keys(rest).sort();
    return JSON.stringify(rest, keys);
  }

  /**
   * Add an entry to the end of a chain.
   *
   * :param chain: The existing entries.
   * :param fields: {practiceId, practiceName, origin, country, patientType, outcome, detail, via}.
   * :param now: The time to record, as an ISO string.
   * :return: A promise of the new chain.
   */
  static async append(chain, fields, now) {
    const previous = chain.length ? chain[chain.length - 1].hash : "0".repeat(64);
    const entry = {
      n: chain.length + 1,
      at: now,
      practiceId: String(fields.practiceId || ""),
      practiceName: String(fields.practiceName || ""),
      origin: String(fields.origin || ""),
      country: String(fields.country || ""),
      patientType: String(fields.patientType || ""),
      outcome: String(fields.outcome || ""),
      detail: String(fields.detail || "").slice(0, 280),
      via: String(fields.via || ""),
      prev: previous,
    };
    entry.hash = await AnswerChain.sha256(AnswerChain.canonical(entry));
    return [...chain, entry];
  }

  /**
   * Check every link of a chain.
   *
   * :param chain: The entries.
   * :return: A promise of {ok, brokenAt}, brokenAt being the first bad entry number or null.
   */
  static async verify(chain) {
    let previous = "0".repeat(64);
    for (const entry of chain) {
      if (entry.prev !== previous) {
        return { ok: false, brokenAt: entry.n };
      }
      if (await AnswerChain.sha256(AnswerChain.canonical(entry)) !== entry.hash) {
        return { ok: false, brokenAt: entry.n };
      }
      previous = entry.hash;
    }
    return { ok: true, brokenAt: null };
  }
}
