# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded path from another user's machine.
# Update the `path` variable below to point to your own Playwright report
# before running. The path can also use os.path.expanduser("~") for portability.

import re

# EDIT THIS: point to your Playwright HTML report
path = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\tmp_dir\playwright\frontend-smoke\report\index.html"

try:
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()
        
    for match in re.finditer(r"<script.*?>", content):
        start = match.start()
        end = content.find("</script>", start)
        tag = content[start:match.end()]
        body = content[match.end():end]
        print(f"Script Tag: {tag}")
        print(f"Body snippet: {body[:300].strip()}\n")
except Exception as e:
    print("Error:", e)
