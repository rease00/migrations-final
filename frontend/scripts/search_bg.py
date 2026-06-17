# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded path from another user's machine.
# Update the `path` variable below to point to your own MainApp.tsx
# before running, or use os.path.expanduser("~") for portability.

import sys

# EDIT THIS: point to your MainApp.tsx file
path = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\frontend\src\app\workspace\MainApp.tsx"

sys.stdout.reconfigure(encoding='utf-8')

try:
    with open(path, "r", encoding="utf-8") as f:
        lines = f.readlines()
        for idx, line in enumerate(lines):
            if "data-studio-v2" in line:
                print(f"Line {idx+1}: {line.strip()}")
                start = max(0, idx - 5)
                end = min(len(lines), idx + 6)
                print("--- Context ---")
                for c_idx in range(start, end):
                    print(f"{c_idx+1}: {lines[c_idx].rstrip()}")
                print("---------------\n")
except Exception as e:
    print("Error:", e)
