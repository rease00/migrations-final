import os
import time
from playwright.sync_api import sync_playwright

def run_studio_v2_test():
    with sync_playwright() as p:
        print("[Antigravity] Launching headed Chrome to inspect Studio V2...")
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()

        console_logs = []
        errors = []

                console_logs = []
                def safe_append_console(msg):
                    try:
                        text = msg.text.encode('ascii', 'ignore').decode('ascii')
                        console_logs.append(f"{msg.type}: {text}")
                    except Exception:
                        pass
                page.on("console", safe_append_console)

                def safe_print_error(err):
                    try:
                        text = str(err).encode('ascii', 'ignore').decode('ascii')
                        print(f"Browser error: {text}")
                    except Exception:
                        pass
                page.on("pageerror", safe_print_error)

        print("[Antigravity] Going to login page...")
        page.goto('http://localhost:3000/app/login?mode=login')
        time.sleep(3)

        # Look for email input
        email_input = page.locator('input#auth-email').first
        password_input = page.locator('input#auth-password').first

        admin_password = os.environ.get('ADMIN_PASSWORD')
        if not admin_password:
            raise RuntimeError('ADMIN_PASSWORD environment variable must be set')
        if email_input.is_visible() and password_input.is_visible():
            print("[Antigravity] Signing in as admin1@vflowai.com (Playwright admin, triggers V2)...")
            email_input.fill(os.environ.get('ADMIN_EMAIL', 'admin1@vflowai.com'))
            password_input.fill(admin_password)
            submit_btn = page.locator('button[type="submit"]').first
            submit_btn.click()
            time.sleep(6)

        print(f"[Antigravity] Authenticated URL: {page.url}")

        print("[Antigravity] Navigating explicitly to studio...")
        page.goto('http://localhost:3000/app/studio')
        time.sleep(8)

        print(f"[Antigravity] Final URL: {page.url}")

        # Take a screenshot to see what's on the screen
        page.screenshot(path="studio_v2_inspect.png")
        print("[Antigravity] Saved inspect screenshot as studio_v2_inspect.png")

        # Print logs and errors
        print("
--- Console Logs ---")
        for log in console_logs:
            print(log)

        print("
--- Page Errors ---")
        for err in errors:
            print(err)

        browser.close()

if __name__ == "__main__":
    run_studio_v2_test()
