"""处理海底动画精灵表：3 帧百丈巨鲲 (288x300) 与 3 帧灵巧玄龟 (144x28)，严格对齐锚点并限色。"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def cutout_magenta(im: Image.Image) -> Image.Image:
    arr = np.array(im.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mag = np.minimum(r, b) - g
    is_bg = (mag > 76.0) & (r > 130.0) & (b > 130.0)
    alpha = (~is_bg).astype(np.float32)

    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        | pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
    )
    alpha[near & (~is_bg) & (mag > 20.0)] = 0.0

    vis = alpha > 0.5
    spill = vis & (mag > 8.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[spill, 0] = np.clip(lum[spill] * 0.42, 0, 255)
    arr[spill, 1] = np.clip(lum[spill] * 0.85, 0, 255)
    arr[spill, 2] = np.clip(lum[spill] * 0.98, 0, 255)
    arr[..., 3] = np.where(vis, 255.0, 0.0)
    arr[~vis, :3] = 0.0
    ys, xs = np.where(vis)
    return Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.uint8), "RGBA")


def resize_clean(im: Image.Image, target_w: int, max_h: int) -> Image.Image:
    target_h = max(1, round(im.height * target_w / im.width))
    if target_h > max_h:
        target_w = max(1, round(im.width * max_h / im.height))
        target_h = max_h
    arr = np.array(im.resize((target_w, target_h), Image.Resampling.BOX), dtype=np.float32)
    mask = arr[..., 3] >= 104.0
    frac = np.clip(arr[..., 3] / 255.0, 0.45, 1.0)
    for ch in range(3):
        arr[mask, ch] = np.clip(arr[mask, ch] / frac[mask], 0, 255)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    fix = mask & ((np.minimum(r, b) - g) > 10.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[fix, 0] = np.clip(lum[fix] * 0.42, 0, 255)
    arr[fix, 1] = np.clip(lum[fix] * 0.85, 0, 255)
    arr[fix, 2] = np.clip(lum[fix] * 0.98, 0, 255)
    arr[..., 3] = np.where(mask, 255.0, 0.0)
    arr[~mask, :3] = 0.0

    labeled, n_comp = label(mask, structure=np.ones((3, 3), dtype=int))
    if n_comp > 1:
        sizes = np.bincount(labeled.ravel())
        sizes[0] = 0
        keep = labeled == int(sizes.argmax())
        arr[~keep] = [0.0, 0.0, 0.0, 0.0]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def quantize_sheet(sheet: Image.Image, k: int) -> Image.Image:
    arr = np.array(sheet, dtype=np.uint8)
    mask = arr[..., 3] > 128
    rgb = arr[mask, :3].astype(np.float32) / 255.0
    rgb = np.clip((rgb - 0.32) * 1.16 + 0.32, 0.0, 1.0)
    pts = (rgb * 255.0).astype(np.uint8)
    if len(pts):
        strip = Image.fromarray(pts.reshape(1, -1, 3), "RGB")
        q = strip.quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
        arr[mask, :3] = np.array(q).reshape(-1, 3)
    return Image.fromarray(arr, "RGBA")


def process() -> None:
    # 1. 百丈巨鲲 3 帧纵向动画精灵表 (288x300, 每帧 288x100, 头部左对齐+身体垂直居中)
    kun_im = Image.open(ROOT / "assets/raw/uw_kun_anim_gen/generated.jpg")
    kw, kh = kun_im.size
    kun_sheet = Image.new("RGBA", (288, 300), (0, 0, 0, 0))
    row_h = kh // 3
    for i in range(3):
        raw = cutout_magenta(kun_im.crop((0, i * row_h, kw, (i + 1) * row_h)))
        sp = resize_clean(raw, 276, 96)
        # 左端头部统一对齐 x=6，垂直居中于 100px 帧高
        ox = 6
        oy = i * 100 + (100 - sp.height) // 2
        kun_sheet.paste(sp, (ox, oy))
    kun_sheet = quantize_sheet(kun_sheet, 22)
    kun_path = OUT_DIR / "uw_kun_anim.png"
    kun_sheet.save(kun_path)
    print(f"Saved {kun_path.name}: {kun_sheet.size}")

    # 2. 灵巧玄龟 3 帧横向动画精灵表 (168x32, 每帧 56x32, 仅为巨鲲身长的 1/5.3，兼具清晰度与巨物比例差)
    tur_im = Image.open(ROOT / "assets/raw/uw_turtle_anim_gen/generated.jpg")
    tw, th = tur_im.size
    tur_sheet = Image.new("RGBA", (168, 32), (0, 0, 0, 0))
    col_w = tw // 3
    cuts = [cutout_magenta(tur_im.crop((i * col_w, 0, (i + 1) * col_w, th))) for i in range(3)]
    scale = 52.0 / float(cuts[1].width)
    for i, c in enumerate(cuts):
        nw = max(1, min(54, round(c.width * scale)))
        nh = max(1, min(30, round(c.height * scale)))
        sp = resize_clean(c, nw, nh)
        ox = i * 56 + (56 - sp.width) // 2
        oy = (32 - sp.height) // 2 + (1 if i == 0 else (-2 if i == 2 else 0))
        tur_sheet.paste(sp, (ox, max(0, min(32 - sp.height, oy))))
    tur_sheet = quantize_sheet(tur_sheet, 20)
    tur_path = OUT_DIR / "uw_turtle_anim.png"
    tur_sheet.save(tur_path)
    print(f"Saved {tur_path.name}: {tur_sheet.size}")

    # 3. 云海腾蛇 3 帧纵向动画精灵表 (288x330, 每帧 288x110, 龙头对齐+保护金角金瞳)
    ts_im = Image.open(ROOT / "assets/raw/sky_tengshe_gen/generated.jpg")
    sw, sh = ts_im.size
    ts_sheet = Image.new("RGBA", (288, 330), (0, 0, 0, 0))
    ts_row = sh // 3
    for i in range(3):
        raw = cutout_magenta(ts_im.crop((0, i * ts_row, sw, (i + 1) * ts_row)))
        sp = resize_clean(raw, 276, 106)
        ox = 6
        # 按第 1 帧(高翼)偏上、第 3 帧(下翼)偏下的特点微调垂直对齐，让龙头稳在一条水平线上
        oy = i * 110 + (110 - sp.height) // 2 + (-4 if i == 0 else (5 if i == 2 else 0))
        ts_sheet.paste(sp, (ox, max(i * 110, min((i + 1) * 110 - sp.height, oy))))
    ts_sheet = quantize_sheet(ts_sheet, 24)
    ts_path = OUT_DIR / "sky_tengshe_anim.png"
    ts_sheet.save(ts_path)
    print(f"Saved {ts_path.name}: {ts_sheet.size}")


if __name__ == "__main__":
    process()
