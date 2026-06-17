import { existsSync, readFileSync, writeFileSync } from "node:fs";

const DONE = "C:/Users/rease/Desktop/vflowai/frontend/install-done.txt";
const RESULT = "C:/Users/rease/Desktop/vflowai/frontend/install-result.txt";

let attempts = 0;
const interval = setInterval(() => {
  attempts++;
  if (existsSync(DONE)) {
    const content = readFileSync(DONE, "utf8");
    writeFileSync(RESULT, "DONE: " + content);
    clearInterval(interval);
    process.exit(0);
  }
  if (attempts > 120) {
    writeFileSync(RESULT, "TIMEOUT");
    clearInterval(interval);
    process.exit(1);
  }
}, 5000);
