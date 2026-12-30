#!/usr/bin/env node
// Take the README screenshots from a local build, driving headless Chrome over the
// DevTools protocol. Serve the local build first (sites.json "local" addresses), then:
//   CHROME=/path/to/chrome node tools/screenshots.mjs docs/screenshots
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.resolve(process.argv[2] || "docs/screenshots");
const chrome = process.env.CHROME || "google-chrome";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A minimal DevTools client for one page.
 */
class Page {
  /**
   * :param ws: The page's WebSocket.
   */
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        this.pending.get(message.id)(message);
        this.pending.delete(message.id);
      }
    });
  }

  /**
   * Send one DevTools command.
   *
   * :param method: The method.
   * :param params: Its parameters.
   * :return: A promise of the result.
   */
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result))));
  }

  /**
   * Run JavaScript in the page.
   *
   * :param expression: The script.
   * :return: A promise of its value.
   */
  async eval(expression) {
    const result = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    return result.result?.value;
  }

  /**
   * Open a URL and wait for it to settle.
   *
   * :param url: The URL.
   */
  async open(url) {
    await this.send("Page.navigate", { url });
    await sleep(3500);
  }

  /**
   * Save a screenshot of a region of the page, or of the element a selector names.
   *
   * :param file: The file name.
   * :param selector: The element to capture, or null for the viewport top.
   * :param pad: Extra pixels around the element.
   */
  async shot(file, selector = null, pad = 16) {
    let clip = { x: 0, y: 0, width: 1280, height: 900, scale: 1 };
    if (selector) {
      const box = await this.eval(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })()`);
      clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(1280, box.w + pad * 2), height: box.h + pad * 2, scale: 1 };
    }
    const { data } = await this.send("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
    await writeFile(path.join(out, file), Buffer.from(data, "base64"));
    console.log(`Saved ${file}`);
  }
}

await mkdir(out, { recursive: true });
const browser = spawn(chrome, ["--headless=new", "--no-proxy-server", "--hide-scrollbars", "--remote-debugging-port=9333", "--window-size=1280,900", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const browserUrl = await new Promise((resolve, reject) => {
  let text = "";
  browser.stderr.on("data", (chunk) => {
    text += chunk;
    const found = text.match(/DevTools listening on (ws:\/\/\S+)/);
    if (found) {
      resolve(found[1]);
    }
  });
  setTimeout(() => reject(new Error("Chrome did not start")), 30000);
});
try {
  const control = new Page(new WebSocket(browserUrl));
  await new Promise((resolve) => control.ws.addEventListener("open", resolve));
  const { targetId } = await control.send("Target.createTarget", { url: "about:blank" });
  const target = { webSocketDebuggerUrl: browserUrl.replace(/browser\/.*$/, `page/${targetId}`) };
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve));
  const page = new Page(ws);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

  await page.open("http://127.0.0.1:8080/?country=IE&type=medical_card&area=V94");
  await page.shot("01-home.png");
  await page.shot("02-problem.png", "#problem");
  await page.shot("03-how-agents-work.png", "#how");

  await page.eval(`document.querySelector("#search-form").requestSubmit()`);
  await sleep(600);
  await page.shot("04-consent.png", "#consent-dialog", 24);
  await page.eval(`document.querySelector('#consent-dialog button[value="allow"]').click()`);
  await sleep(2500);
  await page.shot("05-results.png", "#search .sheet");
  await page.shot("06-record.png", "#record");
  await page.shot("07-assistant.png", "#assistant");
  await page.eval(`document.querySelector('[data-country-tab="US"]').click()`);
  await page.shot("08-countries.png", "#countries");

  await page.open("http://localhost:8085/");
  await page.eval(`(() => { const s = document.querySelector("#check-type"); s.value = "nhs_in_area"; document.querySelector("#check-area").value = "LS5 3AB"; document.querySelector("#check-form").requestSubmit(); })()`);
  await sleep(400);
  await page.shot("09-practice.png", "#page", 0);
  ws.close();
} finally {
  browser.kill();
}
