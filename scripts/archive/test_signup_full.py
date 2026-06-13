from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    
    # Capture all network requests
    def handle_request(request):
        if request.method == 'POST':
            print(f"REQUEST: {request.method} {request.url}")
            try:
                print(f"  Body: {request.post_data}")
            except:
                pass
    
    def handle_response(response):
        if response.request.method == 'POST':
            print(f"RESPONSE: {response.url} - {response.status}")
            try:
                print(f"  Body: {response.text()}")
            except:
                pass
    
    page.on("request", handle_request)
    page.on("response", handle_response)
    
    # Go to login page
    page.goto('http://127.0.0.1:3100/app/login?mode=login&next=%2Fapp%2Fstudio')
    page.wait_for_load_state('networkidle')
    
    # Click SIGN UP button
    page.click('button:has-text("SIGN UP")')
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(1000)
    
    # Fill out signup form
    # Name field
    page.fill('input[placeholder="Name"]', 'Test User')
    
    # Email field
    page.fill('#route-login-email', 'test_signup_full@example.com')
    
    # Password field
    page.fill('#auth-password', 'testpassword123')
    
    # Confirm password (the second password field)
    page.fill('input[type="password"]:not(#auth-password)', 'testpassword123')
    
    # Check the checkbox (terms) - use force click since it might be styled
    page.locator('input[type="checkbox"]').click(force=True)
    
    # Click the submit button - should be "Sign Up" or similar
    buttons = page.locator('button').all()
    for btn in buttons:
        text = btn.text_content()
        print(f"Button: '{text}'")
    
    # Click the signup submit button
    page.click('button:has-text("Sign up"), button:has-text("Create account"), button:has-text("Register")')
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(3000)
    
    print("\n--- After signup attempt ---")
    print("URL:", page.url)
    
    # Check for errors
    error_elements = page.locator('[class*="error" i], [class*="alert" i], [role="alert"]').all()
    for el in error_elements:
        text = el.text_content()
        if text.strip():
            print(f"Error: {text}")
    
    browser.close()