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
    page.fill('input[placeholder="Name"]', 'Test User')
    page.fill('#route-login-email', 'test_signup_full@example.com')
    page.fill('#auth-password', 'testpassword123')
    page.fill('input[type="password"]:not(#auth-password)', 'testpassword123')
    
    # Use JavaScript to check the checkbox
    page.evaluate("""() => {
        const checkbox = document.querySelector('input[type="checkbox"]');
        if (checkbox) {
            checkbox.checked = true;
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }""")
    
    # List all buttons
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