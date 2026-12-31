"""将道士四态原图精准抠图、规整为与 144px 古舟 1:1 同密度的 128x32 平光限色精灵表并派生法线。"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/raw/taoist_v2_gen/generated.jpg"
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)
CELL = 32
STAND_H = 27
PALETTE_COLORS = 24


def cutout_quadrant(im: Image.Image) -> Image.Image:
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
    alpha[near & (~is_bg) & (mag > 18.0)] = 0.0

    vis = alpha > 0.5
    # 保护朱红腰带与剑穗（r 高、g/b 低），仅对真正偏洋红的溢色像素去溢色
    is_red_accent = (r > 130.0) & (r > b + 45.0) & (r > g + 35.0)
    spill = vis & (~is_red_accent) & (mag > 12.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[spill, 0] = np.clip(lum[spill] * 0.92, 0, 255)
    arr[spill, 1] = np.clip(lum[spill] * 0.92, 0, 255)
    arr[spill, 2] = np.clip(lum[spill] * 0.92, 0, 255)
    arr[..., 3] = np.where(vis, 255.0, 0.0)
    arr[~vis, :3] = 0.0
    ys, xs = np.where(vis)
    return Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.uint8), "RGBA")


def quantize_flat(rgba: np.ndarray, k: int) -> np.ndarray:
    """保持素白/玄墨/朱红高对比平光固有色，干净限色量化到 k 色。"""
    out = rgba.copy()
    mask = out[..., 3] > 128
    pts = out[mask, :3]
    strip = Image.fromarray(pts.reshape(1, -1, 3), "RGB")
    q = strip.quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out[mask, :3] = np.array(q).reshape(-1, 3)
    return out


def build_normal(rgba: np.ndarray) -> Image.Image:
    mask = rgba[..., 3] > 128
    gray = (0.299 * rgba[..., 0] + 0.587 * rgba[..., 1] + 0.114 * rgba[..., 2]) / 255.0
    gp = np.pad(gray, 1, mode="edge")
    gx = (gp[1:-1, 2:] - gp[1:-1, :-2]) * 2.2
    gy = (gp[2:, 1:-1] - gp[:-2, 1:-1]) * 2.2
    nx, ny, nz = -gx, -gy, np.ones_like(gx) * 0.86
    nrm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    out = np.zeros_like(rgba, dtype=np.uint8)
    out[..., 0] = np.clip((nx / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 1] = np.clip((ny / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 2] = np.clip((nz / nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 3] = np.where(mask, 255, 0).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def process() -> None:
    im = Image.open(SRC).convert("RGBA")
    w, h = im.size
    hw, hh = w // 2, h // 2
    quads = [
        im.crop((0, 0, hw, hh)),
        im.crop((hw, 0, w, hh)),
        im.crop((0, hh, hw, h)),
        im.crop((hw, hh, w, h)),
    ]
    cuts = [cutout_quadrant(q) for q in quads]

    scale = STAND_H / float(cuts[0].height)
    sheet = Image.new("RGBA", (CELL * 4, CELL), (0, 0, 0, 0))
    rod_tip = None

    for idx, cut in enumerate(cuts):
        nw = max(1, round(cut.width * scale))
        nh = max(1, round(cut.height * scale))
        if nw > CELL - 2:
            fix = (CELL - 2) / float(nw)
            nw, nh = CELL - 2, max(1, round(nh * fix))
        # 略提升像素对比度并强化轮廓边缘清晰度，防止素白袍在浅背景下发糊
        arr = np.array(cut.resize((nw, nh), Image.Resampling.LANCZOS), dtype=np.float32)
        mask = arr[..., 3] >= 120.0
        frac = np.clip(arr[..., 3] / 255.0, 0.45, 1.0)
        for ch in range(3):
            arr[mask, ch] = np.clip(arr[mask, ch] / frac[mask], 0, 255)
        mag = np.minimum(arr[..., 0], arr[..., 2]) - arr[..., 1]
        is_red_a = (arr[..., 0] > 125.0) & (arr[..., 0] > arr[..., 2] + 40.0)
        fix_m = mask & (~is_red_a) & (mag > 12.0)
        lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        arr[fix_m, 0] = lum[fix_m] * 0.88
        arr[fix_m, 1] = lum[fix_m] * 0.90
        arr[fix_m, 2] = lum[fix_m] * 0.92
        arr[..., 3] = np.where(mask, 255.0, 0.0)
        arr[~mask, :3] = 0.0

        # 仅保留最大 8-邻域连通域，清除细竹竿/剑柄断裂噪点
        labeled, n_comp = label(mask, structure=np.ones((3, 3), dtype=int))
        if n_comp > 1:
            sizes = np.bincount(labeled.ravel())
            sizes[0] = 0
            keep = labeled == int(sizes.argmax())
            arr[~keep] = [0.0, 0.0, 0.0, 0.0]
            mask = keep

        # 给素白外边缘 1px 压出与古舟同色系的暖棕暗边，确保明暗背景下轮廓都极清晰
        mp = np.pad(mask, 1, mode="constant", constant_values=False)
        edge = mask & (~(mp[:-2, 1:-1] & mp[2:, 1:-1] & mp[1:-1, :-2] & mp[1:-1, 2:]))
        edge_lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        bright_edge = edge & (edge_lum > 120.0)
        arr[bright_edge, 0] *= 0.56
        arr[bright_edge, 1] *= 0.52
        arr[bright_edge, 2] *= 0.48
        arr[edge & (~bright_edge), :3] *= 0.78

        clean = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
        ox = idx * CELL + (CELL - nw) // 2 + (2 if idx == 3 else 0)
        oy = CELL - 1 - nh
        sheet.paste(clean, (ox, oy))

        if idx == 3:
            ys, xs = np.where(mask)
            min_x = int(xs.min())
            tip_ys = ys[xs <= min_x + 1]
            rod_tip = (round((ox - idx * CELL + min_x) / float(CELL), 4), round((oy + float(tip_ys.mean())) / float(CELL), 4))

    q_arr = quantize_flat(np.array(sheet, dtype=np.uint8), PALETTE_COLORS)
    albedo_path = OUT_DIR / "taoist_albedo.png"
    Image.fromarray(q_arr, "RGBA").save(albedo_path)
    build_normal(q_arr).save(OUT_DIR / "taoist_normal.png")
    uniq = len(np.unique(q_arr[q_arr[..., 3] > 128, :3].reshape(-1, 3), axis=0))
    print(f"Saved {albedo_path.name}: {q_arr.shape[1]}x{q_arr.shape[0]}, colors={uniq}, rod_tip_uv={rod_tip}")


if __name__ == "__main__":
    process()
