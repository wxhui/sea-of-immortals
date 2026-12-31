"""将 NB3 生成的纯品红幕腾蛇原图精准去幕、清孤立杂点并打包为同密度 4 通道像素结构精灵 (216x162)。"""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/raw/tengshe_v2_gen/generated.jpg"
OUT = ROOT / "assets/sprites/tengshe_pack.png"
PREVIEW = Path("/Users/wangxiaohui/.gemini/antigravity/brain/93bc4f07-c026-40f8-8195-b47a4d6521c9/scratch/ui_verify/tengshe_cutout_preview.png")

TARGET_W, TARGET_H = 216, 162


def keep_largest_component(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    best_pixels = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or visited[y, x]:
                continue
            q = deque([(y, x)])
            visited[y, x] = True
            comp = []
            while q:
                cy, cx = q.popleft()
                comp.append((cy, cx))
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1),
                               (cy - 1, cx - 1), (cy - 1, cx + 1), (cy + 1, cx - 1), (cy + 1, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
            if len(comp) > len(best_pixels):
                best_pixels = comp
    out = np.zeros_like(mask, dtype=bool)
    for y, x in best_pixels:
        out[y, x] = True
    return out


def main() -> None:
    im = Image.open(SRC).convert("RGB")
    im_small = im.resize((TARGET_W, TARGET_H), Image.Resampling.BOX)
    arr = np.asarray(im_small, dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # 1. 精准品红幕识别 + 保留唯一最大连通域（彻底清除所有孤立浮尘杂点）
    magenta_score = np.minimum(r, b) - g
    fg = ~((magenta_score > 34.0) & (r > 105.0) & (b > 105.0))
    fg = keep_largest_component(fg)
    is_bg = ~fg
    alpha = fg.astype(np.uint8) * 255

    # 2. 清除边缘任何品红溢色
    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near_bg = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    fringe = fg & near_bg & (magenta_score > 4.0)
    r = np.where(fringe, np.minimum(r, g * 0.90), r)
    b = np.where(fringe, np.minimum(b, g * 1.02), b)

    # 3. 精准提取头部唯一淡金双瞳
    yy, xx = np.mgrid[0:TARGET_H, 0:TARGET_W]
    head_box = (xx >= 92) & (xx <= 126) & (yy >= 72) & (yy <= 98)
    eye_mask = head_box & fg & (r > 152.0) & (g > 132.0) & ((r - b) > 16.0)

    # 4. 精准 1px 脊背与双翼上缘受光边（紧邻上方天空像素 + 位于上半轮廓/脊背）
    top_exposed = pad[:-2, 1:-1] & fg
    left_top_exposed = pad[:-2, :-2] & fg
    luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    rim_mask = (~eye_mask) & fg & (
        (top_exposed & (yy < 105)) | (left_top_exposed & (yy < 75) & (xx > 85) & (xx < 155)) | (luma > 0.56)
    )

    # 5. 主体明暗量化为 4 阶干净层次（保留鳞片与羽翎细节，供着色器实时空气透视融合）
    shade = np.clip((luma - 0.17) / 0.33, 0.0, 1.0)
    shade_q = np.floor(shade * 3.99) / 3.0
    r_ch = np.where(is_bg, 0, np.round((0.14 + shade_q * 0.76) * 255.0)).astype(np.uint8)
    g_ch = np.where(rim_mask, 255, 0).astype(np.uint8)
    b_ch = np.where(eye_mask, 255, 0).astype(np.uint8)

    pack = np.stack([r_ch, g_ch, b_ch, alpha], axis=-1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pack, mode="RGBA").save(OUT, optimize=True)

    # 生成高辨识度纯像素预览（供 qa_gate 与人工审图）
    prev = np.zeros((TARGET_H, TARGET_W, 4), dtype=np.uint8)
    dark = np.array([34, 62, 74], dtype=np.float32)
    mid = np.array([86, 128, 142], dtype=np.float32)
    body = dark[None, None, :] + (mid - dark)[None, None, :] * shade_q[:, :, None]
    body = np.where(rim_mask[:, :, None], np.array([224, 232, 212]), body)
    body = np.where(eye_mask[:, :, None], np.array([255, 232, 138]), body)
    prev[:, :, :3] = np.clip(body, 0, 255).astype(np.uint8)
    prev[:, :, 3] = alpha
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(prev, mode="RGBA").resize((TARGET_W * 3, TARGET_H * 3), Image.Resampling.NEAREST).save(PREVIEW)

    print(f"Saved {OUT.name}: {OUT.stat().st_size:,} bytes | pixels={fg.sum()} | rim={rim_mask.sum()} | eyes={eye_mask.sum()}")


if __name__ == "__main__":
    main()
