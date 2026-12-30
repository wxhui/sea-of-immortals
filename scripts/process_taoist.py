"""将 NB3 生成的 2x2 品红幕道士四态图精准抠图、按统一角色比例与脚底基线排成 256x64 精灵表并派生法线贴图。"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/raw/taoist_gen/generated.jpg"
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def cutout_quadrant(im: Image.Image) -> Image.Image:
    arr = np.array(im.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mag = np.minimum(r, b) - g
    is_bg = (mag > 76.0) & (r > 130.0) & (b > 130.0)
    alpha = (~is_bg).astype(np.float32)

    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:] |
        pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
    )
    alpha[near & (~is_bg) & (mag > 18.0)] = 0.0

    # 去边缘品红溢色
    vis = alpha > 0.5
    spill = vis & (mag > 6.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[spill, 0] = np.clip(lum[spill] * 0.88, 0, 255)
    arr[spill, 1] = np.clip(lum[spill] * 0.90, 0, 255)
    arr[spill, 2] = np.clip(lum[spill] * 0.92, 0, 255)

    arr[..., 3] = np.where(vis, 255.0, 0.0)
    arr[~vis, :3] = 0.0
    ys, xs = np.where(vis)
    return Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.uint8), "RGBA")


def build_normal(rgba: np.ndarray) -> Image.Image:
    mask = rgba[..., 3] > 128
    gray = (0.299 * rgba[..., 0] + 0.587 * rgba[..., 1] + 0.114 * rgba[..., 2]) / 255.0
    gp = np.pad(gray, 1, mode="edge")
    gx = (gp[1:-1, 2:] - gp[1:-1, :-2]) * 2.6
    gy = (gp[2:, 1:-1] - gp[:-2, 1:-1]) * 2.6
    nx, ny, nz = -gx, -gy, np.ones_like(gx) * 0.82
    nrm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    out = np.zeros_like(rgba, dtype=np.uint8)
    out[..., 0] = np.clip((nx / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 1] = np.clip((ny / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 2] = np.clip((nz / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 3] = np.where(mask, 255, 0).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def process():
    im = Image.open(SRC).convert("RGBA")
    w, h = im.size
    hw, hh = w // 2, h // 2
    # 顺序：0=站立(stand), 1=盘坐(sit), 2=斜躺(lie), 3=垂钓(fish)
    quads = [
        im.crop((0, 0, hw, hh)),
        im.crop((hw, 0, w, hh)),
        im.crop((0, hh, hw, h)),
        im.crop((hw, hh, w, h)),
    ]
    cuts = [cutout_quadrant(q) for q in quads]

    # 以站立高度作为统一比例基准：站立在 64x64 格中占 48px 高，其余姿势严格共用同一物理缩放比！
    stand_h = cuts[0].height
    scale = 48.0 / float(stand_h)
    cell = 64
    sheet = Image.new("RGBA", (cell * 4, cell), (0, 0, 0, 0))
    rod_tip = None

    for idx, cut in enumerate(cuts):
        nw = max(1, round(cut.width * scale))
        nh = max(1, round(cut.height * scale))
        if nw > cell - 2:
            fix = (cell - 2) / float(nw)
            nw, nh = cell - 2, max(1, round(nh * fix))
        rs = cut.resize((nw, nh), Image.Resampling.BOX)
        arr = np.array(rs, dtype=np.float32)
        mask = arr[..., 3] >= 120.0
        frac = np.clip(arr[..., 3] / 255.0, 0.45, 1.0)
        for ch in range(3):
            arr[mask, ch] = np.clip(arr[mask, ch] / frac[mask], 0, 255)
        # 二次防品红残边
        mag = np.minimum(arr[..., 0], arr[..., 2]) - arr[..., 1]
        fix_m = mask & (mag > 12.0)
        lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        arr[fix_m, 0] = lum[fix_m] * 0.88
        arr[fix_m, 1] = lum[fix_m] * 0.90
        arr[fix_m, 2] = lum[fix_m] * 0.92
        arr[..., 3] = np.where(mask, 255.0, 0.0)
        arr[~mask, :3] = 0.0
        clean = Image.fromarray(arr.astype(np.uint8), "RGBA")

        # 脚底统一贴在 y = cell - 2（基线对齐），水平居中（垂钓略偏右留出左方竿梢）
        ox = idx * cell + (cell - nw) // 2 + (3 if idx == 3 else 0)
        oy = cell - 2 - nh
        sheet.paste(clean, (ox, oy))

        if idx == 3:
            ys, xs = np.where(mask)
            min_x = int(xs.min())
            tip_ys = ys[xs <= min_x + 2]
            rod_tip = (round((ox - idx * cell + min_x) / float(cell), 4), round((oy + float(tip_ys.mean())) / float(cell), 4))

    s_arr = np.array(sheet, dtype=np.uint8)
    albedo_path = OUT_DIR / "taoist_albedo.png"
    sheet.save(albedo_path)
    build_normal(s_arr).save(OUT_DIR / "taoist_normal.png")
    print(f"Saved {albedo_path.name}: {sheet.size}, rod_tip_uv={rod_tip}")


if __name__ == "__main__":
    process()
