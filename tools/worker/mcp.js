// A small, read-only MCP server (Streamable HTTP, JSON responses) for the OpenList
// directory. Any MCP client can ask which demo practices may take a patient, and read
// a country's guide. It reads only the published directory snapshot.
import { ASSETS } from "./site-assets.js";
import { OpenListRules } from "./openlist-core.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
};

/**
 * Read an embedded JSON file.
 *
 * :param path: The file's path.
 * :return: The parsed JSON.
 */
function embeddedJson(path) {
  const binary = atob(ASSETS[path].b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

const TOOLS = [
  {
    name: "find_gp_practices",
    description: "Find GP practices in the OpenList directory (demo practices in Ireland, England, Ontario and the US) that may take one kind of patient in an area. Answers from the published snapshot; ask the practice's own agent network for today's answer.",
    inputSchema: {
      type: "object",
      required: ["country", "patientType"],
      properties: {
        country: { type: "string", enum: ["IE", "UK", "CA", "US"] },
        patientType: { type: "string", description: "A patient type id from get_country_guide, such as medical_card, nhs_in_area, provincial_card or medicaid." },
        area: { type: "string", description: "Area code, such as V94, LS5, M4J or 021." },
        plan: { type: "string", description: "US private insurance only." },
      },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_country_guide",
    description: "OpenList's guide for a country: the GP access problem with sourced figures, patient types, the official route when practices refuse you, and the official finder.",
    inputSchema: { type: "object", required: ["country"], properties: { country: { type: "string", enum: ["IE", "UK", "CA", "US"] } } },
    annotations: { readOnlyHint: true },
  },
];

/**
 * Run one tool.
 *
 * :param name: The tool name.
 * :param args: Its arguments.
 * :return: The result data.
 */
function runTool(name, args) {
  if (name === "find_gp_practices") {
    const directory = embeddedJson("/directory.json");
    return {
      snapshotTakenAt: directory.generated,
      demo: true,
      results: directory.practices.filter((p) => p.country === args.country).map((p) => ({
        practice: p.name,
        city: p.city,
        page: p.page,
        networkUrl: p.network_url,
        statusFile: p.status_file,
        ...OpenListRules.decide(p.snapshot, args),
      })),
    };
  }
  if (name === "get_country_guide") {
    const country = embeddedJson("/countries.json").countries[args.country];
    if (!country) {
      throw new Error("OpenList covers IE, UK, CA and US.");
    }
    return { country: args.country, name: country.name, problem: country.problem, stats: country.stats, patientTypes: country.patient_types, whenRefused: country.refused_route, officialFinder: country.official_finder };
  }
  throw new Error(`Unknown tool ${name}`);
}

/**
 * Answer one JSON-RPC message.
 *
 * :param message: The message.
 * :return: The reply, or null for a notification.
 */
function answer(message) {
  const reply = (result) => ({ jsonrpc: "2.0", id: message.id, result });
  const fail = (code, text) => ({ jsonrpc: "2.0", id: message.id ?? null, error: { code, message: text } });
  if (message?.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return fail(-32600, "Invalid request");
  }
  if (message.id === undefined) {
    return null;
  }
  switch (message.method) {
    case "initialize":
      return reply({
        protocolVersion: message.params?.protocolVersion || "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "openlist", version: "1.0.0" },
        instructions: "Read-only OpenList directory. Every practice is a demo. For a live answer, call the practice's own agent network (networkUrl) from an open agentic web runtime.",
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      try {
        const data = runTool(message.params?.name, message.params?.arguments || {});
        return reply({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError: false });
      } catch (error) {
        return reply({ content: [{ type: "text", text: error.message }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${message.method}`);
  }
}

/**
 * Handle an HTTP request to /mcp.
 *
 * :param request: The request.
 * :return: The response.
 */
export async function handleMcp(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ name: "openlist", transport: "streamable-http", note: "POST JSON-RPC 2.0 messages here." }), { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS", "Content-Type": "application/json" } });
  }
  let body;
  try {
    const text = await request.text();
    if (text.length > 65536) {
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }), { status: 413, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    body = JSON.parse(text);
  } catch {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
  }
  const replies = (Array.isArray(body) ? body : [body]).map(answer).filter(Boolean);
  if (replies.length === 0) {
    return new Response(null, { status: 202, headers: CORS });
  }
  return new Response(JSON.stringify(Array.isArray(body) ? replies : replies[0]), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
}
