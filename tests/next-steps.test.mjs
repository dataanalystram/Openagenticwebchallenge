import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { NextSteps, PHONE_OUTCOMES } from "../hub/js/next-steps.js";

const data = JSON.parse(await readFile(new URL("../data/ie-gms-gps.json", import.meta.url), "utf8"));

test("HSE list: has every health office and the publication date", () => {
  assert.equal(Object.keys(data.areas).length, 32);
  assert.match(data.published, /\d{4}/);
  assert.ok(data.areas.Limerick.length > 50);
});

test("Eircode V94 maps to Limerick health offices", () => {
  const place = NextSteps.lhosFor(data, "v94 x2y4");
  assert.equal(place.town, "Limerick");
  assert.deepEqual(place.lhos, ["Limerick", "North Tipp./East Limerick"]);
});

test("every routing key maps to health offices that exist", () => {
  for (const key of Object.keys(data.routing.keys)) {
    const { lhos } = NextSteps.lhosFor(data, key);
    assert.ok(lhos.length > 0, key);
    for (const lho of lhos) assert.ok(data.areas[lho], `${key} -> ${lho}`);
  }
});

test("unknown routing key gives no health offices", () => {
  assert.deepEqual(NextSteps.lhosFor(data, "ZZ9").lhos, []);
  assert.deepEqual(NextSteps.lhosFor(data, "").lhos, []);
});

test("search filters the list by street or GP name", () => {
  const all = NextSteps.practicesIn(data, "Limerick");
  const some = NextSteps.practicesIn(data, "Limerick", "dooradoyle");
  assert.ok(some.length > 0 && some.length < all.length);
  assert.deepEqual(NextSteps.practicesIn(data, "Nowhere"), []);
});

test("phone entry: needs a name and a known outcome", () => {
  const search = { country: "IE", patientType: "medical_card" };
  assert.equal(NextSteps.phoneEntry({ name: "  " }, "closed", search), null);
  assert.equal(NextSteps.phoneEntry({ name: "X" }, "maybe", search), null);
  const entry = NextSteps.phoneEntry({ name: "Main St Surgery" }, "closed", search);
  assert.equal(entry.via, "phone call");
  assert.equal(entry.practiceId, "phone-main-st-surgery");
  assert.ok(Object.keys(PHONE_OUTCOMES).includes(entry.outcome));
});

test("letter lists refusals and leaves blanks for personal details", () => {
  const answers = [
    { practice: "A", outcome: "closed", at: "2026-12-30T10:00:00Z", via: "status file" },
    { practice: "B", outcome: "waitlist", at: "2026-12-30T11:00:00Z", via: "phone call" },
    { practice: "C", outcome: "can_register", at: "2026-12-30T12:00:00Z", via: "status file" },
  ];
  const letter = NextSteps.letter("IE", "Medical card", answers, { closed: "Said no", waitlist: "Waiting list" });
  assert.equal(letter.refusals, 2);
  assert.match(letter.body, /1\. A: Said no, 30 December 2026/);
  assert.match(letter.body, /\[your name\]/);
  assert.doesNotMatch(letter.body, /C:/);
  for (const country of ["UK", "CA", "US"]) {
    assert.match(NextSteps.letter(country, "x", answers, {}).body, /Subject: /);
  }
});
