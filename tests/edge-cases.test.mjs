// Edge cases: odd input, broken or hostile practices, duplicate requests, tampering,
// and the Worker and MCP endpoint that serve the sites.
// Build first: node tools/build-all.mjs --env live
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { AnswerChain, OpenListRules } from "../kit/template/js/openlist-core.js";
import { esc } from "../kit/build-practice.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const SITES = JSON.parse(await readFile(path.join(ROOT, "sites.json"), "utf8")).live;
const load = (id) => JSON.parse(readFileSync(path.join(ROOT, "data", "practices", `${id}.json`)));
import { readFileSync } from "node:fs";

/**
 * Import a module under dist/.
 *
 * :param parts: Path parts under dist/.
 * :return: A promise of the module.
 */
function distImport(...parts) {
  return import(pathToFileURL(path.join(DIST, ...parts)).href);
}

// ---------- Area codes ----------

test("areas: postcodes typed every way still find the routing key", () => {
  const cases = [
    ["IE", "v94x2y4", "V94"], ["IE", " V94 X2Y4 ", "V94"], ["IE", "D6W 1234", "D6W"],
    ["UK", "LS53AB", "LS5"], ["UK", "ls5 3ab", "LS5"], ["UK", "M11AE", "M1"], ["UK", "EC1A 1BB", "EC1A"],
    ["CA", "m4j 1a1", "M4J"], ["CA", "M4J1A1", "M4J"],
    ["US", "02115", "021"], ["US", "02115-1234", "021"], ["US", " 021 ", "021"],
  ];
  for (const [country, typed, key] of cases) {
    assert.equal(OpenListRules.routingKey(country, typed), key, `${country} ${typed}`);
    assert.equal(OpenListRules.validArea(country, typed), true, `${country} ${typed}`);
  }
});

test("areas: wrong-country and junk codes are rejected", () => {
  for (const [country, typed] of [["IE", "12345"], ["IE", "LS5"], ["UK", "02115"], ["CA", "V94"], ["US", "V94"], ["US", ""], ["IE", "<script>"], ["UK", null]]) {
    assert.equal(OpenListRules.validArea(country, typed), false, `${country} ${typed}`);
  }
  assert.equal(OpenListRules.routingKey("IE", 42), "");
});

// ---------- Decisions ----------

test("decide: closed wins over out-of-area, so nobody is told to try a far practice that is full anyway", () => {
  assert.equal(OpenListRules.decide(load("mungretgate"), { patientType: "private", area: "D02" }).decision, "closed");
});

test("decide: a missing area is flagged, never silently passed", () => {
  const result = OpenListRules.decide(load("curragower"), { patientType: "medical_card", area: "" });
  assert.match(result.reason, /Area not checked/);
});

test("decide: US private insurance without a plan lists the accepted plans", () => {
  const result = OpenListRules.decide(load("riverway"), { patientType: "private_insurance", area: "021" });
  assert.match(result.reason, /Plans accepted: Blue Cross/);
});

test("decide: a missing practice or request never throws", () => {
  assert.equal(OpenListRules.decide(null, null).decision, "not_offered");
  assert.equal(OpenListRules.decide(load("curragower"), {}).decision, "not_offered");
});

test("decide: every demo practice gives a valid decision for every patient type it lists", () => {
  const ids = ["abbeyriver", "ballinacurra", "curragower", "danforth", "kirkstall", "mungretgate", "riverway"];
  const valid = new Set(["can_register", "waitlist", "closed", "out_of_area", "out_of_network", "not_offered"]);
  for (const id of ids) {
    const practice = load(id);
    for (const type of Object.keys(practice.accepting)) {
      for (const area of [practice.areas[0], "", "ZZ9"]) {
        const result = OpenListRules.decide(practice, { patientType: type, area });
        assert.ok(valid.has(result.decision), `${id} ${type} ${area}`);
        assert.equal(typeof result.nextStep, "string");
      }
    }
  }
});

// ---------- Status file validation ----------

test("status files: broken files are refused with a reason", () => {
  assert.deepEqual(OpenListRules.validateStatus("nope"), ["The status file is not a JSON object."]);
  const good = { ...load("curragower"), openlist: "1.0" };
  assert.deepEqual(OpenListRules.validateStatus(good), []);
  assert.ok(OpenListRules.validateStatus({ ...good, openlist: "2.0" }).length);
  assert.ok(OpenListRules.validateStatus({ ...good, country: "FR" }).length);
  assert.ok(OpenListRules.validateStatus({ ...good, areas: [] }).length);
  assert.ok(OpenListRules.validateStatus({ ...good, accepting: { private: { status: "maybe" } } }).length);
});

