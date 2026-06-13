from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    
    # Capture console logs
    page.on("console", lambda msg: print(f"CONSOLE [{msg.type}]: {msg.text}"))
    
    # Capture network responses
    def handle_response(response):
        if 'auth' in response.url or 'login' in response.url or 'sign' in response.url:
            print(f"NETWORK: {response.url} - {response.status}")
    page.on("response", handle_response)
    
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
    page.wait_for_timeout(2000)
    
    # Take screenshot
    page.screenshot(path='after_login_detailed.png', full_page=True)
    print("\nURL after login:", page.url)
    print("Title after login:", page.title())
    
    # Check for error messages
    print("\n--- All text on page ---")
    body_text = page.locator('body').text_content()
    print(body_text[:3000])
    
    browser.close()