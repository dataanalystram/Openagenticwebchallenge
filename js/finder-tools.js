// Read-only OpenList tools for browser AI agents, through WebMCP when the browser has it.
// They answer from OpenList's published directory snapshot on this origin, so they
// contact no other site. The page's own check reads each practice live, after consent.
import { OpenListRules } from "./openlist-core.js";
import { DIRECTORY } from "./hub-data.js";

/**
 * Registers the finder's WebMCP tools.
 */
export class FinderTools {
  /**
   * The tools, as plain definitions.
   *
   * :param page: The FinderPage.
   * :return: The tool definitions.
   */
  static definitions(page) {
    return [
      {
        name: "find_gp_practices",
        description: "Find GP practices in the OpenList directory that may take one kind of patient in an area, from the directory snapshot (demo practices in Ireland, England, Ontario and the US). Each result has the decision, the practice's reason, its page and its agent network URL. Ask the practice for today's answer before relying on it.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["country", "patientType"],
          properties: {
            country: { type: "string", enum: ["IE", "UK", "CA", "US"] },
            patientType: { type: "string", description: "A patient type id for that country, from get_country_guide." },
            area: { type: "string", description: "Area code, such as V94, LS5, M4J or 021." },
            plan: { type: "string", description: "US private insurance only: the plan name." },
          },
        },
        execute: (input) => FinderTools.find(input),
      },
      {
        name: "get_country_guide",
        description: "Get OpenList's guide for a country: the GP access problem with sourced figures, the patient types, what to do when practices refuse you, and the official finder.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["country"],
          properties: { country: { type: "string", enum: ["IE", "UK", "CA", "US"] } },
        },
        execute: (input) => page.countryGuide(input),
      },
    ];
  }

  /**
   * Decide for every directory practice in a country, from the snapshot.
   *
   * :param input: {country, patientType, area, plan}.
   * :return: {snapshotTakenAt, results}.
   */
  static find(input) {
    const results = DIRECTORY.filter((p) => p.country === input.country).map((p) => ({
      practice: p.name,
      city: p.city,
      page: p.page,
      networkUrl: p.network_url,
      statusFile: p.status_file,
      ...OpenListRules.decide(p.snapshot, input),
    }));
    return { snapshotTakenAt: DIRECTORY[0]?.snapshot_at || "", demo: true, results };
  }

  /**
   * Register the tools on every WebMCP surface the browser has.
   *
   * :param page: The FinderPage.
   * :return: The number of registrations.
   */
  static register(page) {
    let count = 0;
    for (const tool of FinderTools.definitions(page)) {
      const execute = async (input) => {
        const result = await tool.execute(input || {});
        return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
      };
      try {
        if (typeof globalThis.navigator?.modelContext?.registerTool === "function") {
          globalThis.navigator.modelContext.registerTool({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema, annotations: { readOnlyHint: true }, execute });
          count += 1;
        }
      } catch (error) {
        console.warn(`WebMCP (modelContext) refused ${tool.name}`, error);
      }
      try {
        if (typeof globalThis.toolManager?.registerTool === "function") {
          globalThis.toolManager.registerTool({ name: tool.name, naturalLanguageProperties: { description: tool.description, inputSchema: tool.inputSchema }, execute: async (input) => tool.execute(input || {}) });
          count += 1;
        }
      } catch (error) {
        console.warn(`WebMCP (toolManager) refused ${tool.name}`, error);
      }
    }
    return count;
  }
}
