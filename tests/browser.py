from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import sys
import wave

with sync_playwright() as p, TemporaryDirectory() as tmp:
    browser = p.chromium.launch(channel="chrome")
    for w in (1440, 1024, 820, 768, 390, 320):
        page = browser.new_page(
            viewport={"width": w, "height": 900}, reduced_motion="reduce"
        )
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "request",
            lambda r: errors.append(r.url) if r.url.startswith("http") else None,
        )
        page.goto(Path("index.html").resolve().as_uri())
        page.wait_for_selector("#save:enabled", timeout=5000)
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth") <= w
        assert "420 ms" in page.inner_text("#numbers")
        if "--shots" in sys.argv:
            page.screenshot(path=f"/tmp/tw{w}.png", full_page=True)
        page.click("#after")
        page.click("#cut")
        assert "00:24" in page.inner_text("#time")
        page.click("#play")
        page.wait_for_timeout(175)
        page.click("#play")
        assert page.inner_text("#time") != "00:24.00"
        if w == 1440:
            with page.expect_download() as download:
                page.click("#save")
            file = Path(tmp) / "out.wav"
            download.value.save_as(file)
            with wave.open(str(file)) as f:
                assert f.getnframes() == 48 * 24000
            page.click("#open")
            for selector in ("#a", "#b"):
                page.set_input_files(selector, file)
            page.click("#run")
            page.wait_for_selector("#dialog", state="hidden", timeout=6000)
            assert "0 ms" in page.inner_text("#numbers")
            page.click("#reset")
            page.locator("#mode", has_text="Synthetic demo").wait_for(state="attached")
        assert not errors, errors
        print(w, "OK")
        page.close()
    browser.close()
