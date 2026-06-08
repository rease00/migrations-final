from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    page.goto('http://127.0.0.1:3100/app/login?mode=login&next=%2Fapp%2Fstudio')
    page.wait_for_load_state('networkidle')
    
    # Take screenshot for inspection
    page.screenshot(path='login_page.png', full_page=True)
    print("Page title:", page.title())
    print("URL:", page.url)
    
    # Look for login form elements
    print("\n--- Buttons ---")
    for btn in page.locator('button').all():
        print(f"  Button: '{btn.text_content()}'")
    
    print("\n--- Links ---")
    for link in page.locator('a').all():
        print(f"  Link: '{link.text_content()}' -> {link.get_attribute('href')}")
    
    print("\n--- Inputs ---")
    for inp in page.locator('input').all():
        print(f"  Input: type={inp.get_attribute('type')} placeholder='{inp.get_attribute('placeholder')}' name='{inp.get_attribute('name')}' id='{inp.get_attribute('id')}'")
    
    print("\n--- Labels ---")
    for label in page.locator('label').all():
        print(f"  Label: '{label.text_content()}' for='{label.get_attribute('for')}'")
    
    browser.close()