// ---------- The finder's no-key check with misbehaving practices ----------

test("finder: down, slow, broken and impostor practices are reported, and the rest still answer", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const real = await readFile(path.join(DIST, "curragower", "openlist.json"), "utf8");
  const impostor = JSON.stringify({ ...JSON.parse(real), id: "someone-else" });
  const behaviour = {
    [`${SITES.practices.curragower}openlist.json`]: async () => ({ ok: true, status: 200, text: async () => real }),
    [`${SITES.practices.abbeyriver}openlist.json`]: async () => ({ ok: false, status: 503, text: async () => "" }),
    [`${SITES.practices.ballinacurra}openlist.json`]: async () => ({ ok: true, status: 200, text: async () => "{not json" }),
    [`${SITES.practices.mungretgate}openlist.json`]: async () => ({ ok: true, status: 200, text: async () => impostor }),
  };
  const fetcher = (url) => behaviour[url]();
  const page = new FinderPage(null, new RecordStore(null), fetcher);
  page.search = { country: "IE", patientType: "medical_card", area: "V94", plan: "" };
  const results = Object.fromEntries((await page.checkStatusFiles()).map((r) => [r.id, r]));
  assert.equal(results.curragower.decision, "can_register");
  assert.equal(results.abbeyriver.decision, "unreachable");
  assert.match(results.abbeyriver.reason, /503/);
  assert.equal(results.ballinacurra.decision, "unreachable");
  assert.equal(results.mungretgate.decision, "unreachable");
  assert.match(results.mungretgate.reason, /different practice/);
  assert.equal(page.record.summary("IE", "medical_card").practicesSaidNo, 0, "unreachable is not a refusal");
});

test("finder: a practice that never answers times out instead of hanging", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const hang = (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  });
  const page = new FinderPage(null, new RecordStore(null), hang);
  const result = await page.checkOne({ id: "x", name: "Slow", city: "", page: "https://slow.example/", status_file: "https://slow.example/openlist.json", country: "IE" }, { patientType: "private", area: "V94" });
  assert.equal(result.decision, "unreachable");
  assert.match(result.reason, /8 seconds/);
});

test("finder: a bad area or a second click contacts nobody", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  let calls = 0;
  const page = new FinderPage(null, new RecordStore(null), async () => {
    calls += 1;
    return { ok: false, status: 404, text: async () => "" };
  });
  page.search = { country: "IE", patientType: "medical_card", area: "12345", plan: "" };
  assert.equal(await page.checkWithConsent(), null);
  page.search.area = "V94";
  page.busy = true;
  assert.equal(await page.checkWithConsent(), null);
  assert.equal(calls, 0);
});

test("finder: set_search refuses unknown countries, wrong patient types and wrong-country areas", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const page = new FinderPage(null, new RecordStore(null));
  assert.equal(page.setSearch({ country: "FR", patientType: "private" }).ok, false);
  assert.equal(page.setSearch({ country: "IE", patientType: "medicaid" }).ok, false);
  assert.equal(page.setSearch({ country: "IE", patientType: "private", area: "02115" }).ok, false);
  assert.equal(page.setSearch({ country: "UK", patientType: "nhs_in_area", area: "LS5 3AB" }).ok, true);
});

test("finder: a shared link fills the form but contacts nobody", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  let calls = 0;
  const page = new FinderPage(null, new RecordStore(null), async () => { calls += 1; });
  assert.deepEqual(page.applyLink("?country=ca&type=provincial_card&area=m4j%201a1"), { country: "CA", patientType: "provincial_card", area: "", plan: "" });
  assert.equal(page.search.country, "CA");
  assert.equal(page.applyLink("?country=xx"), null);
  assert.equal(calls, 0);
});

test("finder: record_answer refuses unknown practices and keeps names out", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const page = new FinderPage(null, new RecordStore(null));
  assert.equal((await page.recordAnswer({ practiceId: "nope", outcome: "closed" })).ok, false);
  const done = await page.recordAnswer({ practiceId: "kirkstall", patientType: "nhs_out_of_area", outcome: "closed", detail: "x".repeat(1000) });
  assert.equal(done.ok, true);
  assert.equal(page.record.entries[0].detail.length, 280, "details are capped");
  assert.match(done.advice, /Integrated Care Board/);
});

test("finder: clearing the record works even when it is empty", async () => {
  const { FinderPage } = await distImport("finder", "js", "finder-page.js");
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const page = new FinderPage(null, new RecordStore(null));
  assert.deepEqual(page.reviewClear(), { ok: true, entries: 0 });
  assert.equal(page.clearRecord().ok, true);
});

