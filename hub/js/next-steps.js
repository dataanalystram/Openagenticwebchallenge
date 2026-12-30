/**
 * Next steps a visitor can take with their record, written for any country:
 * the real list of medical card GPs in Ireland, answers logged by hand after a phone call,
 * and a letter built from the record for the body that can assign a GP.
 */

/**
 * Outcomes a visitor can log by hand, in plain words.
 */
export const PHONE_OUTCOMES = {
  closed: "Said no",
  waitlist: "Waiting list",
  can_register: "Can take me",
};

/**
 * Who a letter goes to in each country, and what it asks for.
 */
const LETTER_ROUTES = {
  IE: {
    to: "HSE Medical Card and GP Visit Card Services (phone 1800 700 700)",
    subject: "Request to be assigned a GP: practices have declined to accept me",
    ask: "The HSE says that if 3 GPs have declined to accept you, it will assign you a GP. I am asking you to assign me a GP.",
    ids: "Medical card or GP visit card number (or application reference): [number]",
  },
  UK: {
    to: "[Your Integrated Care Board], patient allocations",
    subject: "Request to be allocated to a GP practice",
    ask: "I have been unable to register with a GP practice. I am asking the Integrated Care Board to allocate me to a practice.",
    ids: "NHS number, if you know it: [number]",
  },
  CA: {
    to: "Health Care Connect (Ontario), or your local primary care team",
    subject: "Practices contacted while looking for a family doctor",
    ask: "I am registered with, or applying to, Health Care Connect. This is the list of practices I contacted and what each said.",
    ids: "Ontario health card number: [number]",
  },
  US: {
    to: "[Your health plan member services, or a community health center]",
    subject: "Primary care practices contacted, none accepting new patients",
    ask: "I am looking for an in-network primary care practice that accepts new patients. These are the practices I contacted and what each said. Please help me find one.",
    ids: "Member ID: [number]",
  },
};

/**
 * Helpers for the next steps.
 */
export class NextSteps {
  /**
   * The Local Health Offices that serve an Eircode routing key.
   *
   * :param data: The parsed ie-gms-gps.json.
   * :param routingKey: An Eircode routing key, such as V94.
   * :return: {town, county, lhos}, with no lhos when the key is unknown.
   */
  static lhosFor(data, routingKey) {
    const key = String(routingKey || "").toUpperCase().replace(/\s+/g, "").slice(0, 3);
    const place = data?.routing?.keys?.[key];
    if (!place) {
      return { town: "", county: "", lhos: [] };
    }
    return { town: place.town, county: place.county, lhos: data.routing.county_lhos[place.county] || [] };
  }

  /**
   * The practices on the HSE list in one Local Health Office, filtered by a search word.
   *
   * :param data: The parsed ie-gms-gps.json.
   * :param lho: The Local Health Office name.
   * :param word: Optional text to match against the address or a GP's name.
   * :return: The matching practices.
   */
  static practicesIn(data, lho, word = "") {
    const list = data?.areas?.[lho] || [];
    const needle = String(word).trim().toLowerCase();
    if (!needle) {
      return list;
    }
    return list.filter((p) => p.address.toLowerCase().includes(needle) || p.gps.some((g) => g.toLowerCase().includes(needle)));
  }

  /**
   * The record fields for an answer the visitor got on the phone.
   *
   * :param practice: {id, name}.
   * :param outcome: A key of PHONE_OUTCOMES.
   * :param search: {country, patientType}.
   * :return: The fields for RecordStore.add, or null when the input is not usable.
   */
  static phoneEntry(practice, outcome, search) {
    const name = String(practice?.name || "").trim().slice(0, 160);
    if (!name || !PHONE_OUTCOMES[outcome] || !search?.country) {
      return null;
    }
    const id = practice.id || `phone-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}`;
    return {
      practiceId: id,
      practiceName: name,
      origin: "",
      country: search.country,
      patientType: search.patientType,
      outcome,
      detail: "Logged by the visitor after a phone call or visit.",
      via: "phone call",
    };
  }

  /**
   * A letter, built from the record, to the body that can help when practices say no.
   *
   * :param country: The country code.
   * :param patientTypeLabel: The patient type, in words.
   * :param answers: The latest answer from each practice: [{practice, outcome, at, via}].
   * :param words: Plain words for each outcome.
   * :return: {to, subject, body, refusals}.
   */
  static letter(country, patientTypeLabel, answers, words) {
    const route = LETTER_ROUTES[country] || LETTER_ROUTES.IE;
    const refusals = answers.filter((a) => a.outcome !== "can_register");
    const lines = refusals.map((a, i) => {
      const day = new Date(a.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      return `${i + 1}. ${a.practice}: ${words[a.outcome] || a.outcome}, ${day} (${a.via})`;
    });
    const body = [
      `To: ${route.to}`,
      `Subject: ${route.subject}`,
      "",
      "Dear Sir or Madam,",
      "",
      `I am looking for a GP who will accept me as a patient (${patientTypeLabel}). ${refusals.length} practice${refusals.length === 1 ? " has" : "s have"} not been able to take me:`,
      "",
      ...(lines.length ? lines : ["(No answers recorded yet.)"]),
      "",
      route.ask,
      "",
      "Name: [your name]",
      "Address: [your address]",
      route.ids,
      "Phone: [your phone]",
      "",
      "Each answer above was saved with its date in a tamper-evident record. I can send a copy.",
      "",
      "Yours faithfully,",
      "[your name]",
    ].join("\n");
    return { to: route.to, subject: route.subject, body, refusals: refusals.length };
  }
}
