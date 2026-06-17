# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded directory path from another user's machine.
# Update the `search_dir` variable below to point to your own frontend source
# before running, or use os.path.expanduser("~") for portability.

import os

# EDIT THIS: point to your frontend source directory
search_dir = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\frontend"
target = "/library"

for root, dirs, files in os.walk(search_dir):
    for file in files:
        if file.endswith((".ts", ".tsx")):
            path = os.path.join(root, file)
            try:
                with open(path, "r", encoding="utf-8") as f:
                    content = f.read()
                    if target in content:
                        print(f"Found {target} in {path}")
            except Exception as e:
                pass
