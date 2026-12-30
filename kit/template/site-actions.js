// The practice page's operations, as actions the practice's own assistant can call.
// Each one wraps a method the page's own forms use, so both follow the same rules.
import { App } from "./js/practice-page.js";
import { PracticeStore } from "./js/practice-store.js";

/**
 * Describes the practice page's operations for the runtime.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.checkAction());
    actions.register(SiteActions.fillAction());
    actions.register(SiteActions.requestAction());
  }

  /**
   * The patient type input, shared by every action.
   *
   * :return: A JSON Schema property.
   */
  static patientTypeSchema() {
    return {
      type: "string",
      enum: PracticeStore.patientTypeIds(),
      description: "The kind of patient, as a patientType from website_get_practice_state.",
    };
  }

  /**
   * The area input, shared by every action.
   *
   * :return: A JSON Schema property.
   */
  static areaSchema() {
    return {
      type: "string",
      minLength: 2,
      maxLength: 10,
      description: "The area code where the person lives, such as an Eircode routing key (V94), a UK postcode district (LS5), the first three characters of a Canadian postal code (M4J) or of a US ZIP code (021).",
    };
  }

  /**
   * Describe the read of the practice's status and this page's state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_practice_state",
      description: "Read this practice's published status: which kinds of patients it is taking (open, waitlist or closed), first-appointment waits, waiting-list length, areas served, languages, hours, access, services, insurance networks, the requests made on this device (references only) and the page's links. Changes nothing. Call it before answering about the practice.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * Describe the eligibility check.
   *
   * :return: The action definition.
   */
  static checkAction() {
    return {
      name: "check_eligibility",
      description: "Check whether this practice can take one kind of patient who lives in an area, with the practice's own rules. Returns decision (can_register, waitlist, closed, out_of_area, out_of_network or not_offered), the practice's reason, the usual first-appointment wait or waiting-list length, and the next step. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["patientType", "area"],
        properties: {
          patientType: SiteActions.patientTypeSchema(),
          area: SiteActions.areaSchema(),
          plan: { type: "string", maxLength: 80, description: "US private insurance only: the plan name the person gave." },
        },
      },
      execute: (args) => App.page.store.check(args),
    };
  }

  /**
   * Describe the reversible fill of the page's check form.
   *
   * :return: The action definition.
   */
  static fillAction() {
    return {
      name: "fill_check_form",
      description: "Call it only when the visitor asks to see the check on the page. Puts the patient type and area in the page's check form and shows the answer there. Changes no request. Returns the decision, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["patientType", "area"],
        properties: {
          patientType: SiteActions.patientTypeSchema(),
          area: SiteActions.areaSchema(),
          plan: { type: "string", maxLength: 80, description: "US private insurance only: the plan name." },
        },
      },
      execute: (args) => App.page.fillCheckForm(args),
    };
  }

  /**
   * Describe the request, which the visitor confirms first.
   *
   * :return: The action definition.
   */
  static requestAction() {
    return {
      name: "request_registration",
      description: "Call it only when the visitor asks to register or to join the waiting list, after website_check_eligibility says can_register or waitlist. First ask for their full name and an email or phone number. The browser shows the visitor the request and asks them to confirm. Returns the reference and whether it is a registration request or a waiting list place, or ok false with the practice's reason. This is a demo practice: nobody receives it.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["patientType", "area", "fullName", "contact"],
        properties: {
          patientType: SiteActions.patientTypeSchema(),
          area: SiteActions.areaSchema(),
          plan: { type: "string", maxLength: 80, description: "US private insurance only: the plan name." },
          fullName: { type: "string", minLength: 2, maxLength: 80, description: "The full name the visitor gave." },
          contact: { type: "string", minLength: 7, maxLength: 120, description: "The email or phone number the visitor gave." },
        },
      },
      execute: (args) => App.page.submitRequest(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
