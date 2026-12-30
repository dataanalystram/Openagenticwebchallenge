// A Cloudflare Worker that serves one built OpenList site from embedded files, with the
// headers its _headers file asks for. The finder's worker also answers MCP at /mcp.
import { ASSETS, HEADER_RULES, MCP } from "./site-assets.js";
import { handleMcp } from "./mcp.js";

const decoded = new Map();

/**
 * The bytes of one embedded file.
 *
 * :param path: The file's path.
 * :return: The bytes, or null.
 */
function bytesOf(path) {
  if (!ASSETS[path]) {
    return null;
  }
  if (!decoded.has(path)) {
    const binary = atob(ASSETS[path].b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    decoded.set(path, bytes);
  }
  return decoded.get(path);
}

/**
 * The headers the _headers rules give a path.
 *
 * :param path: The request path.
 * :return: Header name to value.
 */
function headersFor(path) {
  const headers = {};
  for (const rule of HEADER_RULES) {
    const match = rule.path.endsWith("*") ? path.startsWith(rule.path.slice(0, -1)) : path === rule.path;
    if (match) {
      Object.assign(headers, rule.headers);
    }
  }
  return headers;
}

/**
 * Find the embedded file for a request path.
 *
 * :param path: The request path.
 * :return: The embedded file's path, or null.
 */
function resolve(path) {
  if (ASSETS[path]) {
    return path;
  }
  if (path.endsWith("/") && ASSETS[`${path}index.html`]) {
    return `${path}index.html`;
  }
  if (ASSETS[`${path}.html`]) {
    return `${path}.html`;
  }
  return null;
}

export default {
  /**
   * Serve one request.
   *
   * :param request: The request.
   * :return: The response.
   */
  async fetch(request) {
    const url = new URL(request.url);
    if (MCP && url.pathname === "/mcp") {
      return handleMcp(request);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Max-Age": "86400" } });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, OPTIONS" } });
    }
    const found = resolve(decodeURIComponent(url.pathname));
    if (!found) {
      return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
    }
    const headers = {
      "Content-Type": ASSETS[found].type,
      "Cache-Control": "public, max-age=60",
      ...headersFor(found),
      ...headersFor(url.pathname),
    };
    if (found.endsWith(".html")) {
      headers["Strict-Transport-Security"] = "max-age=31536000";
    }
    return new Response(request.method === "HEAD" ? null : bytesOf(found), { status: 200, headers });
  },
};
