#!/usr/bin/env node
// Serve every OpenList site from a local build, each on its own port, with the headers its
// _headers file gives (CORS on the public agent files, the sandbox worker's CSP).
// Build with --env local first, so the sites point at each other's local addresses:
//   node tools/build-all.mjs --env local --dist /tmp/openlist-local
//   node tools/serve-local.mjs /tmp/openlist-local
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.argv[2] || path.join(ROOT, "dist"));
const local = JSON.parse(await readFile(path.join(ROOT, "sites.json"), "utf8")).local;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".hocon": "text/plain; charset=utf-8",
};

/**
 * Parse a _headers file into path rules.
 *
 * :param text: The file's text.
 * :return: [{path, headers}].
 */
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) {
      continue;
    }
    if (!line.startsWith(" ")) {
      rules.push({ path: line.trim(), headers: {} });
    } else if (rules.length) {
      const at = line.indexOf(":");
      rules[rules.length - 1].headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return rules;
}

/**
 * Serve one site folder on one port.
 *
 * :param folder: The built site.
 * :param port: The port.
 */
async function serve(folder, port) {
  let rules = [];
  try {
    rules = parseHeaders(await readFile(path.join(folder, "_headers"), "utf8"));
  } catch {
    // No _headers file: serve plain files.
  }
  const handler = async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    let file = path.normalize(path.join(folder, decodeURIComponent(url.pathname)));
    if (!file.startsWith(folder)) {
      response.writeHead(404).end();
      return;
    }
    try {
      if ((await stat(file)).isDirectory()) {
        file = path.join(file, "index.html");
      }
      const body = await readFile(file);
      const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" };
      for (const rule of rules) {
        const match = rule.path.endsWith("*") ? url.pathname.startsWith(rule.path.slice(0, -1)) : url.pathname === rule.path;
        if (match) {
          Object.assign(headers, rule.headers);
        }
      }
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
    }
  };
  // Browsers may resolve "localhost" to either address, so listen on both loopbacks only.
  http.createServer(handler).listen(port, "127.0.0.1");
  http.createServer(handler).on("error", () => {}).listen(port, "::1");
  console.log(`${path.basename(folder)}: http://localhost:${port}/`);
}

await serve(path.join(dist, "finder"), Number(new URL(local.finder).port));
for (const [id, url] of Object.entries(local.practices)) {
  await serve(path.join(dist, id), Number(new URL(url).port));
}
