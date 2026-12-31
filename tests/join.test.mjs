import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// The same shape hub/js/join.js writes for a practice that fills in the form.
const fromForm = {
  id: "shannon-bridge-medical",
  name: "Shannon Bridge Medical",
  network: "shannon_bridge_medical_desk",
  country: "IE",
  city: "Limerick",
  address: "2 Quay Street, Limerick",
  areas: ["V94", "V95"],
  languages: ["English"],
  hours: [],
  accessibility: [],
  services: ["General consultations"],
  accepting: {
    private: { status: "closed" },
    medical_card: { status: "open", first_appointment_days: 7, note: "Taking medical card patients in V94 and V95." },
    gp_visit_card: { status: "closed" },
  },
  updated: "2026-12-31",
};

test("a file made on the join page builds into a full practice site", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "join-"));
  const file = path.join(dir, "practice.json");
  await writeFile(file, JSON.stringify(fromForm));
  const out = path.join(dir, "site");
  await run("node", [path.join(ROOT, "kit/build-practice.mjs"), file, "--base", "https://example.org/", "--finder", "https://openlist.somarajuramprasadie.workers.dev/", "--out", out], { timeout: 90000 });
  const status = JSON.parse(await readFile(path.join(out, "openlist.json"), "utf8"));
  assert.equal(status.name, "Shannon Bridge Medical");
  const manifest = JSON.parse(await readFile(path.join(out, "agent-manifest.json"), "utf8"));
  assert.ok(manifest.networks || manifest.network || Object.keys(manifest).length > 0);
});

test("the join page sends nothing and offers download and a GitHub request", async () => {
  const js = await readFile(path.join(ROOT, "hub/js/join.js"), "utf8");
  assert.doesNotMatch(js, /fetch\((?!"countries\.json")/, "only the country list is fetched");
  assert.match(js, /issues\/new\?title=/);
  assert.match(js, /a\.download = /);
});
