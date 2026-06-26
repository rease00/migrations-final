const { spawn } = require("child_process");
const fs = require("fs");

const logFile = "C:/Users/rease/Desktop/vflowai/frontend/install-done.txt";

try { fs.unlinkSync(logFile); } catch {}

const child = spawn(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["install", "--save-dev", "@testing-library/jest-dom", "@testing-library/react", "@testing-library/user-event", "jsdom"],
  {
    cwd: "C:\\Users\\rease\\Desktop\\vflowai\\frontend",
    stdio: "ignore",
    detached: true,
    shell: true,
  }
);

child.unref();
child.on("close", (code) => {
  fs.writeFileSync(logFile, "EXIT:" + code);
  process.exit(0);
});

// Parent exits immediately, child keeps running
process.exit(0);
