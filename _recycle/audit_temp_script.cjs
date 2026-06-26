const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Runtime.enable");
  await client.send("Console.enable");
  const requests = [];
  client.on("Network.requestWillBeSent", params => {
    requests.push({ url: params.request.url, method: params.request.method, type: params.type, timestamp: params.timestamp });
  });
  client.on("Network.responseReceived", params => {
    const r = requests.find(r2 => r2.url === params.request.url);
    if (r) { r.status = params.response.status; r.size = params.response.encodedDataLength; r.mimeType = params.response.mimeType; }
  });
  const consoleMsgs = [];
  client.on("Console.messageAdded", params => {
    consoleMsgs.push({ type: params.message.type, text: params.message.text, url: params.message.url, line: params.message.line });
  });
  await page.goto("http://127.0.0.1:3101/", { waitUntil: "networkidle", timeout: 30000 });
  await new Promise(r => setTimeout(r, 2000));
  const timing = await page.evaluate(() => JSON.stringify(window.performance.timing.toJSON()));
  const nav = await page.evaluate(() => JSON.stringify(window.performance.navigation.toJSON()));
  let mem = null;
  try { mem = await page.evaluate(() => JSON.stringify(window.performance.memory ? { usedJSHeapSize: window.performance.memory.usedJSHeapSize, totalJSHeapSize: window.performance.memory.totalJSHeapSize } : null)); } catch(e) {}
  console.log("=== PAGE INFO ===");
  console.log("Title:", await page.title());
  console.log("URL:", page.url());
  console.log("=== TIMING ===");
  console.log(timing);
  console.log("=== NAVIGATION ===");
  console.log(nav);
  console.log("=== MEMORY ===");
  console.log(mem);
  console.log("=== REQUESTS ===");
  requests.forEach(r => console.log(JSON.stringify(r)));
  console.log("=== CONSOLE ===");
  consoleMsgs.forEach(m => console.log(JSON.stringify(m)));
  await browser.close();
  console.log("DONE");
})();