"""Record the ValorAiAgent++ demo segments with Playwright.

Each segment is a separate browser context so the clip can be cut to the
narration length without a visible page reload. Run against the production
server on http://localhost:3000.
"""

from pathlib import Path
import time

from playwright.sync_api import Page, sync_playwright

BASE = "http://localhost:3000"
OUT = Path("/home/ubuntu/valoraiplus-contextcon/video/raw")
OUT.mkdir(parents=True, exist_ok=True)

SEGMENTS = [
    ("seg01_intro", 26.0),
    ("seg02_home", 30.0),
    ("seg03_decision", 31.2),
    ("seg04_trace", 29.0),
    ("seg05_verify", 27.8),
    ("seg06_tamper", 24.5),
    ("seg07_benchmark", 36.4),
]


def smooth_scroll(page: Page, target_y: int, duration_ms: int = 1500) -> None:
    page.evaluate(
        """([target, dur]) => {
            const start = window.scrollY;
            const t0 = performance.now();
            const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            const step = (t) => {
                const k = Math.min(1, (t - t0) / dur);
                window.scrollTo(0, start + (target - start) * ease(k));
                if (k < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        }""",
        [target_y, duration_ms],
    )
    page.wait_for_timeout(duration_ms + 100)


def element_y(page: Page, selector: str, offset: int = -70) -> int:
    box = page.locator(selector).first.bounding_box()
    if box is None:
        raise RuntimeError(f"No bounding box for {selector}")
    return int(page.evaluate("window.scrollY") + box["y"] + offset)


def fill_until(page: Page, started: float, duration: float) -> None:
    remaining = duration - (time.monotonic() - started)
    if remaining > 0:
        page.wait_for_timeout(int(remaining * 1000))


def record_segment(browser, name: str, duration: float) -> None:
    context = browser.new_context(
        viewport={"width": 1600, "height": 900},
        device_scale_factor=1,
        record_video_dir=str(OUT),
        record_video_size={"width": 1600, "height": 900},
    )
    page = context.new_page()
    started = time.monotonic()
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(700)

    if name == "seg01_intro":
        fill_until(page, started, duration)

    elif name == "seg02_home":
        page.wait_for_timeout(1500)
        smooth_scroll(page, element_y(page, "#judge-test", -40), 5000)
        page.wait_for_timeout(5000)
        smooth_scroll(page, element_y(page, "#decisions", -60), 4000)
        page.wait_for_timeout(4500)
        fill_until(page, started, duration)

    elif name == "seg03_decision":
        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
        page.wait_for_timeout(6000)
        smooth_scroll(page, 280, 1800)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg04_trace":
        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
        page.wait_for_timeout(1200)
        smooth_scroll(page, element_y(page, "#trace", -20), 1800)
        page.wait_for_timeout(7000)
        smooth_scroll(page, element_y(page, "#trace", -20) + 380, 2500)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg05_verify":
        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
        page.wait_for_timeout(1200)
        with page.expect_response(lambda r: "/verify" in r.url and r.status == 200):
            page.get_by_role("button", name="Verify trace").click()
        page.wait_for_timeout(7000)
        smooth_scroll(page, 220, 1800)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg06_tamper":
        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
        page.wait_for_timeout(1000)
        with page.expect_response(lambda r: "tamper=1" in r.url and r.status == 200):
            page.get_by_role("button", name="Simulate tamper").click()
        page.wait_for_timeout(6000)
        smooth_scroll(page, 380, 1800)
        page.wait_for_timeout(4500)
        with page.expect_response(lambda r: "/verify" in r.url and r.status == 200):
            page.get_by_role("button", name="Verify trace").click()
        page.wait_for_timeout(3000)
        fill_until(page, started, duration)

    elif name == "seg07_benchmark":
        page.wait_for_timeout(800)
        smooth_scroll(page, element_y(page, "#benchmark", -40), 2000)
        page.wait_for_timeout(15000)
        smooth_scroll(page, element_y(page, "#decisions", -60), 4000)
        page.wait_for_timeout(5000)
        smooth_scroll(page, element_y(page, "text=Architecture", -80), 3000)
        page.wait_for_timeout(3000)
        fill_until(page, started, duration)

    video_path = page.video.path()
    context.close()
    target = OUT / f"{name}.webm"
    Path(video_path).replace(target)
    print(f"{name}: {target} ({duration:.1f}s target)")


def main() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path="/usr/bin/chromium", args=["--no-sandbox"]
        )
        for name, duration in SEGMENTS:
            record_segment(browser, name, duration)
        browser.close()


if __name__ == "__main__":
    main()
