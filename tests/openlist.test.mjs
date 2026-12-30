// OpenList tests. Build first: node tools/build-all.mjs --env live
// Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { AnswerChain, OpenListRules } from "../kit/template/js/openlist-core.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const ALL_SITES = JSON.parse(await readFile(path.join(ROOT, "sites.json"), "utf8"));
const SITES = ALL_SITES.live;
const PRACTICE_IDS = (await readdir(path.join(ROOT, "data", "practices"))).filter((n) => n.endsWith(".json")).map((n) => n.replace(/\.json$/, "")).sort();
const { AgentNetwork, validateNetwork } = await import(pathToFileURL(path.join(ROOT, "vendor", "agentify", "runtime", "kernel.js")).href);

/**
 * Read a JSON file under dist/.
 *
 * :param parts: Path parts under dist/.
 * :return: A promise of the parsed JSON.
 */
async function distJson(...parts) {
  return JSON.parse(await readFile(path.join(DIST, ...parts), "utf8"));
}

/**
 * Import a module under dist/.
 *
 * :param parts: Path parts under dist/.
 * :return: A promise of the module.
 */
function distImport(...parts) {
  return import(pathToFileURL(path.join(DIST, ...parts)).href);
}

/**
 * Collect the actions a module registers.
 *
 * :param module: A module with registerActions.
 * :return: Map of name to definition.
 */
function registered(module) {
  const actions = new Map();
  module.registerActions({ register: (definition) => actions.set(definition.name, definition) });
  return actions;
}

const curragower = JSON.parse(await readFile(path.join(ROOT, "data", "practices", "curragower.json"), "utf8"));
const riverway = JSON.parse(await readFile(path.join(ROOT, "data", "practices", "riverway.json"), "utf8"));

test("rules: an open patient type in the area can register", () => {
  const result = OpenListRules.decide(curragower, { patientType: "medical_card", area: "v94 x2y4" });
  assert.equal(result.decision, "can_register");
  assert.equal(result.firstAppointmentDays, 6);
});

test("rules: a waiting list is offered with its length", () => {
  const result = OpenListRules.decide(curragower, { patientType: "private", area: "V94" });
  assert.equal(result.decision, "waitlist");
  assert.equal(result.waitWeeks, 10);
});

test("rules: outside the area is refused before the status", () => {
  assert.equal(OpenListRules.decide(curragower, { patientType: "medical_card", area: "D02" }).decision, "out_of_area");
});

test("rules: US plans outside the network are refused", () => {
  assert.equal(OpenListRules.decide(riverway, { patientType: "private_insurance", area: "02115", plan: "Aetna" }).decision, "out_of_network");
  assert.equal(OpenListRules.decide(riverway, { patientType: "private_insurance", area: "02115", plan: "Tufts Health Plan" }).decision, "can_register");
});

test("rules: an unknown patient type is not offered", () => {
  assert.equal(OpenListRules.decide(curragower, { patientType: "nhs_in_area", area: "V94" }).decision, "not_offered");
});

test("rules: routing keys follow each country's format", () => {
  assert.equal(OpenListRules.routingKey("IE", "v94 x2y4"), "V94");
  assert.equal(OpenListRules.routingKey("UK", "ls5 3ab"), "LS5");
  assert.equal(OpenListRules.routingKey("CA", "m4j 1a1"), "M4J");
  assert.equal(OpenListRules.routingKey("US", "02115-1234"), "021");
});

test("record: the answer chain detects a changed line", async () => {
  let chain = [];
  chain = await AnswerChain.append(chain, { practiceId: "a", outcome: "closed" }, "2026-12-30T10:00:00Z");
  chain = await AnswerChain.append(chain, { practiceId: "b", outcome: "closed" }, "2026-12-30T10:01:00Z");
  chain = await AnswerChain.append(chain, { practiceId: "c", outcome: "waitlist" }, "2026-12-30T10:02:00Z");
  assert.deepEqual(await AnswerChain.verify(chain), { ok: true, brokenAt: null });
  const tampered = chain.map((entry) => ({ ...entry }));
  tampered[1].outcome = "can_register";
  assert.deepEqual(await AnswerChain.verify(tampered), { ok: false, brokenAt: 2 });
  const removed = [chain[0], chain[2]];
  assert.equal((await AnswerChain.verify(removed)).ok, false);
});

