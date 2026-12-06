"""Record the upgraded ValorAiAgent++ demo segments with Playwright.

Nine scenes: intro, home + flow, decision + solver, trace, verify, tamper,
benchmark, resume with coder self-heal, close. Run against the production
server on http://localhost:3000 with VAP-012 paused.
"""

from pathlib import Path
import subprocess
import sys
import time

from playwright.sync_api import Page, sync_playwright

BASE = "http://localhost:3000"
ROOT = Path("/home/ubuntu/valoraiplus-contextcon")
OUT = ROOT / "video/raw_v2"
OUT.mkdir(parents=True, exist_ok=True)

SEGMENTS = [
    ("seg01_intro", 26.0),
    ("seg02_home", 36.0),
    ("seg03_decision", 34.0),
    ("seg04_trace", 30.0),
    ("seg05_verify", 29.0),
    ("seg06_tamper", 26.0),
    ("seg07_benchmark", 40.0),
    ("seg08_resume", 38.0),
    ("seg09_close", 22.0),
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
    if name == "seg08_resume":
        page.goto(BASE + "/decision/dec_VAP-012", wait_until="networkidle")
    elif name in ("seg01_intro", "seg02_home", "seg07_benchmark", "seg09_close"):
        page.goto(BASE + "/", wait_until="networkidle")
    else:
        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
    page.wait_for_timeout(700)

    if name == "seg01_intro":
        fill_until(page, started, duration)

    elif name == "seg02_home":
        page.wait_for_timeout(1200)
        smooth_scroll(page, element_y(page, "#judge-test", -40), 4000)
        page.wait_for_timeout(4000)
        smooth_scroll(page, element_y(page, "#flow", -60), 4000)
        page.wait_for_timeout(6000)
        smooth_scroll(page, element_y(page, "#decisions", -60), 3000)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg03_decision":
        page.wait_for_timeout(5000)
        smooth_scroll(page, 300, 1800)
        page.wait_for_timeout(4000)
        smooth_scroll(page, element_y(page, "#flow-title", -120), 2000)
        page.wait_for_timeout(6000)
        smooth_scroll(page, element_y(page, "text=Gate snapshot", -80), 1800)
        page.wait_for_timeout(3000)
        fill_until(page, started, duration)

    elif name == "seg04_trace":
        page.wait_for_timeout(1200)
        smooth_scroll(page, element_y(page, "#trace", -20), 1800)
        page.wait_for_timeout(7000)
        smooth_scroll(page, element_y(page, "#trace", -20) + 380, 2500)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg05_verify":
        page.wait_for_timeout(1200)
        with page.expect_response(lambda r: "/verify" in r.url and r.status == 200):
            page.get_by_role("button", name="Verify trace").click()
        page.wait_for_timeout(6000)
        smooth_scroll(page, 220, 1800)
        page.wait_for_timeout(4000)
        fill_until(page, started, duration)

    elif name == "seg06_tamper":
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
        page.wait_for_timeout(16000)
        smooth_scroll(page, element_y(page, "#decisions", -60), 4000)
        page.wait_for_timeout(5000)
        smooth_scroll(page, element_y(page, "text=Architecture", -80), 3000)
        page.wait_for_timeout(3000)
        fill_until(page, started, duration)

    elif name == "seg08_resume":
        page.wait_for_timeout(1200)
        page.get_by_role("button", name="Resume from Agent 1 checkpoint →").wait_for()
        page.wait_for_timeout(4000)
        smooth_scroll(page, 420, 1800)
        page.wait_for_timeout(3000)
        with page.expect_response(lambda r: "/resume" in r.url and r.status == 200):
            page.get_by_role("button", name="Resume from Agent 1 checkpoint →").click()
        page.wait_for_timeout(2500)
        smooth_scroll(page, element_y(page, "#trace", -20), 2000)
        page.wait_for_timeout(5000)
        fill_until(page, started, duration)

    elif name == "seg09_close":
        page.wait_for_timeout(800)
        smooth_scroll(page, 0, 1200)
        page.wait_for_timeout(3000)
        fill_until(page, started, duration)

    video_path = page.video.path()
    context.close()
    target = OUT / f"{name}.webm"
    Path(video_path).replace(target)
    print(f"{name}: {target} ({duration:.1f}s target)")


def main() -> None:
    only = set(sys.argv[1:])
    if not only or "seg08_resume" in only:
        subprocess.run(
            [
                "pnpm",
                "exec",
                "tsx",
                "packages/scripts/src/valoraiplus_pause_demo.ts",
            ],
            cwd=ROOT,
            check=True,
        )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path="/usr/bin/chromium", args=["--no-sandbox"]
        )
        for name, duration in SEGMENTS:
            if only and name not in only:
                continue
            record_segment(browser, name, duration)
        browser.close()


if __name__ == "__main__":
    main()
