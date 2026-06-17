# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded path from another user's machine.
# Update the `path` variable below to point to your own task log file
# before running, or use os.path.expanduser("~") for portability.

import sys

# EDIT THIS: point to your task log file
path = r"C:\Users\1wasi\.gemini\antigravity\brain\ee564649-80ea-46a4-80c7-d99dd538d0a1\.system_generated\tasks\task-1023.log"

sys.stdout.reconfigure(encoding='utf-8')

try:
    with open(path, "r", encoding="utf-8") as f:
        lines = f.readlines()
        
        # print any lines containing spec.ts or fail or error
        for idx, line in enumerate(lines):
            if "fail" in line.lower() or "error" in line.lower() or "timeout" in line.lower():
                if "spec.ts" in line or "global" in line or "smoke" in line:
                    print(f"Line {idx+1}: {line.strip()}")
except Exception as e:
    print("Error:", e)
