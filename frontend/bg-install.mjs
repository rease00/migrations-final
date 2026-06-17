import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const resultPath = "C:/Users/rease/Desktop/vflowai/frontend/install-status.txt";

writeFileSync(resultPath, "running");

try {
  execSync(
    "npm install --save-dev @testing-library/jest-dom @testing-library/react @testing-library/user-event jsdom",
    {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      timeout: 180000,
      cwd: "C:/Users/rease/Desktop/vflowai/frontend",
      stdio: "pipe",
    }
  );
  writeFileSync(resultPath, "SUCCESS");
} catch (e) {
  writeFileSync(
    resultPath,
    "FAIL: " + (e.stderr || e.stdout || e.message).slice(0, 500)
  );
}
