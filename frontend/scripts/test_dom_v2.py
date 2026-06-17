import os
import time

from playwright.sync_api import sync_playwright


def run_dom_v2_test():
    with sync_playwright() as p:
        print("[Antigravity] Launching headed Chrome to inspect DOM of Studio V2...")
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

        # Check if vf-studio-grid is present
        elements = page.locator(".vf-studio-grid")
        count = elements.count()
        print(f"[DOM Test] Found {count} elements matching '.vf-studio-grid'")

        for i in range(count):
            el = elements.nth(i)
            tag_name = el.evaluate("node => node.tagName")
            class_name = el.evaluate("node => node.className")
            visible = el.is_visible()
            print(
                f"  Element {i}: Tag={tag_name}, Class='{class_name}', Visible={visible}"
            )

        browser.close()


if __name__ == "__main__":
    run_dom_v2_test()
