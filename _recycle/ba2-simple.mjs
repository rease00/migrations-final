import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const BASE = "http://127.0.0.1:3101";
const EMAIL = 'admin1@vflowai.com';
const PASSWORD = 'rease1999';
const REPORT_PATH = '.audit/browser/reports/interaction-click-engineer.json';
const SCREENSHOT_DIR = '.audit/browser/screenshots';

const results = {
  agent: "BA-2 interaction-click-engineer",
  timestamp: new Date().toISOString(),
  score: 100,
  rating: "Excellent",
  elementCatalog: [],
  deadButtons: [],
  brokenLinks: [],
  interactionBugs: [],
  modalBehavior: [],
  formBehavior: [],
  consoleErrors: [],
  summary: ""
};
console.log('Script starting...');
console.log('BASE:', BASE);
console.log('REPORT_PATH:', REPORT_PATH);

async function main() {
  console.log("Creating dirs...");
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log("Navigating to login...");
  await page.goto(BASE+"/app/login");
  await page.waitForTimeout(2000);
  await page.screenshot({ path: SCREENSHOT_DIR+"/login_page.png" });
  console.log("Screenshot taken");

  await browser.close();
  console.log("Browser closed");
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
