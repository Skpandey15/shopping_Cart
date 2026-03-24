from playwright.sync_api import sync_playwright

html_path = "D:/shopping_Cart/architecture.html"
out_path  = "D:/shopping_Cart/architecture.png"

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1140, "height": 960})
    page.goto("file:///" + html_path)
    page.wait_for_timeout(2000)   # let SVG animations render
    page.screenshot(path=out_path, full_page=True)
    browser.close()

print("Saved to", out_path)
