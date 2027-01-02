#!/usr/bin/env python3
"""抠除纯品红背景、定量缩放至目标像素规格，并生成 220x390 竖屏实机比例预览图。"""
import os
import sys
import numpy as np
from PIL import Image
from collections import deque

def key_magenta(img_path):
    im = Image.open(img_path).convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # 品红判定：R 和 B 显著高于 G
    is_mag = (r > 150) & (b > 150) & (g < 120) & ((r - g) > 60) & ((b - g) > 60)

    # 四边洪水填充外背景 + 内部纯品红孔洞也清理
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

    # 内部强品红孔洞也扣掉
    strong_mag = (r > 190) & (b > 190) & (g < 80)
    bg |= strong_mag

    out = arr.astype(np.uint8)
    out[bg, 3] = 0

    # 去边缘品红溢色（把偏品红的半边缘像素钳制回中性或清零）
    fringe = (~bg) & (r > 140) & (b > 140) & ((r - g) > 35) & ((b - g) > 35)
    out[fringe, 3] = 0

    # 紧裁切
    ys, xs = np.where(out[:, :, 3] > 0)
    if len(ys) == 0:
        raise RuntimeError(f"Empty cutout for {img_path}")
    crop = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return Image.fromarray(crop, "RGBA")


def quantize_pixel(im, target_w=None, target_h=None):
    w, h = im.size
    if target_w and not target_h:
        target_h = max(1, round(h * target_w / w))
    elif target_h and not target_w:
        target_w = max(1, round(w * target_h / h))
    # 先用 BOX 降采样再二值化 alpha，保留清晰像素边缘
    small = im.resize((target_w, target_h), Image.Resampling.BOX)
    arr = np.array(small)
    arr[arr[:, :, 3] < 120, 3] = 0
    arr[arr[:, :, 3] >= 120, 3] = 255
    return Image.fromarray(arr, "RGBA")


def main():
    raft_raw = sys.argv[1]
    hero_raw = sys.argv[2]
    out_dir = sys.argv[3]
    os.makedirs(out_dir, exist_ok=True)

    raft_cut = key_magenta(raft_raw)
    hero_cut = key_magenta(hero_raw)

    raft_px = quantize_pixel(raft_cut, target_w=96)
    hero_px = quantize_pixel(hero_cut, target_h=30)

    raft_px.save(os.path.join(out_dir, "raft_96w.png"))
    hero_px.save(os.path.join(out_dir, "hero_30h.png"))
    print(f"raft_px: {raft_px.size}, hero_px: {hero_px.size}")

    # 合成 220x390 竖屏实机画幅预览（上方天空渐变 + 海平线58% + 深海 + 排筏 + 侠客）
    W, H = 220, 390
    horizon = int(H * 0.56)
    canvas = Image.new("RGBA", (W, H))
    px = canvas.load()
    for y in range(H):
        if y < horizon:
            t = y / horizon
            r = int(46 + (165 - 46) * (t ** 1.4))
            g = int(96 + (205 - 96) * (t ** 1.4))
            b = int(146 + (208 - 146) * (t ** 1.4))
        else:
            t = (y - horizon) / (H - horizon)
            r = int(92 + (18 - 92) * (t ** 0.7))
            g = int(148 + (62 - 148) * (t ** 0.7))
            b = int(166 + (98 - 166) * (t ** 0.7))
        for x in range(W):
            px[x, y] = (r, g, b, 255)

    # 排筏坐落海平线下方偏中
    rx = (W - raft_px.width) // 2
    ry = horizon + 34 - raft_px.height + 10
    canvas.alpha_composite(raft_px, (rx, ry))

    # 主角站在排筏中偏右空甲板上
    hx = rx + int(raft_px.width * 0.52) - hero_px.width // 2
    hy = ry + raft_px.height - 9 - hero_px.height
    canvas.alpha_composite(hero_px, (hx, hy))

    # 放大 3x 方便肉眼审视
    preview_3x = canvas.resize((W * 3, H * 3), Image.Resampling.NEAREST)
    preview_3x.save(os.path.join(out_dir, "v05_master_mockup_3x.png"))
    print("Saved mockup:", os.path.join(out_dir, "v05_master_mockup_3x.png"))

if __name__ == "__main__":
    main()
