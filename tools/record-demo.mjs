/**
 * Record a silent screen capture of the OpenList demo flow, for the entrant to narrate.
 * It drives a real browser on the live sites, so every frame is the real product.
 *
 * Usage: CHROME=/path/to/chrome node tools/record-demo.mjs <out.webm> [finder url] [practice url]
 * Needs puppeteer-core (any recent version) and ffmpeg on PATH.
 */
import puppeteer from "puppeteer-core";

const out = process.argv[2] || "demo.webm";
const finder = process.argv[3] || "https://openlist.somarajuramprasadie.workers.dev/";
const practice = process.argv[4] || "https://openlist-curragower.somarajuramprasadie.workers.dev/";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: (process.env.CHROME_ARGS || "").split(" ").filter(Boolean) });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on("dialog", (dialog) => dialog.accept());

/**
 * Show where a click lands, so viewers can follow it.
 *
 * :param selector: The element to click.
 */
async function press(selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, selector);
  await wait(700);
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    el.style.outline = "4px solid #e8a33d";
    el.style.outlineOffset = "3px";
    setTimeout(() => { el.style.outline = ""; }, 900);
  }, selector);
  await wait(500);
  await page.click(selector);
}

/**
 * Scroll an element to the top of the screen, slowly.
 *
 * :param selector: The element.
 * :param pause: How long to hold, in ms.
 */
async function show(selector, pause) {
  await page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ behavior: "smooth", block: "start" }), selector);
  await wait(pause);
}

await page.goto(`${finder}?country=IE&type=medical_card&area=V94`, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await page.addStyleTag({ content: "html { scroll-behavior: smooth; }" });
const recorder = await page.screencast({ path: out });

await wait(3500);                                   // hero: the promise
await show(".figures", 5000);                       // the problem in figures
await show("#problem", 6000);                       // today vs with OpenList
await show("#search", 1500);
await press("#search-form button[type=submit]");    // check practices
await page.waitForSelector("#consent-dialog[open]");
await wait(2500);                                   // consent first
await press("#consent-dialog button[value=allow]");
await page.waitForSelector("#results:not([hidden])");
await wait(4500);                                   // answers from each practice
await page.waitForSelector("#real-gps:not([hidden])");
await show("#real-gps", 4000);                      // real HSE list
await press("#real-gps-list li:nth-child(1) .log-actions button:first-child");
await wait(900);
await press("#real-gps-list li:nth-child(2) .log-actions button:first-child");
await wait(1200);
await show("#record", 5000);                        // the record
await press("#letter-open");
await page.waitForSelector("#letter-dialog[open]");
await wait(2500);
await page.evaluate(() => document.querySelector("#letter-text").scrollTo({ top: 400, behavior: "smooth" }));
await wait(3500);                                   // the letter
await press("#letter-close");
await show("#how", 7000);                           // how the agents work
await show("#assistant", 4000);                     // the assistant, on your own key
await page.goto(practice, { waitUntil: "networkidle0" });
await wait(4000);                                   // a practice's own site
await page.evaluate(() => document.querySelector("#for-agents").scrollIntoView({ behavior: "smooth" }));
await wait(3500);                                   // its agent files

await recorder.stop();
await browser.close();
console.log(`Saved ${out}`);