for (const id of PRACTICE_IDS) {
  test(`practice ${id}: status file, network and manifest agree`, async () => {
    const status = await distJson(id, "openlist.json");
    assert.deepEqual(OpenListRules.validateStatus(status), []);
    const manifest = await distJson(id, "agent-manifest.json");
    const name = manifest.networks[0].name;
    const config = await distJson(id, `${name}.network.json`);
    assert.deepEqual(validateNetwork(new AgentNetwork(config, name)).errors, []);
    assert.equal(status.network_url, `${SITES.practices[id]}${name}`);
    assert.equal(manifest.peer_policy.mode, "closed");
    assert.equal(manifest.actions.bridge, "./bridge/action-bridge.html");
    const card = await distJson(id, ".well-known", "agent-card.json");
    assert.equal(card.url, status.network_url);
    const html = await readFile(path.join(DIST, id, "index.html"), "utf8");
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /Demo practice/);
    const llms = await readFile(path.join(DIST, id, "llms.txt"), "utf8");
    assert.match(llms, /openlist\.json/);
  });

  test(`practice ${id}: page actions and bridge actions match the manifest`, async () => {
    const manifest = await distJson(id, "agent-manifest.json");
    const page = registered(await distImport(id, "site-actions.js"));
    const bridge = registered(await distImport(id, "bridge", "bridge-actions.js"));
    for (const name of [...page.keys(), ...bridge.keys()]) {
      assert.ok(manifest.actions.agentTools.includes(name), `${name} is not in agentTools`);
    }
    assert.equal(page.get("request_registration").effect, "irreversible");
    assert.equal(bridge.get("request_place").effect, "irreversible");
    // Only the finder and its GitHub Pages copy may ask a practice to open its request window.
    assert.deepEqual(bridge.get("request_place").callerOrigins, [new URL(SITES.finder).origin, new URL(ALL_SITES.pages.finder).origin]);
    assert.deepEqual(bridge.get("get_practice_state").callerOrigins, ["*"]);
    assert.ok(bridge.get("request_place").confirmsInWindow);
    for (const definition of bridge.values()) {
      assert.equal(definition.availability, "bridge");
    }
  });
}

test("practice store: a request needs an allowed decision and real details", async () => {
  const { PracticeStore } = await distImport("curragower", "js", "practice-store.js");
  const store = new PracticeStore(null);
  assert.match(store.problem({ patientType: "medical_card", area: "D02" }), /serves/);
  const bad = store.submit({ patientType: "medical_card", area: "V94" }, { fullName: "A", contact: "nope" });
  assert.equal(bad.ok, false);
  const good = store.submit({ patientType: "medical_card", area: "V94" }, { fullName: "Sam Doyle", contact: "sam@example.com" });
  assert.equal(good.ok, true);
  assert.match(good.reference, /^CUR-[A-Z2-9]{4}$/);
  assert.equal(good.kind, "registration request");
  const state = store.state();
  assert.equal(state.requestsOnThisDevice.length, 1);
  assert.equal(JSON.stringify(state).includes("Sam Doyle"), false, "names stay out of the state agents read");
});

