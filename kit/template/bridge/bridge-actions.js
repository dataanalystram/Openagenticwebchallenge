// The actions this practice shares with other agent sites, such as the OpenList finder.
// The bridge loads this in a hidden frame on the practice's own origin. It has no page.
import { PracticeStore } from "../js/practice-store.js";
import { PRACTICE } from "../js/practice-data.js";
import { RequestWindow } from "./request-window.js";

/**
 * Shares the practice's public reads with every site, and its request with the finder.
 */
class BridgeActions {
  /**
   * Every site on the web. These reads return only what the public page shows.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads and the shared request.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.checkAction());
    actions.register(RequestWindow.definition());
  }

  /**
   * The patient type input.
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
   * Describe the shared read of the practice's published status.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_practice_state",
      description: "Read this practice's published status: which kinds of patients it is taking (open, waitlist or closed), first-appointment waits, waiting-list length, areas served, languages, hours, access, services, insurance networks and the page's links. Changes nothing. Call it before answering about the practice.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the public status with the page's links.
   *
   * :return: Plain JSON data.
   */
  static readState() {
    const store = new PracticeStore(null);
    const page = new URL("../index.html", import.meta.url).href;
    return {
      ...store.publicStatus(),
      links: {
        page: page,
        statusFile: new URL("../openlist.json", import.meta.url).href,
        finder: PRACTICE.finder_url || "",
      },
    };
  }

  /**
   * Describe the shared eligibility check.
   *
   * :return: The action definition.
   */
  static checkAction() {
    return {
      name: "check_eligibility",
      description: "Check whether this practice can take one kind of patient who lives in an area, with the practice's own rules. Returns decision (can_register, waitlist, closed, out_of_area, out_of_network or not_offered), the practice's reason, the usual wait and the next step. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["patientType", "area"],
        properties: {
          patientType: BridgeActions.patientTypeSchema(),
          area: { type: "string", minLength: 2, maxLength: 10, description: "The area code where the person lives, such as V94, LS5, M4J or 021." },
          plan: { type: "string", maxLength: 80, description: "US private insurance only: the plan name." },
        },
      },
      execute: (args) => new PracticeStore(null).check(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
