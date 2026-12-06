"""Capture the judge-facing screenshots from the running production build."""

from pathlib import Path

from playwright.sync_api import Page, sync_playwright

BASE = "http://localhost:3000"
OUT = Path("/home/ubuntu/valoraiplus-contextcon/docs/screenshots")
OUT.mkdir(parents=True, exist_ok=True)
TMP = Path("/home/ubuntu/valoraiplus-contextcon/video/build/shots")
TMP.mkdir(parents=True, exist_ok=True)


def shot(page: Page, name: str) -> None:
    page.wait_for_timeout(600)
    page.screenshot(path=str(TMP / f"{name}.png"))


def scroll_to(page: Page, selector: str, offset: int = -70) -> None:
    page.evaluate(
        """([sel, off]) => {
            const el = document.querySelector(sel);
            if (!el) throw new Error('missing ' + sel);
            window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + off);
        }""",
        [selector, offset],
    )
    page.wait_for_timeout(700)


def scroll_to_text(page: Page, text: str, offset: int = -70) -> None:
    page.evaluate(
        """([text, off]) => {
            const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walk.nextNode())) {
                if (node.textContent && node.textContent.includes(text)) {
                    const el = node.parentElement;
                    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + off);
                    return;
                }
            }
            throw new Error('text not found: ' + text);
        }""",
        [text, offset],
    )
    page.wait_for_timeout(700)


def main() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path="/usr/bin/chromium", args=["--no-sandbox"]
        )
        context = browser.new_context(
            viewport={"width": 1600, "height": 950}, device_scale_factor=1.5
        )
        page = context.new_page()

        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_timeout(1200)
        shot(page, "valoraiplus_home")
        scroll_to(page, "#flow", -60)
        shot(page, "valoraiplus_flow")
        scroll_to(page, "#benchmark", -60)
        shot(page, "valoraiplus_benchmark")

        page.goto(BASE + "/decision/dec_VAP-001", wait_until="networkidle")
        page.wait_for_timeout(1000)
        shot(page, "valoraiplus_decision")
        scroll_to_text(page, "Context flow, solver, and compiler evidence", -90)
        shot(page, "valoraiplus_flow_panel")
        scroll_to(page, "#trace", -60)
        shot(page, "valoraiplus_trace_timeline")
        scroll_to_text(page, "The evidence the agents retrieved", -80)
        shot(page, "valoraiplus_context")

        with page.expect_response(lambda r: "/verify" in r.url and r.status == 200):
            page.get_by_role("button", name="Verify trace").click()
        page.wait_for_timeout(1500)
        scroll_to_text(page, "Merkle integrity proof", -140)
        shot(page, "valoraiplus_proof_verified")

        with page.expect_response(lambda r: "tamper=1" in r.url and r.status == 200):
            page.get_by_role("button", name="Simulate tamper").click()
        page.wait_for_timeout(1500)
        scroll_to_text(page, "Merkle integrity proof", -140)
        shot(page, "valoraiplus_tamper")
        with page.expect_response(lambda r: "/verify" in r.url and r.status == 200):
            page.get_by_role("button", name="Verify trace").click()
        page.wait_for_timeout(1000)

        page.goto(BASE + "/decision/dec_VAP-012", wait_until="networkidle")
        page.wait_for_timeout(1200)
        shot(page, "valoraiplus_resume_paused")
        scroll_to_text(page, "checkpoint", -120)
        shot(page, "valoraiplus_resume_checkpoint")
        with page.expect_response(lambda r: "/resume" in r.url and r.status == 200):
            page.get_by_role("button", name="Resume from Agent 1 checkpoint →").click()
        page.wait_for_timeout(2500)
        shot(page, "valoraiplus_resume")
        scroll_to(page, "#trace", -60)
        shot(page, "valoraiplus_resume_trace")

        context.close()
        browser.close()


if __name__ == "__main__":
    main()
