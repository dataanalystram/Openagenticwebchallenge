// Exposes read-only page tools to browser AI agents through WebMCP, when the browser
// offers it. It is feature-detected, so browsers without WebMCP see no change.
// Only reads are exposed this way: requests always go through the page's own form
// or the assistant's confirmation dialog.

/**
 * Registers tools with whichever WebMCP surface the browser provides.
 */
export class WebTools {
  /**
   * Register one tool on every WebMCP surface found.
   *
   * :param tool: {name, description, inputSchema, execute}.
   * :return: The number of surfaces that accepted it.
   */
  static register(tool) {
    let count = 0;
    const wrapped = async (input) => {
      const result = await tool.execute(input || {});
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
    };
    try {
      const modelContext = globalThis.navigator?.modelContext;
      if (modelContext && typeof modelContext.registerTool === "function") {
        modelContext.registerTool({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: true },
          execute: wrapped,
        });
        count += 1;
      }
    } catch (error) {
      console.warn(`WebMCP (modelContext) refused ${tool.name}`, error);
    }
    try {
      const manager = globalThis.toolManager;
      if (manager && typeof manager.registerTool === "function") {
        manager.registerTool({
          name: tool.name,
          naturalLanguageProperties: {
            description: tool.description,
            inputSchema: tool.inputSchema,
          },
          execute: async (input) => tool.execute(input || {}),
        });
        count += 1;
      }
    } catch (error) {
      console.warn(`WebMCP (toolManager) refused ${tool.name}`, error);
    }
    return count;
  }

  /**
   * Register a practice page's read tools.
   *
   * :param page: The PracticePage.
   * :return: The number of registrations.
   */
  static registerPractice(page) {
    let count = 0;
    count += WebTools.register({
      name: "get_practice_status",
      description: "Read this GP practice's published status: which kinds of patients it is taking, waits, areas served, languages, hours and access. Demo practice.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => page.store.publicStatus(),
    });
    count += WebTools.register({
      name: "check_eligibility",
      description: "Check whether this GP practice can take one kind of patient who lives in an area. Returns can_register, waitlist, closed, out_of_area, out_of_network or not_offered, with the practice's reason and the next step.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["patientType", "area"],
        properties: {
          patientType: { type: "string", description: "A patientType from get_practice_status." },
          area: { type: "string", description: "The area code where the person lives, such as V94, LS5, M4J or 021." },
          plan: { type: "string", description: "US only: the insurance plan name." },
        },
      },
      execute: (input) => page.store.check(input),
    });
    return count;
  }
}
