from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    
    # Go to login page
    page.goto('http://127.0.0.1:3100/app/login?mode=login&next=%2Fapp%2Fstudio')
    page.wait_for_load_state('networkidle')
    
    # Fill in email
    page.fill('#route-login-email', 'test@example.com')
    
    # Fill in password
    page.fill('#auth-password', 'testpassword123')
    
    # Click LOGIN button
    page.click('button:has-text("LOGIN")')
    
    # Wait for navigation or error
    page.wait_for_load_state('networkidle')
    
    # Take screenshot
    page.screenshot(path='after_login.png', full_page=True)
    print("URL after login:", page.url)
    print("Title after login:", page.title())
    
    # Check for error messages
    errors = page.locator('[role="alert"], .error, .text-red, [class*="error"]').all()
    for err in errors:
        print(f"Error: {err.text_content()}")
    
    # Check if we're on studio page
    if '/app/studio' in page.url:
        print("SUCCESS: Logged in and redirected to studio!")
    else:
        print("Still on login page or error occurred")
    
    browser.close()