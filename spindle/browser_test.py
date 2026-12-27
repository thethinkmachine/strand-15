"""Optional Chromium integration test. Run with Playwright installed."""

import os
import shutil
from pathlib import Path
from urllib.parse import urlparse

SITE = Path(__file__).resolve().parents[1] / "site"
ORIGIN = "http://localhost:8177/"


def wait(page):
    page.wait_for_function('document.getElementById("state").textContent.endsWith("Ready") && ready && !input.length', timeout=90000)


def command(page, text):
    page.fill("#entry", text)
    page.click("#send button")
    wait(page)
    return page.inner_text("#console")


def run(browser):
    context = browser.new_context()
    errors = []
    files = {ORIGIN + p.name: p for p in SITE.iterdir() if p.is_file()}

    def serve(route):
        path = files.get(urlparse(route.request.url)._replace(fragment="").geturl())
        if path:
            route.fulfill(path=path)
        else:
            route.abort()

    context.route("**/*", serve)
    left, right = context.new_page(), context.new_page()
    for tab in (left, right):
        tab.on("pageerror", lambda exc: errors.append(str(exc)))
        tab.goto(ORIGIN + "spindle.html#ux")
        wait(tab)
        tab.click("#scratch")
        wait(tab)
        tab.get_by_text("Virtual cable", exact=True).click()
        tab.check("#cable")

    command(left, "chat hello")
    right.wait_for_function("events.includes(261)")
    assert "hello" in command(right, "inbox")
    command(left, "write m before")
    point = left.locator("#position").input_value()
    command(left, "write m after")
    assert "after" in command(left, "cat m").split("cat m")[-1]
    left.get_by_text("Session timeline", exact=True).click()
    left.locator("#position").fill(point)
    left.click("#rewind")
    wait(left)
    assert "before" in command(left, "cat m").split("cat m")[-1]
    left.click("#tm")
    wait(left)
    assert "before" in command(left, "cat m").split("cat m")[-1]
    assert int(left.inner_text("#steps").replace(",", "")) > 1_000_000
    left.click("#fast")
    wait(left)
    left.click("#labkit summary")
    left.click("#make")
    wait(left)
    assert "Verified" in left.inner_text("#result")
    left.click("#install")
    wait(left)
    assert "42" in command(left, "calc 6 * 7")
    left.get_by_text("Computer inside a computer", exact=True).click()
    left.click("#guest")
    wait(left)
    assert "Guest" in left.inner_text("#state")
    assert "42" in command(left, "calc 6 * 7")
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        executable = os.getenv("CHROMIUM") or shutil.which("chromium")
        app = playwright.chromium.launch(executable_path=executable)
        run(app)
        app.close()
        print("Cable, replay, tape remount, reassembly and guest passed")
