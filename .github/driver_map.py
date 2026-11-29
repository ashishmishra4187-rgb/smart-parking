"""Check driver guidance at phone and desktop widths with controlled camera updates."""
from playwright.sync_api import sync_playwright, expect


def check_view(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    checkpoint = None
    page.add_init_script("""localStorage.setItem("parking_user", JSON.stringify({name: "Driver", role: "DRIVER"}));
                            localStorage.setItem("parking_token", "visual-test-fixture");""")

    def fixture(route):
        url = route.request.url.split("?")[0]
        if url.endswith("/api/visits"):
            data = [{"id": 1, "lotId": 1, "plate": "DL01QA1234", "bay": "A2",
                     "checkpoint": checkpoint, "parked": False, "paid": False, "rupees": 30}]
        elif url.endswith("/blueprint"):
            data = {"lotName": "Main Campus Lot", "blueprint": None}
        else:
            data = []
        route.fulfill(json=data)

    page.route("**/api/**", fixture)
    page.goto("http://127.0.0.1:8088/visits")

    def expect_route(start):
        expect(page.get_by_role("img", name=f"Driving route from {start} to A2")).to_be_visible(timeout=12000)

    expect_route("Gate 1")
    page.get_by_text("Try a simulated checkpoint").click()
    page.get_by_label("Map position").select_option("C")
    expect_route("C")
    checkpoint = "B"
    expect_route("B")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"Overflow at {width}px"
    page.close()


with sync_playwright() as automation:
    browser = automation.chromium.launch(channel="chrome")
    for width in (390, 1366):
        check_view(browser, width)
    browser.close()
