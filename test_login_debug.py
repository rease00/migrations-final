from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    
    # Capture network responses for auth
    def handle_response(response):
        if 'auth' in response.url.lower() or 'login' in response.url.lower() or 'signin' in response.url.lower() or 'session' in response.url.lower():
            print(f"NETWORK: {response.url} - {response.status} - {response.request.method}")
    page.on("response", handle_response)
    
    # Go to login page
    page.goto('http://127.0.0.1:3100/app/login?mode=login&next=%2Fapp%2Fstudio')
    page.wait_for_load_state('networkidle')
    
    # Fill in email
    page.fill('#route-login-email', 'test@example.com')
    
    # Fill in password
    page.fill('#auth-password', 'testpassword123')
    
    # Click LOGIN button and wait for response
    page.click('button:has-text("LOGIN")')
    
    # Wait for network to settle
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(3000)
    
    # Take screenshot
    page.screenshot(path='after_login_debug.png', full_page=True)
    print("\nURL after login:", page.url)
    print("Title after login:", page.title())
    
    # Check for error messages by looking at specific elements
    error_elements = page.locator('[class*="error" i], [class*="alert" i], [role="alert"]').all()
    for el in error_elements:
        text = el.text_content()
        if text.strip():
            print(f"Error element: {text}")
    
    # Check toast notifications
    toasts = page.locator('[class*="toast" i], [class*="notification" i]').all()
    for toast in toasts:
        text = toast.text_content()
        if text.strip():
            print(f"Toast: {text}")
    
    browser.close()