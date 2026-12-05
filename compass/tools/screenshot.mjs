#!/usr/bin/env node
// Loads Compass against the local servers in headless Chrome, accepts each consent dialog,
// and saves screenshots. This sandbox has no IPv6, so requests to the rogue node at
// http://[::1]:8094 are answered from a copy served on http://127.0.0.1:8099 (the browser
// still sees the [::1] origin). Usage: node compass/tools/screenshot.mjs [out.png]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "/opt/npm-tools/node_modules/playwright-core");

const out = process.argv[2] || "compass-screenshot.png";
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const errors = [];
async function shoot(width, file, { decline = [] } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
  await context.route(/^http:\/\/\[::1\]:8094\//, async (route) => {
    const url = route.request().url().replace("http://[::1]:8094", "http://127.0.0.1:8099");
    try {
      const response = await route.fetch({ url });
      await route.fulfill({ response });
    } catch {
      await route.abort();
    }
  });
  const page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${width}] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[${width}] ${e.message}`));
  await page.goto("http://localhost:8090/", { waitUntil: "networkidle" });
  const steps = width > 1000 && process.env.MAP_STEPS;
  if (steps) { await page.waitForTimeout(500); await page.locator("#travel-map").screenshot({ path: `${steps}-0.png` }); }
  if (process.env.TOPIC) await page.fill('input[name="topic"]', process.env.TOPIC);
  await page.click("#search-btn");
  const consents = [];
  for (let i = 0; i < 12; i++) {
    const dialog = page.locator("#consent-dialog[open]");
    try {
      await dialog.waitFor({ timeout: 12000 });
    } catch {
      break;
    }
    if (steps) { await page.waitForTimeout(1300); await page.locator("#travel-map").screenshot({ path: `${steps}-${i + 1}.png` }); }
    const title = await page.textContent("#consent-title");
    consents.push({ title, origin: await page.textContent("#consent-origin"), request: await page.textContent("#consent-request"), warning: await page.isVisible("#consent-warning") });
    if (i === 3 && width > 1000) await page.screenshot({ path: file.replace(/\.png$/, "-consent.png") });
    if (decline.some((d) => title.includes(d))) await page.click("#consent-dialog button[value=skip]");
    else await page.click("#consent-allow");
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => /Done\./.test(document.querySelector("#search-status")?.textContent || ""), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  if (steps) {
    await page.locator("#travel-map").screenshot({ path: `${steps}-end.png` });
    await page.click('.map-views [data-view="all"]');
    await page.waitForTimeout(1300);
    await page.locator("#travel-map").screenshot({ path: `${steps}-all.png` });
    await page.click('.map-views [data-view="route"]');
    await page.waitForTimeout(1300);
  }
  await page.screenshot({ path: file, fullPage: true });
  const summary = await page.evaluate(() => ({
    heading: document.querySelector("#net-h").textContent,
    rows: [...document.querySelectorAll("#dep-body tr")].map((tr) => tr.innerText.replace(/\s+/g, " ").trim()),
    receipt: [...document.querySelectorAll("#receipt-list li")].map((li) => li.innerText.replace(/\s+/g, " ").trim()),
    blocked: document.querySelector("#blocked-list").innerText,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  await context.close();
  return { consents, summary };
}
const desktop = await shoot(1440, out);
const phone = await shoot(390, out.replace(/\.png$/, "-phone.png"));
console.log(JSON.stringify({ desktop, phoneOverflowX: phone.summary.overflowX, errors }, null, 2));
await browser.close();
