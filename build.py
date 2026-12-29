"""将 sea-of-immortals 模块化源码拼装为可离线双击运行的单文件 index.html。"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def inject(text: str, marker: str, data: str) -> str:
    if text.count(marker) != 1:
        raise ValueError(f"Expected exactly one {marker!r} placeholder")
    return text.replace(marker, data)


def build() -> None:
    src = ROOT / "src"
    html = (src / "page.html").read_text(encoding="utf-8")
    css = (src / "styles.css").read_text(encoding="utf-8").strip()
    frag = (src / "shaders" / "post.frag").read_text(encoding="utf-8").strip()

    js_order = ["palette.js", "weather.js", "boat.js", "pixel.js", "postgl.js", "main.js"]
    chunks = []
    for name in js_order:
        body = (src / "js" / name).read_text(encoding="utf-8").strip()
        chunks.append(f"// === {name} ===\n{body}")
    app = "(function(){\n'use strict';\n\n" + "\n\n".join(chunks) + "\n})();"

    html = inject(html, "/*CSS*/", css)
    html = inject(html, "/*FRAG*/", frag)
    html = inject(html, "/*APP*/", app)

    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print(f"Built {out.name} ({out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
