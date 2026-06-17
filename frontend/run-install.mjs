import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
try {
  execSync(
    "npm install --save-dev @testing-library/jest-dom @testing-library/react @testing-library/user-event jsdom",
    {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      timeout: 180000,
      cwd: "C:/Users/rease/Desktop/vflowai/frontend",
      stdio: "pipe",
    },
  );
  writeFileSync(
    "C:/Users/rease/Desktop/vflowai/frontend/install-result.txt",
    "SUCCESS",
  );
} catch (e) {
  const lastOut = (e.stdout || "").slice(-500);
  const lastErr = (e.stderr || e.message).slice(-500);
  writeFileSync(
    "C:/Users/rease/Desktop/vflowai/frontend/install-result.txt",
    "FAIL\nSTDOUT:\n" + lastOut + "\nSTDERR:\n" + lastErr,
  );
}