// ---------- The record ----------

test("record: the latest answer per practice counts, so a practice that reopens is not a refusal", async () => {
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const record = new RecordStore(null);
  await record.add({ practiceId: "a", practiceName: "A", country: "IE", patientType: "medical_card", outcome: "closed" });
  await record.add({ practiceId: "a", practiceName: "A", country: "IE", patientType: "medical_card", outcome: "can_register" });
  const summary = record.summary("IE", "medical_card");
  assert.equal(summary.practicesSaidNo, 0);
  assert.equal(summary.practicesOpen, 1);
});

test("record: private patients in Ireland are told there is no assignment route", async () => {
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const record = new RecordStore(null);
  for (const id of ["a", "b", "c"]) {
    await record.add({ practiceId: id, practiceName: id, country: "IE", patientType: "private", outcome: "closed" });
  }
  assert.match(record.summary("IE", "private").advice, /Private patients have no assignment route/);
});

test("record: two refusals in Ireland count towards three", async () => {
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const record = new RecordStore(null);
  for (const id of ["a", "b"]) {
    await record.add({ practiceId: id, practiceName: id, country: "IE", patientType: "gp_visit_card", outcome: "closed" });
  }
  assert.match(record.summary("IE", "gp_visit_card").advice, /^2 of 3 refusals/);
});

test("record: corrupt saved data starts a fresh record instead of crashing", async () => {
  const { RecordStore } = await distImport("finder", "js", "record-store.js");
  const storage = { getItem: () => "{broken", setItem: () => {} };
  assert.deepEqual(new RecordStore(storage).entries, []);
  const notList = { getItem: () => "{\"a\":1}", setItem: () => {} };
  assert.deepEqual(new RecordStore(notList).entries, []);
});

test("record: reordering or editing lines is detected", async () => {
  let chain = [];
  for (let i = 0; i < 4; i += 1) {
    chain = await AnswerChain.append(chain, { practiceId: `p${i}`, outcome: "closed" }, `2026-12-30T10:0${i}:00Z`);
  }
  const swapped = [chain[0], chain[2], chain[1], chain[3]];
  assert.equal((await AnswerChain.verify(swapped)).ok, false);
  const redated = chain.map((e, i) => (i === 3 ? { ...e, at: "2027-01-01T00:00:00Z" } : e));
  assert.deepEqual(await AnswerChain.verify(redated), { ok: false, brokenAt: 4 });
  assert.deepEqual(await AnswerChain.verify([]), { ok: true, brokenAt: null });
});

// ---------- Practice requests ----------

test("practice: duplicate requests from one device are refused", async () => {
  const { PracticeStore } = await distImport("kirkstall", "js", "practice-store.js");
  const store = new PracticeStore(null);
  const args = { patientType: "nhs_in_area", area: "LS5 3AB" };
  assert.equal(store.submit(args, { fullName: "Alex Kay", contact: "+44 7700 900123" }).ok, true);
  const again = store.submit(args, { fullName: "Alex Kay", contact: "+44 7700 900123" });
  assert.equal(again.ok, false);
  assert.match(again.reason, /already sent/);
});

test("practice: waiting-list requests are labelled as waiting list places", async () => {
  const { PracticeStore } = await distImport("danforth", "js", "practice-store.js");
  const result = new PracticeStore(null).submit({ patientType: "provincial_card", area: "M4J 1A1" }, { fullName: "Jo Tremblay", contact: "jo@example.ca" });
  assert.equal(result.ok, true);
  assert.equal(result.kind, "waiting list place");
});

test("practice: bad areas, bad contacts and unlisted patient types are refused", async () => {
  const { PracticeStore } = await distImport("curragower", "js", "practice-store.js");
  const store = new PracticeStore(null);
  const person = { fullName: "Sam Doyle", contact: "sam@example.com" };
  assert.match(store.submit({ patientType: "medical_card", area: "12345" }, person).reason, /area code/);
  assert.match(store.submit({ patientType: "medicaid", area: "V94" }, person).reason, /patient type/);
  for (const contact of ["", "abc", "@x", "12", "x@y"]) {
    assert.equal(store.submit({ patientType: "medical_card", area: "V94" }, { fullName: "Sam Doyle", contact }).ok, false, contact);
  }
  assert.equal(store.submit({ patientType: "medical_card", area: "V94" }, { fullName: " ", contact: "sam@example.com" }).ok, false);
});

