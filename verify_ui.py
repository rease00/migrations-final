from playwright.sync_api import sync_playwright
import time
import os

def run():
    with sync_playwright() as p:
        # Launch browser in headed mode as per GEMINI.md
        browser = p.chromium.launch(headless=False)
        context = browser.new_context(viewport={'width': 1280, 'height': 800})
        page = context.new_page()

        print("Navigating to Library...")
        try:
            page.goto('http://127.0.0.1:5173/app/library', timeout=60000)
            page.wait_for_load_state('networkidle')
            
            # Wait for books to load
            print("Waiting for books to appear...")
            # We removed the language filter, so books should appear.
            # They are in a grid with BookCard components.
            # BookCard uses <h3> for title.
            page.wait_for_selector('h3', timeout=30000)
            
            print("Verifying Header elements...")
            # 1. Back button (ArrowLeft icon is a lucide-react component, likely an <svg>)
            back_button = page.locator('button[title="Back"]')
            if back_button.is_visible():
                print("✅ Back button found.")
            else:
                print("❌ Back button NOT found.")

            # 2. Tabs: All Books, Favorites, Writing, Account
            tabs = ["All Books", "Favorites", "Writing", "Account"]
            for tab in tabs:
                tab_locator = page.locator(f'button:has-text("{tab}")')
                if tab_locator.is_visible():
                    print(f"✅ Tab '{tab}' found.")
                else:
                    print(f"❌ Tab '{tab}' NOT found.")

            # 3. Check for redundant "LIBRARY" text
            library_text = page.locator('h1:has-text("Library")')
            if library_text.count() == 0:
                print("✅ Redundant 'LIBRARY' text removed.")
            else:
                # Let's check if it's the specific one we removed or if it's still there
                print(f"⚠️ Found {library_text.count()} instance(s) of 'Library' text. Need to check if it's the one we meant to remove.")

            # 4. Verify books are showing
            book_cards = page.locator('h3').count()
            if book_cards > 0:
                print(f"✅ {book_cards} books found in the library.")
            else:
                print("❌ No books found in the library.")

            # 5. Switch to Account tab and check for duplicate header
            print("Switching to Account tab...")
            page.locator('button:has-text("Account")').click()
            page.wait_for_timeout(1000) # Wait for animation/render
            
            # AccountShell header has "Account Center"
            account_center_header = page.locator('h1:has-text("Account Center")')
            if account_center_header.count() == 0:
                print("✅ Duplicate 'Account Center' header hidden in embedded mode.")
            else:
                print("❌ Duplicate 'Account Center' header still visible!")

            # Take a screenshot for verification
            page.screenshot(path='verification_library.png')
            print("Screenshot saved to verification_library.png")

        except Exception as e:
            print(f"An error occurred: {e}")
            page.screenshot(path='error_screenshot.png')

        finally:
            time.sleep(5) # Let the user see the browser for a bit
            browser.close()

if __name__ == "__main__":
    run()
