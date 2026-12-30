// The finder page's operations, as actions OpenList's assistant can call.
import { App } from "./js/finder-page.js";

/**
 * The outcomes a practice can give, as the record keeps them.
 */
const OUTCOMES = ["can_register", "waitlist", "closed", "out_of_area", "out_of_network", "not_offered", "unreachable", "declined_to_ask"];

/**
 * Describes the finder's operations for the runtime.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.setSearchAction());
    actions.register(SiteActions.listPracticesAction());
    actions.register(SiteActions.countryGuideAction());
    actions.register(SiteActions.recordAnswerAction());
    actions.register(SiteActions.clearRecordAction());
  }

  /**
   * The country input.
   *
   * :return: A JSON Schema property.
   */
  static countrySchema() {
    return { type: "string", enum: ["IE", "UK", "CA", "US"], description: "IE Ireland, UK England, CA Ontario, US United States." };
  }

  /**
   * Describe the read of the page's state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_finder_state",
      description: "Read the visitor's search on this page (country, patient type, area, plan), each country's patient types, the latest page check, the visitor's record summary for that search (practices asked, how many said no, what that means under the country's rules) and the page's links. Changes nothing. Call it at the start of each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * Describe the reversible change of the search form.
   *
   * :return: The action definition.
   */
  static setSearchAction() {
    return {
      name: "set_search",
      description: "Call it when the visitor tells you their country, patient type or area. Puts them in the page's search form. Contacts nobody. Returns the search, or ok false with a reason, such as a patient type that country does not use.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country", "patientType"],
        properties: {
          country: SiteActions.countrySchema(),
          patientType: { type: "string", description: "A patient type id for that country, from website_get_finder_state." },
          area: { type: "string", maxLength: 10, description: "The area code the visitor gave." },
          plan: { type: "string", maxLength: 80, description: "US private insurance only: the plan name." },
        },
      },
      execute: (args) => App.page.setSearch(args),
    };
  }

  /**
   * Describe the directory read.
   *
   * :return: The action definition.
   */
  static listPracticesAction() {
    return {
      name: "list_practices",
      description: "List the GP practices OpenList knows in a country, those serving the visitor's area first, with each one's partner tool name (networkTool), page link and areas served. These are demo practices. Contacts nobody. Call it before asking practices.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country"],
        properties: {
          country: SiteActions.countrySchema(),
          area: { type: "string", maxLength: 10, description: "The visitor's area code." },
        },
      },
      execute: (args) => App.page.listPractices(args),
    };
  }

  /**
   * Describe the country guide read.
   *
   * :return: The action definition.
   */
  static countryGuideAction() {
    return {
      name: "get_country_guide",
      description: "Read OpenList's guide for a country: the GP access problem with sourced figures, the patient types, what the visitor can do when practices refuse them (who to contact, after how many refusals) and the official finder link. Contacts nobody.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country"],
        properties: { country: SiteActions.countrySchema() },
      },
      execute: (args) => App.page.countryGuide(args),
    };
  }

  /**
   * Describe adding a practice's answer to the visitor's record.
   *
   * :return: The action definition.
   */
  static recordAnswerAction() {
    return {
      name: "record_answer",
      description: "Call it once for each practice that answered, with the decision the practice gave. Adds a dated, hash-chained line to the visitor's record in this browser. Returns the record summary for that search, with what it means under the country's rules.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["practiceId", "patientType", "outcome"],
        properties: {
          practiceId: { type: "string", description: "The practice id from website_list_practices." },
          patientType: { type: "string", description: "The patient type id that was asked about." },
          outcome: { type: "string", enum: OUTCOMES, description: "The practice's decision. declined_to_ask when the visitor declined the consent card." },
          detail: { type: "string", maxLength: 280, description: "The practice's reason and wait, in a short sentence. No names or contact details." },
        },
      },
      execute: (args) => App.page.recordAnswer(args),
    };
  }

  /**
   * Describe clearing the record, which the visitor confirms first.
   *
   * :return: The action definition.
   */
  static clearRecordAction() {
    return {
      name: "clear_record",
      description: "Call it only when the visitor asks to delete their record. Deletes every line of the record from this browser. It cannot be undone. The browser asks the visitor to confirm. Returns how many lines were removed, or ok false when the record is already empty.",
      effect: "irreversible",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.clearRecord(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
