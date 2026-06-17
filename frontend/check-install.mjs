import { readFileSync } from "node:fs";

function check() {
  try {
    const content = readFileSync(
      "C:/Users/rease/Desktop/vflowai/frontend/install-status.txt",
      "utf8"
    );
    console.log("RESULT:", content);
    process.exit(0);
  } catch {
    console.log("STILL RUNNING");
    setTimeout(check, 5000);
  }
}

check();
