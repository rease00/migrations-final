import os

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
