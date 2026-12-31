// The reads OpenList shares with other agent sites, such as a relocation guide, an
// employer's welcome page or a college's new-student page. They return only what this
// public page shows, so every site may use them. Nothing about a visitor is shared.
import { Directory } from "../js/directory.js";

/**
 * Shares the directory and the country guides.
 */
class BridgeActions {
  /**
   * Every site on the web.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      name: "list_practices",
      description: "List the GP practices OpenList knows in a country, those serving an area first, with each one's page, agent network URL and status file. These are demo practices. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country"],
        properties: {
          country: { type: "string", enum: ["IE", "UK", "CA", "US"] },
          area: { type: "string", maxLength: 10 },
        },
      },
      execute: (args) => Directory.list(args),
    });
    actions.register({
      name: "get_country_guide",
      description: "Read OpenList's guide for a country: the GP access problem with sourced figures, the patient types, what to do when practices refuse you, and the official finder. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["country"],
        properties: { country: { type: "string", enum: ["IE", "UK", "CA", "US"] } },
      },
      execute: (args) => Directory.guide(args),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
