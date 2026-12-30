"""用 Playwright 批量截取沧溟寻仙各天象预览：python3 scripts/snap.py 输出目录 [名称=查询串 ...]"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SHOTS = {
    "sunrise": "weather=sunrise&freeze=1",
    "sunset_land": "weather=sunset&orient=landscape&freeze=1",
    "night": "weather=night&pose=fish&freeze=1",
    "mist": "weather=mist&freeze=1",
    "storm_bolt": "weather=storm&bolt=peak",
    "wide": "weather=sun&view=wide&freeze=1",
}


def snap(out_dir: Path, shots: dict) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    url = (ROOT / "index.html").as_uri()
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome",
            args=["--use-angle=metal", "--enable-gpu"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 860}, device_scale_factor=2)
        errors = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        for name, query in shots.items():
            page.goto(f"{url}?{query}&clean=1")
            page.wait_for_function("window.ready === true", timeout=20000)
            page.wait_for_timeout(1200)
            page.locator("#stage").screenshot(path=str(out_dir / f"{name}.png"))
            print("saved", name)
        browser.close()
        if errors:
            raise RuntimeError("\n".join(errors))


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "previews"
    extra = dict(a.split("=", 1) for a in sys.argv[2:])
    snap(out, extra or DEFAULT_SHOTS)
