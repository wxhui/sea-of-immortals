"""从 NB3 v3 品红幕像素原图精准抠图、规整到 144px 原生网格、限色量化并派生三通道贴图。"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter, label

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/raw/boat_v3_gen/generated.jpg"
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)
TARGET_W = 144
PALETTE_COLORS = 36


def quantize_opaque(rgba: np.ndarray, k: int) -> np.ndarray:
    """仅对不透明像素做干净的中位切分限色，消除 JPEG/缩放噪色。"""
    out = rgba.copy()
    mask = out[..., 3] > 128
    pts = out[mask, :3]
    if len(pts) == 0:
        return out
    strip = Image.fromarray(pts.reshape(1, -1, 3), "RGB")
    q = strip.quantize(colors=k, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out[mask, :3] = np.array(q).reshape(-1, 3)
    return out


def process() -> None:
    arr = np.array(Image.open(SRC).convert("RGBA"), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # 1. 识别纯品红背景及邻边压缩品红软过渡
    mag = np.minimum(r, b) - g
    is_bg = (mag > 80.0) & (r > 130.0) & (b > 130.0)
    alpha = (~is_bg).astype(np.float32)
    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near_bg = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        | pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
    )
    alpha[near_bg & (~is_bg) & (mag > 26.0)] = 0.0

    # 去品红溢色（避开船尾朱红灯笼，压回中性暖木色）
    vis = alpha > 0.5
    h0, w0 = arr.shape[:2]
    yy0, xx0 = np.mgrid[0:h0, 0:w0]
    in_stern_red = (xx0 / w0 > 0.78) & (yy0 / h0 > 0.50) & (yy0 / h0 < 0.68)
    spill = vis & (~in_stern_red) & (mag > 12.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[spill, 0] = np.clip(lum[spill] * 0.96, 0, 255)
    arr[spill, 1] = np.clip(lum[spill] * 0.86, 0, 255)
    arr[spill, 2] = np.clip(lum[spill] * 0.72, 0, 255)
    arr[..., 3] = alpha * 255.0
    arr[~vis, :3] = 0.0

    # 2. 紧凑裁剪并规整到 144px 原生美术像素宽
    ys, xs = np.where(vis)
    y0, y1 = max(0, ys.min() - 2), min(h0, ys.max() + 3)
    x0, x1 = max(0, xs.min() - 2), min(w0, xs.max() + 3)
    cropped = Image.fromarray(arr[y0:y1, x0:x1].astype(np.uint8), "RGBA")
    target_h = max(1, round(cropped.height * TARGET_W / cropped.width))
    small = cropped.resize((TARGET_W, target_h), Image.Resampling.BOX)
    s_arr = np.array(small, dtype=np.float32)

    mask = s_arr[..., 3] >= 112.0
    frac = np.clip(s_arr[..., 3] / 255.0, 0.45, 1.0)
    for ch in range(3):
        s_arr[mask, ch] = np.clip(s_arr[mask, ch] / frac[mask], 0, 255)
    s_arr[..., 3] = np.where(mask, 255.0, 0.0)
    s_arr[~mask, :3] = 0.0

    # 二次清边品红噪色 + 补填乌篷门内被抠穿的暗舱背景洞
    h, w = target_h, TARGET_W
    yy, xx = np.mgrid[0:h, 0:w]
    u, v = xx / float(w), yy / float(h)
    sr, sg, sb = s_arr[..., 0], s_arr[..., 1], s_arr[..., 2]
    any_mag = mask & ((np.minimum(sr, sb) - sg) > 10.0)
    slum = 0.299 * sr + 0.587 * sg + 0.114 * sb
    s_arr[any_mag, 0] = np.clip(slum[any_mag] * 0.94, 0, 255)
    s_arr[any_mag, 1] = np.clip(slum[any_mag] * 0.84, 0, 255)
    s_arr[any_mag, 2] = np.clip(slum[any_mag] * 0.70, 0, 255)

    # 填补船舱内部小洞（u: 0.56..0.72, v: 0.65..0.82）
    cabin_box = (u > 0.55) & (u < 0.74) & (v > 0.64) & (v < 0.84)
    filled = binary_fill_holes(mask)
    cabin_holes = cabin_box & filled & (~mask)
    s_arr[cabin_holes] = [68.0, 44.0, 28.0, 255.0]
    mask = s_arr[..., 3] > 128.0

    # 补连船首铁笼挂链、铁笼内柱与船尾红灯笼挂绳（避免 144px 降采样断裂或中空）
    for u_min, u_max, v_min, v_max, col in [
        (0.012, 0.048, 0.52, 0.74, [58.0, 48.0, 42.0, 255.0]),
        (0.955, 0.990, 0.54, 0.64, [82.0, 56.0, 38.0, 255.0]),
    ]:
        ys_t, xs_t = np.where(mask & (u >= u_min) & (u <= u_max) & (v >= v_min) & (v <= v_max))
        if len(xs_t):
            cx = int(round(xs_t.mean()))
            y_top, y_bot = int(ys_t.min()), int(ys_t.max())
            for yy_i in range(y_top, y_bot + 1):
                if not mask[yy_i, cx]:
                    s_arr[yy_i, cx] = col
                    mask[yy_i, cx] = True
            # 船首铁笼主体内部空洞补实为暗铁炭芯，白天造型完整
            if u_max < 0.1:
                cage_box = (u >= 0.005) & (u <= 0.055) & (v >= 0.60) & (v <= 0.74)
                cage_fill = binary_fill_holes(mask | ((xx == cx) & (yy >= y_top) & (yy <= y_bot))) & cage_box & (~mask)
                s_arr[cage_fill] = [54.0, 44.0, 38.0, 255.0]
                mask = s_arr[..., 3] > 128.0

    # 仅保留 8-邻域最大连通域，彻底清除断绳散落的悬空孤立像素
    labeled, n_comp = label(mask, structure=np.ones((3, 3), dtype=int))
    if n_comp > 1:
        sizes = np.bincount(labeled.ravel())
        sizes[0] = 0
        main_id = int(sizes.argmax())
        drop = (labeled != main_id) & mask
        s_arr[drop] = [0.0, 0.0, 0.0, 0.0]
        mask = labeled == main_id

    # 3. 限色量化到 36 色，形成干净统一的手工像素质感
    q_arr = quantize_opaque(np.clip(s_arr, 0, 255).astype(np.uint8), PALETTE_COLORS)
    albedo_path = OUT_DIR / "boat_albedo.png"
    Image.fromarray(q_arr, "RGBA").save(albedo_path)

    # 4. 派生 2D 法线贴图
    qf = q_arr.astype(np.float32)
    gray = (0.299 * qf[..., 0] + 0.587 * qf[..., 1] + 0.114 * qf[..., 2]) / 255.0
    gp = np.pad(gray, 1, mode="edge")
    gx = (gp[1:-1, 2:] - gp[1:-1, :-2]) * 2.4
    gy = (gp[2:, 1:-1] - gp[:-2, 1:-1]) * 2.4
    nx, ny, nz = -gx, -gy, np.ones_like(gx) * 0.86
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    n_img = np.zeros_like(q_arr)
    n_img[..., 0] = np.clip((nx / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 1] = np.clip((ny / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 2] = np.clip((nz / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 3] = np.where(mask, 255, 0).astype(np.uint8)
    Image.fromarray(n_img, "RGBA").save(OUT_DIR / "boat_normal.png")

    # 5. 精准自发光与刚柔遮罩（R/B/G在船首=火盆，G在帆区=柔性帆布权重）
    em = np.zeros((h, w, 4), dtype=np.uint8)
    # 船首铁笼中心（由外部锚点定位，用于夜晚点亮）
    bow_cage = mask & (u < 0.08) & (v > 0.56) & (v < 0.78)
    ys_b, xs_b = np.where(bow_cage)
    if len(xs_b):
        cx_b, cy_b = xs_b.mean(), ys_b.mean()
        bow_core = ((xx - cx_b) ** 2 + (yy - cy_b) ** 2) <= 2.6 ** 2
        em[bow_core] = [255, 206, 98, 255]
        bow_uv = (round(float(cx_b) / w, 4), round(float(cy_b) / h, 4))
    else:
        bow_uv = (0.03, 0.67)

    # 船尾小红灯笼
    sr_q, sg_q, sb_q = qf[..., 0], qf[..., 1], qf[..., 2]
    stern_red = mask & (u > 0.90) & (v > 0.52) & (v < 0.72) & (sr_q > 120) & (sr_q > sg_q + 35)
    em[stern_red] = [235, 62, 52, 255]

    # 刚柔遮罩：锁定帆布米白亮面（lum >= 165 且避开桅杆与横竹骨）
    lum_q = 0.299 * sr_q + 0.587 * sg_q + 0.114 * sb_q
    mast_x_band = (u > 0.52) & (u < 0.59)
    in_sail = mask & (u > 0.44) & (u < 0.80) & (v > 0.04) & (v < 0.64)
    is_cloth = in_sail & (~mast_x_band) & (lum_q >= 168.0)
    dist_c = distance_transform_edt(is_cloth)
    flex = np.clip((dist_c - 0.8) / 4.5, 0.0, 1.0)
    flex = gaussian_filter(flex, sigma=0.7) * is_cloth.astype(np.float32)
    flex = np.clip(flex / max(1e-5, float(flex.max())), 0.0, 1.0)
    sail_write = (u > 0.42) & (v < 0.66)
    em[sail_write, 1] = np.clip(flex[sail_write] * 255.0, 0, 255).astype(np.uint8)
    em[sail_write, 3] = 255
    Image.fromarray(em, "RGBA").save(OUT_DIR / "boat_emissive.png")

    # 调试图与关键锚点输出
    dbg = qf.copy()
    dbg[..., 1] = np.clip(dbg[..., 1] * (1.0 - flex * 0.55) + 255.0 * flex * 0.85, 0, 255)
    Image.fromarray(dbg.astype(np.uint8), "RGBA").save(OUT_DIR / "boat_flex_debug.png")

    mast_ys, mast_xs = np.where(mask & (u > 0.50) & (u < 0.62) & (v < 0.20))
    mast_top = (round(float(mast_xs[mast_ys == mast_ys.min()].mean()) / w, 4), round(float(mast_ys.min()) / h, 4))
    uniq = len(np.unique(q_arr[mask, :3].reshape(-1, 3), axis=0))
    print(f"Saved {albedo_path.name}: {w}x{h} (aspect={h/w:.4f}), colors={uniq}, mast_top={mast_top}, bow_fire={bow_uv}")


if __name__ == "__main__":
    process()
