#!/usr/bin/env python3
"""将 v0.5 定稿母版与三套动作表打包为引擎原生像素精灵：
1. boat_albedo.png / boat_normal.png / boat_emissive.png (96x31, 槎首朝左以适配 uBoatFlip=-1)
2. taoist_albedo.png / taoist_normal.png (1248x48, 26帧 x 48x48, 统一缩放与脚底锚定)
"""
import os
from collections import deque
import numpy as np
from PIL import Image

ROOT = "/Users/wangxiaohui/Documents/AI/project/little/sea-of-immortals"
RAW = os.path.join(ROOT, "assets/raw/v05_masters")
OUT = os.path.join(ROOT, "assets/sprites")
PREVIEW = "/Users/wangxiaohui/.gemini/antigravity/brain/93bc4f07-c026-40f8-8195-b47a4d6521c9/v05_preview"


def key_magenta_arr(im_rgba):
    arr = np.array(im_rgba, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_mag = (r > 145) & (b > 145) & (g < 125) & ((r - g) > 55) & ((b - g) > 55)

    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_mag[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_mag[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_mag[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    strong_mag = (r > 185) & (b > 185) & (g < 85)
    bg |= strong_mag
    out = arr.astype(np.uint8)
    out[bg, 3] = 0
    fringe = (~bg) & (r > 135) & (b > 135) & ((r - g) > 35) & ((b - g) > 35)
    out[fringe, 3] = 0

    # 去品红溢色（消除细竹竿、发丝与枯枝边缘残余粉紫混色）
    alive = out[:, :, 3] > 0
    ro = out[:, :, 0].astype(np.int16)
    go = out[:, :, 1].astype(np.int16)
    bo = out[:, :, 2].astype(np.int16)
    spill = alive & (bo > go + 12) & (ro > go + 12)
    out[spill, 2] = np.clip(go[spill] + 6, 0, 255).astype(np.uint8)
    out[spill, 0] = np.clip((ro[spill] + go[spill]) // 2 + 8, 0, 255).astype(np.uint8)
    return out


def derive_normal(rgba):
    """基于像素亮度与轮廓距离派生干净法线贴图（供统一受光着色器使用）。"""
    h, w, _ = rgba.shape
    alpha = rgba[:, :, 3] > 127
    lum = (0.299 * rgba[:, :, 0] + 0.587 * rgba[:, :, 1] + 0.114 * rgba[:, :, 2]) / 255.0
    lum = np.where(alpha, lum, 0.0)
    gx = np.zeros_like(lum)
    gy = np.zeros_like(lum)
    gx[:, 1:-1] = (lum[:, 2:] - lum[:, :-2]) * 1.4
    gy[1:-1, :] = (lum[2:, :] - lum[:-2, :]) * 1.4
    nz = np.full_like(lum, 0.85)
    nx = -gx
    ny = -gy
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nrm = np.zeros((h, w, 4), dtype=np.uint8)
    nrm[:, :, 0] = np.clip((nx / norm * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    nrm[:, :, 1] = np.clip((ny / norm * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    nrm[:, :, 2] = np.clip((nz / norm * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    nrm[:, :, 3] = np.where(alpha, 255, 0).astype(np.uint8)
    return nrm


def build_raft():
    im = Image.open(os.path.join(RAW, "raft_root_gen/generated.jpg")).convert("RGBA")
    arr = key_magenta_arr(im)
    ys, xs = np.where(arr[:, :, 3] > 0)
    crop = Image.fromarray(arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1], "RGBA")

    # 精确量化到 96x31，保持枯木枝与细幡清晰连贯
    tw, th = 96, 31
    small = crop.resize((tw, th), Image.Resampling.BOX)
    sarr = np.array(small)
    # 细枝和旗杆阈值放宽到 85 以防止 1px 细线断裂
    sarr[sarr[:, :, 3] < 85, 3] = 0
    sarr[sarr[:, :, 3] >= 85, 3] = 255

    # 水平翻转：使槎首灯笼位于贴图左侧 (buv.x ~ 0.09)，完美适配 uBoatFlip = -1.0 (默认向右航行)
    sarr = sarr[:, ::-1, :].copy()

    # 生成自发光贴图（仅槎首暖黄纸灯笼区域：x < 18, 暖黄高亮像素）
    emi = np.zeros_like(sarr)
    r, g, b, a = sarr[:, :, 0], sarr[:, :, 1], sarr[:, :, 2], sarr[:, :, 3]
    xs_grid = np.arange(tw)[None, :]
    is_lamp = (a > 127) & (xs_grid < 18) & (r > 175) & (g > 95) & ((r.astype(int) - b.astype(int)) > 45)
    emi[is_lamp, 0] = np.clip(r[is_lamp] * 1.1, 0, 255).astype(np.uint8)
    emi[is_lamp, 1] = np.clip(g[is_lamp] * 1.0, 0, 255).astype(np.uint8)
    emi[is_lamp, 2] = np.clip(b[is_lamp] * 0.7, 0, 255).astype(np.uint8)
    emi[:, :, 3] = 255

    ly, lx = np.where(is_lamp)
    lamp_uv = (float(lx.mean()) / tw, float(ly.mean()) / th) if len(lx) else (0.09, 0.35)
    print(f"Raft {tw}x{th}, lamp UV (in flipped boat tex): ({lamp_uv[0]:.4f}, {lamp_uv[1]:.4f}), lamp px={len(lx)}")

    nrm = derive_normal(sarr)
    Image.fromarray(sarr, "RGBA").save(os.path.join(OUT, "boat_albedo.png"))
    Image.fromarray(nrm, "RGBA").save(os.path.join(OUT, "boat_normal.png"))
    Image.fromarray(emi, "RGBA").save(os.path.join(OUT, "boat_emissive.png"))


def extract_grid_cells(img_path, cols, rows):
    im = Image.open(img_path).convert("RGBA")
    arr = key_magenta_arr(im)
    H, W, _ = arr.shape
    cw, ch = W / cols, H / rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            x0, x1 = int(round(c * cw)), int(round((c + 1) * cw))
            y0, y1 = int(round(r * ch)), int(round((r + 1) * ch))
            sub = arr[y0:y1, x0:x1]
            ys, xs = np.where(sub[:, :, 3] > 0)
            if len(ys) == 0:
                cells.append((sub, (0, 0, 1, 1)))
            else:
                bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
                cells.append((sub[bbox[1]:bbox[3], bbox[0]:bbox[2]], bbox))
    return cells


def build_hero_sheet():
    idle_cells = extract_grid_cells(os.path.join(RAW, "sheet_idle_gen/generated.jpg"), 3, 2)
    fish_cells = extract_grid_cells(os.path.join(RAW, "sheet_fish_gen/generated.jpg"), 4, 2)
    sword_cells = extract_grid_cells(os.path.join(RAW, "sheet_sword_gen/generated.jpg"), 4, 3)

    # 基准身高：以迎风立姿帧 (idle_cells[3]) 的原图像素高度为基准缩放到 30px
    ref_h_idle = idle_cells[3][0].shape[0]
    ref_h_fish = fish_cells[0][0].shape[0]
    ref_h_sword = sword_cells[11][0].shape[0]
    scale_idle = 30.0 / ref_h_idle
    scale_fish = 30.0 / ref_h_fish
    scale_sword = 30.0 / ref_h_sword
    print(f"Scales: idle={scale_idle:.4f} (h={ref_h_idle}), fish={scale_fish:.4f} (h={ref_h_fish}), sword={scale_sword:.4f} (h={ref_h_sword})")

    all_frames = (
        [(c[0], scale_idle, 0) for c in idle_cells]       # 0..2 打坐, 3..5 迎风立姿
        + [(c[0], scale_fish, 0) for c in fish_cells]     # 6..13 甩竿垂钓
        + [(c[0], scale_sword, lift) for c, lift in zip(
            sword_cells,
            [0, 0, 0, 0, 0, 0, 5, 10, 4, 0, 0, 0],        # 20起跳+5px, 21最高点+10px, 22下劈+4px
        )]
    )

    CELL = 48
    N = len(all_frames)
    sheet = np.zeros((CELL, CELL * N, 4), dtype=np.uint8)
    preview_sheet = Image.new("RGBA", (CELL * N, CELL), (28, 36, 48, 255))

    for idx, (crop_arr, sc, lift_y) in enumerate(all_frames):
        ch, cw, _ = crop_arr.shape
        nw = max(1, int(round(cw * sc)))
        nh = max(1, int(round(ch * sc)))
        # 防止极端伸剑/竹竿超出 48x48
        fit = min(1.0, (CELL - 2) / max(nw, nh))
        nw = max(1, int(round(nw * fit)))
        nh = max(1, int(round(nh * fit)))
        pil = Image.fromarray(crop_arr, "RGBA").resize((nw, nh), Image.Resampling.BOX)
        parr = np.array(pil)
        parr[parr[:, :, 3] < 95, 3] = 0
        parr[parr[:, :, 3] >= 95, 3] = 255

        # 脚底水平锚定在 y = 46 - lift_y，水平居中于 24
        # 注意：存入引擎贴图时水平翻转以适配 uBoatFlip = -1.0 (默认面向右)
        parr_flip = parr[:, ::-1, :]
        y1 = max(nh, min(CELL - 1, 46 - lift_y))
        y0 = y1 - nh
        x0 = max(0, min(CELL - nw, (CELL - nw) // 2))
        sheet[y0:y1, idx * CELL + x0:idx * CELL + x0 + nw] = parr_flip

        # 预览接触表保持面向右方便肉眼审视
        preview_sheet.alpha_composite(Image.fromarray(parr, "RGBA"), (idx * CELL + x0, y0))

    nrm = derive_normal(sheet)
    Image.fromarray(sheet, "RGBA").save(os.path.join(OUT, "taoist_albedo.png"))
    Image.fromarray(nrm, "RGBA").save(os.path.join(OUT, "taoist_normal.png"))

    # 拼一个 2 行 x 13 列的 3x 放大接触表，方便高清晰审视全部 26 帧
    os.makedirs(PREVIEW, exist_ok=True)
    grid = Image.new("RGBA", (CELL * 13, CELL * 2), (24, 34, 46, 255))
    for i in range(N):
        tile = preview_sheet.crop((i * CELL, 0, (i + 1) * CELL, CELL))
        grid.paste(tile, ((i % 13) * CELL, (i // 13) * CELL))
    grid_3x = grid.resize((CELL * 13 * 3, CELL * 2 * 3), Image.Resampling.NEAREST)
    grid_3x.save(os.path.join(PREVIEW, "hero_26frames_contact.png"))
    print(f"Built taoist_albedo.png ({sheet.shape[1]}x{sheet.shape[0]}) and 26-frame contact sheet")


if __name__ == "__main__":
    build_raft()
    build_hero_sheet()
