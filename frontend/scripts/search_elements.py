import os

search_dir = r"c:\Users\1wasi\OneDrive\Desktop\vflow-ready-backup\pre-migration\frontend"
target = "LibraryPage"

for root, dirs, files in os.walk(search_dir):
    for file in files:
        if "LibraryPage" in file or file == "LibraryPage.tsx":
            print(f"Found LibraryPage file: {os.path.join(root, file)}")
