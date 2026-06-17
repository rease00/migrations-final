# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded directory path from another user's machine.
# Update the `search_dir` variable below to point to your own frontend source
# before running, or use os.path.expanduser("~") for portability.

import os

# EDIT THIS: point to your frontend source directory
search_dir = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\frontend"
target = "LibraryPage"

for root, dirs, files in os.walk(search_dir):
    for file in files:
        if "LibraryPage" in file or file == "LibraryPage.tsx":
            print(f"Found LibraryPage file: {os.path.join(root, file)}")
