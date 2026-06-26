#!/usr/bin/env python3
"""Print summary of dead-code-report.json in a readable format."""
import json
from collections import Counter

with open(r'C:\Users\rease\Desktop\vflowai\frontend\dead-code-report.json') as f:
    d = json.load(f)

# Summary
s = d['summary']
print("=" * 70)
print("DEAD CODE REPORT: src/services/ + src/shared/")
print("=" * 70)
print(f"  Files scanned:       {s['filesScanned']}")
print(f"  Total exports:       {s['totalExports']}")
print(f"  Alive exports:       {s['aliveExports']}")
print(f"  DEAD exports:        {s['deadExports']}")
print(f"  DEAD files:          {s['deadFiles']}")
print()

# Group by directory
dirs = Counter()
for x in d['deadExports']:
    p = x['file']
    if '/' in p:
        parts = p.split('/')
        dirs.update([f"{parts[0]}/.../{parts[-2]}" if len(parts) > 2 else '/'.join(parts[:-1])])
    else:
        dirs.update(['(root)'])

print("DEAD EXPORTS BY DIRECTORY:")
for k, v in dirs.most_common():
    print(f"  {k}: {v}")

print()
print("DEAD FILES:")
for x in d['deadFiles']:
    print(f"  - {x['file']}: {x['reason']}")

print()
print("TOP 10 MOST DEAD FILES (by export count):")
file_counts = Counter(x['file'] for x in d['deadExports'])
for fname, cnt in file_counts.most_common(10):
    print(f"  {fname}: {cnt} dead exports")

print()
# Count by type
types = Counter(x['type'] for x in d['deadExports'])
print("DEAD EXPORTS BY TYPE:")
for k, v in types.most_common():
    print(f"  {k}: {v}")
