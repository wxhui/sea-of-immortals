"""处理海底精雕像素精灵：古沉船珊瑚礁 (uw_wreck.png) 与巨鲲/玄龟上下两格精灵表 (uw_creatures.png)。"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def cutout_magenta(im: Image.Image, protect_coral: bool = False) -> Image.Image:
    arr = np.array(im.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mag = np.minimum(r, b) - g
    is_bg = (mag > 78.0) & (r > 130.0) & (b > 130.0)
    alpha = (~is_bg).astype(np.float32)

    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        | pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
    )
    alpha[near & (~is_bg) & (mag > 22.0)] = 0.0

    vis = alpha > 0.5
    # 保护前景亮橙红珊瑚（r 高、g 中、b 低），其余边缘洋红溢色压回深海青蓝
    is_coral = protect_coral & (r > 135.0) & (r > b + 45.0)
    spill = vis & (~is_coral) & (mag > 10.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[spill, 0] = np.clip(lum[spill] * 0.45, 0, 255)
    arr[spill, 1] = np.clip(lum[spill] * 0.85, 0, 255)
    arr[spill, 2] = np.clip(lum[spill] * 0.98, 0, 255)
    arr[..., 3] = np.where(vis, 255.0, 0.0)
    arr[~vis, :3] = 0.0
    ys, xs = np.where(vis)
    return Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.uint8), "RGBA")


def clean_resize_quantize(im: Image.Image, target_w: int, k: int, keep_largest: bool = True, protect_coral: bool = False) -> Image.Image:
    target_h = max(1, round(im.height * target_w / im.width))
    arr = np.array(im.resize((target_w, target_h), Image.Resampling.BOX), dtype=np.float32)
    mask = arr[..., 3] >= 108.0
    frac = np.clip(arr[..., 3] / 255.0, 0.45, 1.0)
    for ch in range(3):
        arr[mask, ch] = np.clip(arr[mask, ch] / frac[mask], 0, 255)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mag = np.minimum(r, b) - g
    is_coral = protect_coral & (r > 125.0) & (r > b + 38.0)
    fix = mask & (~is_coral) & (mag > 10.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[fix, 0] = np.clip(lum[fix] * 0.45, 0, 255)
    arr[fix, 1] = np.clip(lum[fix] * 0.85, 0, 255)
    arr[fix, 2] = np.clip(lum[fix] * 0.98, 0, 255)
    arr[..., 3] = np.where(mask, 255.0, 0.0)
    arr[~mask, :3] = 0.0

    if keep_largest:
        labeled, n_comp = label(mask, structure=np.ones((3, 3), dtype=int))
        if n_comp > 1:
            sizes = np.bincount(labeled.ravel())
            sizes[0] = 0
            keep = labeled == int(sizes.argmax())
            arr[~keep] = [0.0, 0.0, 0.0, 0.0]
            mask = keep

    out = np.clip(arr, 0, 255).astype(np.uint8)
    if protect_coral:
        # 沉船青蓝与前景红珊瑚分开量化，彻底保住点睛亮珊瑚红橙！
        r_u, g_u, b_u = out[..., 0].astype(np.int16), out[..., 1].astype(np.int16), out[..., 2].astype(np.int16)
        coral_m = mask & (r_u > 105) & (r_u > b_u + 26)
        ship_m = mask & (~coral_m)
        for sub_m, sub_k in [(ship_m, max(4, k - 8)), (coral_m, 8)]:
            pts = out[sub_m, :3]
            if len(pts):
                strip = Image.fromarray(pts.reshape(1, -1, 3), "RGB")
                q = strip.quantize(colors=sub_k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
                out[sub_m, :3] = np.array(q).reshape(-1, 3)
    else:
        # 略拉高生物明暗对比，让巨鲲背脊冰白星点与深海轮廓更锐利
        rgb = out[mask, :3].astype(np.float32) / 255.0
        rgb = np.clip((rgb - 0.35) * 1.18 + 0.35, 0.0, 1.0)
        pts = (rgb * 255.0).astype(np.uint8)
        if len(pts):
            strip = Image.fromarray(pts.reshape(1, -1, 3), "RGB")
            q = strip.quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
            out[mask, :3] = np.array(q).reshape(-1, 3)
    return Image.fromarray(out, "RGBA")


def process() -> None:
    # 1. 古沉船 + 礁石珊瑚 (172px 宽，单连通防碎噪点，保留亮橙红珊瑚)
    wreck_raw = cutout_magenta(Image.open(ROOT / "assets/raw/uw_wreck_gen/generated.jpg"), protect_coral=True)
    wreck = clean_resize_quantize(wreck_raw, 172, k=28, keep_largest=True, protect_coral=True)
    wreck_path = OUT_DIR / "uw_wreck.png"
    wreck.save(wreck_path)
    print(f"Saved {wreck_path.name}: {wreck.size}")

    # 2. 巨鲲(上半) + 玄龟(下半) -> 打包成 144x104 两格精灵表 (每格 144x52)
    cr_im = Image.open(ROOT / "assets/raw/uw_creatures_gen/generated.jpg")
    w, h = cr_im.size
    kun_raw = cutout_magenta(cr_im.crop((0, 0, w, int(h * 0.52))))
    turtle_raw = cutout_magenta(cr_im.crop((0, int(h * 0.52), w, h)))
    kun = clean_resize_quantize(kun_raw, 134, k=20, keep_largest=True)
    turtle = clean_resize_quantize(turtle_raw, 78, k=20, keep_largest=True)

    sheet = Image.new("RGBA", (144, 104), (0, 0, 0, 0))
    for idx, sp in enumerate([kun, turtle]):
        if sp.height > 50:
            nw = max(1, round(sp.width * 50 / sp.height))
            sp = sp.resize((nw, 50), Image.Resampling.NEAREST)
        ox = (144 - sp.width) // 2
        oy = idx * 52 + (52 - sp.height) // 2
        sheet.paste(sp, (ox, oy))
    cr_path = OUT_DIR / "uw_creatures.png"
    sheet.save(cr_path)
    print(f"Saved {cr_path.name}: {sheet.size} (kun={kun.size}, turtle={turtle.size})")


if __name__ == "__main__":
    process()
