"""将 sea-of-immortals 源码与 NB3 精雕船体三通道精灵拼装为离线单文件 index.html。"""
from base64 import b64encode
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def inject(text: str, marker: str, data: str) -> str:
    if text.count(marker) != 1:
        raise ValueError(f"Expected exactly one {marker!r} placeholder")
    return text.replace(marker, data)


def png_uri(path: Path) -> str:
    return "data:image/png;base64," + b64encode(path.read_bytes()).decode("ascii")


def build() -> None:
    src = ROOT / "src"
    sprites = ROOT / "assets/sprites"
    html = (src / "page.html").read_text(encoding="utf-8")
    css = (src / "styles.css").read_text(encoding="utf-8").strip()
    frag = (src / "shaders/storm.frag").read_text(encoding="utf-8").strip()
    underwater = (src / "shaders/underwater.glsl").read_text(encoding="utf-8").strip()
    frag = inject(frag, "//__UNDERWATER__", underwater)
    upfrag = (src / "shaders/upscale.frag").read_text(encoding="utf-8").strip()

    js_order = [
        "themes.js",
        "sound_fx.js",
        "omen.js",
        "game_data.js",
        "game_state.js",
        "fish_fx.js",
        "combat_fx.js",
        "game_play.js",
        "pixelpass.js",
        "stormgl.js",
        "main.js",
    ]
    chunks = []
    for name in js_order:
        body = (src / "js" / name).read_text(encoding="utf-8").strip()
        chunks.append(f"// === {name} ===\n{body}")
    app = "(function(){\n'use strict';\n\n" + "\n\n".join(chunks) + "\n})();"
    app = inject(app, "__BOAT_ALBEDO_URI__", png_uri(sprites / "boat_albedo.png"))
    app = inject(app, "__BOAT_NORMAL_URI__", png_uri(sprites / "boat_normal.png"))
    app = inject(app, "__BOAT_EMISSIVE_URI__", png_uri(sprites / "boat_emissive.png"))
    app = inject(app, "__TAOIST_ALBEDO_URI__", png_uri(sprites / "taoist_albedo.png"))
    app = inject(app, "__TAOIST_NORMAL_URI__", png_uri(sprites / "taoist_normal.png"))
    app = inject(app, "__KUN_ANIM_URI__", png_uri(sprites / "uw_kun_anim.png"))
    app = inject(app, "__TENGSHE_URI__", png_uri(sprites / "tengshe_pack.png"))

    html = inject(html, "/*CSS*/", css)
    html = inject(html, "/*FRAG*/", frag)
    html = inject(html, "/*UPFRAG*/", upfrag)
    html = inject(html, "/*APP*/", app)

    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print(f"Built {out.name} ({out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
