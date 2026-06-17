const { execSync } = require("child_process");
const fs = require("fs");
try {
  const result = execSync("npx vitest run tests/useUiStore.test.ts 2>&1", {
    encoding: "utf8",
    timeout: 120000,
    cwd: __dirname,
    maxBuffer: 10 * 1024 * 1024,
  });
  fs.writeFileSync("test-result.txt", result);
} catch (e) {
  const output = String(e.stdout || "") + "\n" + String(e.stderr || "");
  fs.writeFileSync("test-result.txt", output);
}