test("practice: a corrupt saved request list does not break the page", async () => {
  const { PracticeStore } = await distImport("curragower", "js", "practice-store.js");
  const store = new PracticeStore({ getItem: () => "nonsense", setItem: () => {} });
  assert.deepEqual(store.requests, []);
});

test("practice page: HTML in practice data is escaped", () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

// ---------- Worker and MCP ----------

/**
 * Stage the finder's Worker in a temporary folder, as tools/deploy.mjs does.
 *
 * :return: A promise of the Worker's default export.
 */
async function stageFinderWorker() {
  const stage = await mkdtemp(path.join(os.tmpdir(), "openlist-worker-test-"));
  await mkdir(stage, { recursive: true });
  for (const name of ["serve.js", "mcp.js"]) {
    await copyFile(path.join(ROOT, "tools", "worker", name), path.join(stage, name));
  }
  await copyFile(path.join(ROOT, "kit", "template", "js", "openlist-core.js"), path.join(stage, "openlist-core.js"));
  const files = ["/index.html", "/agent-manifest.json", "/directory.json", "/countries.json", "/runtime/sandbox-worker.js"];
  const assets = {};
  for (const file of files) {
    assets[file] = { type: file.endsWith(".html") ? "text/html; charset=utf-8" : file.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/json; charset=utf-8", b64: (await readFile(path.join(DIST, "finder", file))).toString("base64") };
  }
  const rules = [
    { path: "/agent-manifest.json", headers: { "Access-Control-Allow-Origin": "*" } },
    { path: "/runtime/sandbox-worker.js", headers: { "Content-Security-Policy": "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" } },
  ];
  await writeFile(path.join(stage, "site-assets.js"), `export const MCP = true;\nexport const HEADER_RULES = ${JSON.stringify(rules)};\nexport const ASSETS = ${JSON.stringify(assets)};\n`);
  return (await import(pathToFileURL(path.join(stage, "serve.js")).href)).default;
}

const worker = await stageFinderWorker();
const rpc = (body) => worker.fetch(new Request("https://finder.example/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

test("worker: serves pages with the right headers, and 404s the rest", async () => {
  const home = await worker.fetch(new Request("https://finder.example/"));
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type"), /text\/html/);
  const manifest = await worker.fetch(new Request("https://finder.example/agent-manifest.json"));
  assert.equal(manifest.headers.get("access-control-allow-origin"), "*");
  const sandbox = await worker.fetch(new Request("https://finder.example/runtime/sandbox-worker.js"));
  assert.match(sandbox.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal((await worker.fetch(new Request("https://finder.example/../../etc/passwd"))).status, 404);
  assert.equal((await worker.fetch(new Request("https://finder.example/nope.json"))).status, 404);
  assert.equal((await worker.fetch(new Request("https://finder.example/", { method: "DELETE" }))).status, 405);
  assert.equal((await worker.fetch(new Request("https://finder.example/", { method: "OPTIONS" }))).status, 204);
});

test("mcp: initialize, list and call tools", async () => {
  const init = await (await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
  assert.equal(init.result.serverInfo.name, "openlist");
  const list = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(list.result.tools.map((t) => t.name), ["find_gp_practices", "get_country_guide"]);
  const call = await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "find_gp_practices", arguments: { country: "UK", patientType: "nhs_in_area", area: "LS5 3AB" } } })).json();
  assert.equal(call.result.structuredContent.results[0].decision, "can_register");
  const guide = await (await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_country_guide", arguments: { country: "US" } } })).json();
  assert.match(guide.result.structuredContent.whenRefused.url, /hrsa\.gov/);
});

test("mcp: bad input gets JSON-RPC errors, never a crash", async () => {
  assert.equal((await (await rpc("{not json")).json()).error.code, -32700);
  assert.equal((await (await rpc({ jsonrpc: "2.0", id: 5, method: "nope" })).json()).error.code, -32601);
  assert.equal((await (await rpc({ id: 6, method: "tools/list" })).json()).error.code, -32600);
  const unknown = await (await rpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "get_country_guide", arguments: { country: "FR" } } })).json();
  assert.equal(unknown.result.isError, true);
  assert.equal((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  assert.equal((await rpc("x".repeat(70000))).status, 413);
  const batch = await (await rpc([{ jsonrpc: "2.0", id: 8, method: "ping" }, { jsonrpc: "2.0", id: 9, method: "tools/list" }])).json();
  assert.equal(batch.length, 2);
  const get = await worker.fetch(new Request("https://finder.example/mcp"));
  assert.equal(get.status, 405);
});
