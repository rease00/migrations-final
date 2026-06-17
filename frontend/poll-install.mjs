import { existsSync, readFileSync } from "node:fs";

const DONE = "C:/Users/rease/Desktop/vflowai/frontend/install-done.txt";

let attempts = 0;
const interval = setInterval(() => {
  attempts++;
  if (existsSync(DONE)) {
    const content = readFileSync(DONE, "utf8");
    console.log("RESULT:", content);
    clearInterval(interval);
    process.exit(0);
  }
  if (attempts > 120) {
    console.log("TIMEOUT after 10 minutes");
    clearInterval(interval);
    process.exit(1);
  }
}, 5000);
