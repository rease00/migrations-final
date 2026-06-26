import { spawn } from "node:child_process";
import { openSync, appendFileSync } from "node:fs";

const logFile = "C:/Users/rease/Desktop/vflowai/frontend/install-log.txt";
const fd = openSync(logFile, "w");

const child = spawn("npm", ["install"], {
  cwd: "C:/Users/rease/Desktop/vflowai/frontend",
  stdio: ["ignore", fd, fd],
  shell: true,
});

child.on("close", (code) => {
  appendFileSync(logFile, "\nEXIT:" + code);
});
