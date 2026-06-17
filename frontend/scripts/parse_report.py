# ⚠️ MACHINE-SPECIFIC SCRIPT
# This script contains a hardcoded path from another user's machine.
# Update the `path` variable below to point to your own Playwright report
# before running, or use os.path.expanduser("~") for portability.

import re
import json
import base64
import zipfile
import io
import sys

# EDIT THIS: point to your Playwright HTML report
path = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\tmp_dir\playwright\frontend-smoke\report\index.html"

sys.stdout.reconfigure(encoding='utf-8')

try:
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()
        
    # Search for id="playwrightReportBase64"
    match = re.search(r'<script id="playwrightReportBase64"[^>]*>(.*?)</script>', content, re.DOTALL)
    if match:
        data_uri = match.group(1).strip()
        # The data URI looks like: data:application/zip;base64,UEsDB...
        base64_data = data_uri.split("base64,")[1]
        zip_bytes = base64.b64decode(base64_data)
        
        # Unzip bytes in memory
        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
            # List files
            print("Files in ZIP:", z.namelist())
            # Read report.json
            report_json_str = z.read("report.json").decode("utf-8")
            report_data = json.loads(report_json_str)
            
        print("=== Playwright base64 report parsed successfully ===")
        stats = report_data.get("stats", {})
        print(f"Stats: Expected={stats.get('expected')}, Unexpected={stats.get('unexpected')}, Flaky={stats.get('flaky')}, Skipped={stats.get('skipped')}")
        
        for file in report_data.get("files", []):
            file_name = file.get("file")
            for spec in file.get("specs", []):
                spec_title = spec.get("title")
                for test in spec.get("tests", []):
                    for result in test.get("results", []):
                        status = result.get("status")
                        if status == "unexpected" or status == "failed":
                            print(f"\n[FAILED] {file_name} -> {spec_title}")
                            errors_list = result.get("errors", [])
                            for idx, err in enumerate(errors_list):
                                # Strip ANSI color escape sequences
                                clean_err = re.sub(r'\x1b\[[0-9;]*m', '', err)
                                print(f"  Error {idx+1}: {clean_err.strip()[:2000]}")
    else:
        print("Could not find playwrightReportBase64 in HTML.")
except Exception as e:
    print("Error:", e)
