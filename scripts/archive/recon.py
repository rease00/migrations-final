from playwright.sync_api import sync_playwright
import sys

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        
        def track_page(page, name):
            errors = []
            logs = []
            page.on("console", lambda msg: logs.append(f"[{msg.type}] {msg.text}"))
            page.on("pageerror", lambda err: errors.append(err.message))
            return errors, logs

        routes = ["http://localhost:3100/", "http://localhost:3100/app/login", "http://localhost:3100/billing"]
        
        for url in routes:
            print(f"\n--- Testing {url} ---")
            errors, logs = track_page(page, url)
            try:
                page.goto(url, wait_until="networkidle")
                print(f"Page {url} loaded.")
                
                print(f"Total console logs: {len(logs)}")
                for log in logs:
                    if "hydration" in log.lower() or "did not match" in log.lower() or "warning" in log.lower():
                        print(f"  LOG: {log}")
                
                if errors:
                    print(f"HIGH: {len(errors)} Page errors detected!")
                    for err in errors:
                        print(f"  ERR: {err}")
                
                filename = url.replace("http://localhost:3100/", "root").replace("/", "_") + ".png"
                page.screenshot(path=filename)
                print(f"Screenshot saved to {filename}")
                
            except Exception as e:
                print(f"FAILED to load {url}: {e}")
            
            # Clear listeners for next route
            page.remove_listener("console", page.listeners("console")[0])
            page.remove_listener("pageerror", page.listeners("pageerror")[0])

        browser.close()

if __name__ == "__main__":
    run()