test("practice store: closed practices refuse requests", async () => {
  const { PracticeStore } = await distImport("mungretgate", "js", "practice-store.js");
  const result = new PracticeStore(null).submit({ patientType: "medical_card", area: "V94" }, { fullName: "Sam Doyle", contact: "sam@example.com" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /closed/i);
});

test("finder: network, manifest and partner origins agree", async () => {
  const manifest = await distJson("finder", "agent-manifest.json");
  const config = await distJson("finder", "openlist_guide.network.json");
  assert.deepEqual(validateNetwork(new AgentNetwork(config, "openlist_guide")).errors, []);
  const directory = await distJson("finder", "directory.json");
  assert.equal(directory.practices.length, PRACTICE_IDS.length);
  for (const practice of directory.practices) {
    assert.ok(manifest.allowed_peers.includes(new URL(practice.page).origin));
    assert.ok(config.link_labels[practice.network_url]);
    assert.ok(config.tools[0].tools.includes(practice.network_url));
  }
  assert.equal(manifest.peer_policy.mode, "closed");
});

test("finder: actions match the manifest and share only reads", async () => {
  const manifest = await distJson("finder", "agent-manifest.json");
  const page = registered(await distImport("finder", "site-actions.js"));
  const bridge = registered(await distImport("finder", "bridge", "bridge-actions.js"));
  for (const name of [...page.keys(), ...bridge.keys()]) {
    assert.ok(manifest.actions.agentTools.includes(name), `${name} is not in agentTools`);
  }
  assert.equal(page.get("clear_record").effect, "irreversible");
  for (const definition of bridge.values()) {
    assert.equal(definition.effect, "read");
  }
});

test("finder: the no-key check reads status files and builds the record", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const byUrl = new Map();
  for (const id of PRACTICE_IDS) {
    byUrl.set(`${SITES.practices[id]}openlist.json`, await readFile(path.join(DIST, id, "openlist.json"), "utf8"));
  }
  const fetcher = async (url) => (byUrl.has(url)
    ? { ok: true, status: 200, text: async () => byUrl.get(url) }
    : { ok: false, status: 404, text: async () => "" });
  const page = new FinderPage(null, new RecordStore(null), fetcher);
  page.search = { country: "IE", patientType: "medical_card", area: "V94 X2Y4", plan: "" };
  const results = await page.checkStatusFiles();
  const decisions = Object.fromEntries(results.map((r) => [r.id, r.decision]));
  assert.deepEqual(decisions, { abbeyriver: "closed", ballinacurra: "closed", curragower: "can_register", mungretgate: "closed" });
  assert.equal(page.record.entries.length, 4);
  const summary = page.record.summary("IE", "medical_card");
  assert.equal(summary.practicesSaidNo, 3);
  assert.equal(summary.practicesOpen, 1);
  assert.deepEqual(await AnswerChain.verify(page.record.entries), { ok: true, brokenAt: null });
});

test("finder: three refusals point a medical card holder to the HSE", async () => {
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const record = new RecordStore(null);
  for (const id of ["abbeyriver", "ballinacurra", "mungretgate"]) {
    await record.add({ practiceId: id, practiceName: id, country: "IE", patientType: "medical_card", outcome: "closed" });
  }
  const summary = record.summary("IE", "medical_card");
  assert.match(summary.advice, /HSE/);
  assert.match(summary.advice, /1800 700 700/);
  const privateSummary = record.summary("IE", "private");
  assert.equal(privateSummary.practicesAsked, 0);
});

test("finder: the directory read lists practices serving the area first", async () => {
  const { Directory } = await distImport("finder", "js", "directory.js");
  const list = Directory.list({ country: "UK", area: "ls5 3ab" });
  assert.equal(list.area, "LS5");
  assert.equal(list.practices[0].servesYourArea, true);
  assert.equal(Directory.list({ country: "FR" }).ok, false);
  assert.match(Directory.guide({ country: "CA" }).whenRefused.contact, /811/);
});

test("finder: WebMCP find tool answers from the snapshot", async () => {
  const { FinderTools } = await distImport("finder", "js", "finder-tools.js");
  const found = FinderTools.find({ country: "US", patientType: "private_insurance", area: "021", plan: "Harvard Pilgrim" });
  assert.equal(found.results[0].decision, "can_register");
});

test("no published file holds a key or a personal detail", async () => {
  const sites = ["finder", ...PRACTICE_IDS];
  for (const site of sites) {
    for (const file of ["agent-manifest.json", "index.html", "llms.txt"]) {
      const text = await readFile(path.join(DIST, site, file), "utf8");
      assert.doesNotMatch(text, /(sk-[A-Za-z0-9]{20,}|otk_v1_[A-Za-z0-9]{10,}|gsk_[A-Za-z0-9]{20,})/, `${site}/${file}`);
    }
  }
});
