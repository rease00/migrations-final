import os
import time

from playwright.sync_api import sync_playwright


def run_html_test():
    with sync_playwright() as p:
        print("[Antigravity] Launching headed Chrome to inspect HTML of Studio V2...")
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()

        page.goto("http://localhost:3000/app/login?mode=login")
        time.sleep(3)

        email_input = page.locator("input#auth-email").first
        password_input = page.locator("input#auth-password").first

        admin_password = os.environ.get("ADMIN_PASSWORD")
        if not admin_password:
            raise RuntimeError("ADMIN_PASSWORD environment variable must be set")
        if email_input.is_visible() and password_input.is_visible():
            email_input.fill(os.environ.get("ADMIN_EMAIL", "admin1@vflowai.com"))
            password_input.fill(admin_password)
            page.locator('button[type="submit"]').first.click()
            time.sleep(6)

        page.goto("http://localhost:3000/app/studio")
        time.sleep(6)

        content = page.content()
        print(f"[HTML Test] Length of HTML content: {len(content)}")
        print(f"[HTML Test] Contains 'vf-studio-grid': {'vf-studio-grid' in content}")
        print(f"[HTML Test] Contains 'data-studio-v2': {'data-studio-v2' in content}")

        # Print first 2000 chars of body or specific elements
        body_html = page.evaluate("() => document.body.innerHTML")
        print("\n--- Body HTML (first 2000 chars) ---")
        print(body_html[:2000])

        browser.close()


if __name__ == "__main__":
    run_html_test()
