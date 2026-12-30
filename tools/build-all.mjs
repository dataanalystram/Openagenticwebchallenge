#!/usr/bin/env node
// Build every OpenList site: each demo practice with the Practice Kit, then the finder.
// Usage: node tools/build-all.mjs [--env live|local] [--dist <folder>]
import { readdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const env = args.includes("--env") ? args[args.indexOf("--env") + 1] : "live";
const dist = args.includes("--dist") ? path.resolve(args[args.indexOf("--dist") + 1]) : path.join(ROOT, "dist");
const all = JSON.parse(await readFile(path.join(ROOT, "sites.json"), "utf8"));
const sites = all[env];
if (!sites) {
  throw new Error(`No "${env}" addresses in sites.json`);
}
const folder = path.join(ROOT, "data", "practices");
for (const name of (await readdir(folder)).filter((n) => n.endsWith(".json")).sort()) {
  const id = name.replace(/\.json$/, "");
  execFileSync(process.execPath, [
    path.join(ROOT, "kit", "build-practice.mjs"), path.join(folder, name),
    "--base", sites.practices[id], "--finder", sites.finder, "--out", path.join(dist, id),
    // The GitHub Pages copy of the finder may ask practices to open their request window too.
    ...(env === "live" && all.pages ? ["--also-finder", all.pages.finder] : []),
  ], { stdio: "inherit" });
}
execFileSync(process.execPath, [path.join(ROOT, "hub", "build-hub.mjs"), "--env", env, "--out", path.join(dist, "finder")], { stdio: "inherit" });
console.log(`All OpenList sites built for "${env}" into ${dist}.`);
