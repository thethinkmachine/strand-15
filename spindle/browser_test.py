"""Optional Chromium integration test. Run with Playwright installed."""

import os
import shutil
from pathlib import Path
from urllib.parse import urlparse

SITE = Path(__file__).resolve().parents[1] / "site"
ORIGIN = "http://localhost:8177/"


def wait(page):
    page.wait_for_function('document.getElementById("os-state").textContent.endsWith("Ready")', timeout=90000)


def command(page, text):
    page.fill("#os-entry", text)
    page.click("#os-send button")
    wait(page)
    return page.inner_text("#os-console")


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
        tab.goto(ORIGIN + "index.html#os")
        wait(tab)
        assert int(tab.inner_text("#os-steps").replace(",", "")) > 1_000_000
        tab.locator("#os details").last.evaluate("d => d.open = true")
        if tab == left:
            tab.click("#os-try-windows")
            wait(tab)
            assert "temporary tape" in tab.text_content("#os-storage")
            assert int(tab.text_content("#os-eventnum")) > 100
            desktop = tab.locator("#os-display")
            picture = desktop.evaluate("canvas => canvas.toDataURL()")
            tab.click("#os-rewind")
            wait(tab)
            assert desktop.evaluate("canvas => canvas.toDataURL()") == picture
        tab.click("#os-scratch")
        wait(tab)
        tab.check("#os-cable")
        tab.locator("#os-bezel").scroll_into_view_if_needed()  # the machine sleeps when its screen is far away

    seen = right.inner_text("#os-eventnum")
    command(left, "chat hello")
    right.wait_for_function("n => document.getElementById('os-eventnum').textContent !== n", arg=seen)
    assert "hello" in command(right, "inbox")
    command(left, "write m before")
    point = left.locator("#os-position").input_value()
    command(left, "write m after")
    assert "after" in command(left, "cat m").split("cat m")[-1]
    left.locator("#os-position").fill(point)
    left.click("#os-rewind")
    wait(left)
    assert "before" in command(left, "cat m").split("cat m")[-1]
    left.select_option("#os-engine", "fast")
    wait(left)
    assert "before" in command(left, "cat m").split("cat m")[-1]
    left.click("#os-build-pulse")
    wait(left)
    canvas = left.locator("#os-display")
    assert canvas.is_visible()
    canvas.click()
    wait(left)
    picture = canvas.evaluate("c => c.toDataURL()")
    left.click("#os-mark")
    with left.expect_download() as result:
        left.click("#os-save-session")
    left.click("#os-scratch")
    wait(left)
    left.click("#os-return")
    wait(left)
    assert canvas.evaluate("c => c.toDataURL()") == picture
    right.select_option("#os-engine", "fast")
    wait(right)
    right.set_input_files("#os-session-file", result.value.path())
    right.wait_for_function('document.querySelector("#os-eventnum").textContent>200')
    wait(right)
    assert right.locator("#os-display").evaluate("c => c.toDataURL()") == picture
    assert not right.is_checked("#os-cable")
    right.set_input_files("#os-session-file", {"name": "bad.json", "mimeType": "application/json", "buffer": b"{}"})
    right.wait_for_function('document.querySelector("#os-feedback").textContent.includes("Choose a recording")')
    assert right.locator("#os-display").evaluate("c => c.toDataURL()") == picture
    left.click("#os-make")
    wait(left)
    assert "match" in left.inner_text("#os-result")
    left.click("#os-install")
    wait(left)
    left.click("#os-shell")
    wait(left)
    assert "42" in command(left, "calc 6 * 7")
    left.click("#os-guest")
    wait(left)
    assert "Inner machine" in left.inner_text("#os-state")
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
        print("Cable, replay, Pulse, bookmark, session transfer, invalid session, tape remount, reassembly and guest passed")
