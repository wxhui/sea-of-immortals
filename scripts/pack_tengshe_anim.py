#!/usr/bin/env python3
"""将 4x2 共 8 帧腾蛇振翅+吐息精灵表打包为 4 通道结构图 tengshe_pack.png (640x300)。
R = 4阶躯干明暗, G = 1px脊背/翼缘受光边, B = 金瞳与赤金龙息火焰高光核, A = 硬边剪影。
"""
import os
from collections import deque
import numpy as np
from PIL import Image

ROOT = "/Users/wangxiaohui/Documents/AI/project/little/sea-of-immortals"
SRC = os.path.join(ROOT, "assets/raw/v05_masters/sheet_tengshe_gen/generated.jpg")
OUT = os.path.join(ROOT, "assets/sprites/tengshe_pack.png")


def key_magenta(arr):
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_mag = (r > 145) & (b > 145) & (g < 125) & ((r - g) > 55) & ((b - g) > 55)
    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_mag[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_mag[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_mag[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    bg |= (r > 185) & (b > 185) & (g < 85)
    out = arr.astype(np.uint8)
    out[bg, 3] = 0
    fringe = (~bg) & (r > 135) & (b > 135) & ((r - g) > 35) & ((b - g) > 35)
    out[fringe, 3] = 0
    return out


def pack_cell(cell_rgba, cw=160, ch=150):
    small = Image.fromarray(cell_rgba, "RGBA").resize((cw, ch), Image.Resampling.BOX)
    arr = np.array(small)
    alpha = arr[:, :, 3] >= 95
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)

    # B 通道：双瞳 + 蓄能火球 + 炽烈赤金龙息火焰高光核（暖黄/橙金高亮）
    warm_glow = alpha & (r > 145) & (g > 85) & ((r - b) > 38)
    fire_core = alpha & (r > 205) & (g > 155) & ((r - b) > 25)
    glow_val = np.where(fire_core, 255, np.where(warm_glow, 185, 0)).astype(np.uint8)

    # R 通道：4 阶躯干明暗（量化干净像素色阶）
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    if np.any(alpha & ~warm_glow):
        vals = lum[alpha & ~warm_glow]
        lo, hi = np.percentile(vals, 8), np.percentile(vals, 94)
        norm = np.clip((lum - lo) / max(0.08, hi - lo), 0.0, 1.0)
    else:
        norm = lum
    shade = (np.floor(norm * 3.99) / 3.0 * 255.0).astype(np.uint8)

    # G 通道：1px 上缘迎光脊背/翼缘
    up_empty = np.zeros_like(alpha)
    up_empty[1:, :] = ~alpha[:-1, :]
    rim = (alpha & up_empty & ~warm_glow).astype(np.uint8) * 255

    packed = np.zeros((ch, cw, 4), dtype=np.uint8)
    packed[:, :, 0] = np.where(alpha, shade, 0)
    packed[:, :, 1] = rim
    packed[:, :, 2] = glow_val
    packed[:, :, 3] = np.where(alpha, 255, 0).astype(np.uint8)
    return packed


def main():
    im = Image.open(SRC).convert("RGBA")
    arr = key_magenta(np.array(im, dtype=np.int16))
    H, W, _ = arr.shape
    COLS, ROWS = 4, 2
    CW, CH = 160, 150
    out = np.zeros((CH * ROWS, CW * COLS, 4), dtype=np.uint8)
    for r in range(ROWS):
        for c in range(COLS):
            x0, x1 = int(round(c * W / COLS)), int(round((c + 1) * W / COLS))
            y0, y1 = int(round(r * H / ROWS)), int(round((r + 1) * H / ROWS))
            sub = arr[y0:y1, x0:x1]
            packed = pack_cell(sub, CW, CH)
            out[r * CH:(r + 1) * CH, c * CW:(c + 1) * CW] = packed
    Image.fromarray(out, "RGBA").save(OUT)
    print(f"Packed 8-frame tengshe_pack.png: {out.shape[1]}x{out.shape[0]} ({os.path.getsize(OUT):,} bytes)")


if __name__ == "__main__":
    main()
