from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    
    # Capture all network requests
    def handle_request(request):
        if request.method == 'POST':
            print(f"REQUEST: {request.method} {request.url}")
            print(f"  Headers: {request.headers}")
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
    
    # Click SIGN UP button to see if we need to create an account first
    page.click('button:has-text("SIGN UP")')
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(1000)
    
    print("\n--- After clicking SIGN UP ---")
    print("URL:", page.url)
    
    # Check inputs on signup page
    print("\n--- Inputs on signup ---")
    for inp in page.locator('input').all():
        print(f"  Input: type={inp.get_attribute('type')} placeholder='{inp.get_attribute('placeholder')}' id='{inp.get_attribute('id')}'")
    
    # Try to fill signup form
    email_input = page.locator('input[type="email"]').first
    if email_input.count() > 0:
        email_input.fill('test_signup@example.com')
    
    password_input = page.locator('input[type="password"]').first
    if password_input.count() > 0:
        password_input.fill('testpassword123')
    
    # Look for submit button
    page.click('button:has-text("SIGN UP"), button:has-text("Sign up"), button:has-text("Create account")')
    page.wait_for_load_state('networkidle')
    page.wait_for_timeout(2000)
    
    print("\n--- After signup attempt ---")
    print("URL:", page.url)
    
    browser.close()