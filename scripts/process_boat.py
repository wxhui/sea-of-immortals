"""从 NB3 品红幕像素原图精准抠图、修补细绳与舱窗、派生 Albedo / Normal / Emissive 三张贴图。"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/raw/boat_gen/generated.jpg"
OUT_DIR = ROOT / "assets/sprites"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def process():
    im = Image.open(SRC).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    # 1. 识别品红幕（含缆绳/铁笼/窗洞中的封闭品红）
    magenta_score = np.minimum(r, b) - g
    is_bg = (magenta_score > 82.0) & (r > 135.0) & (b > 135.0)
    alpha = (~is_bg).astype(np.float32)

    # 清理 JPEG 压缩在品红边留下的偏紫软过渡像素，但尽量保护 1-2px 细绳索不断裂
    pad = np.pad(is_bg, 1, mode="constant", constant_values=True)
    near_bg = (
        pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:] |
        pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
    )
    soft_mag = near_bg & (~is_bg) & (magenta_score > 22.0)
    alpha[soft_mag] = 0.0

    # 对剩余可见像素强力去品红溢色（把缆绳与边缘任何残余洋红压回暗棕麻绳色，避开火盆与尾红灯）
    vis = alpha > 0.5
    h0, w0 = arr.shape[:2]
    yy0, xx0 = np.mgrid[0:h0, 0:w0]
    u0, v0 = xx0 / float(w0), yy0 / float(h0)
    in_fire_or_lantern = (
        ((u0 > 0.14) & (u0 < 0.22) & (v0 > 0.54) & (v0 < 0.72)) |
        ((u0 > 0.81) & (u0 < 0.88) & (v0 > 0.55) & (v0 < 0.72))
    )
    # 细缆绳和帆边容易吸到品红（表现为红蓝偏高或明显偏洋红）
    excess_mag = np.maximum(0.0, np.minimum(r, b) - g - 6.0)
    rope_red_spill = vis & (~in_fire_or_lantern) & ((r - g) > 22.0) & (v0 < 0.70) & (u0 > 0.25)
    despill_mask = vis & (~in_fire_or_lantern) & ((excess_mag > 0.0) | rope_red_spill)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    arr[despill_mask, 0] = np.clip(lum[despill_mask] * 0.96, 0, 255)
    arr[despill_mask, 1] = np.clip(lum[despill_mask] * 0.88, 0, 255)
    arr[despill_mask, 2] = np.clip(lum[despill_mask] * 0.76, 0, 255)

    arr[..., 3] = alpha * 255.0
    arr[~vis, :3] = 0.0

    # 2. 紧凑裁剪（留 4px 安全边）
    ys, xs = np.where(vis)
    y0, y1 = max(0, ys.min() - 4), min(h0, ys.max() + 5)
    x0, x1 = max(0, xs.min() - 4), min(w0, xs.max() + 5)
    cropped = Image.fromarray(arr[y0:y1, x0:x1].astype(np.uint8), "RGBA")

    # 3. 规整到 300px 宽，完整保留细缆绳与丰富海事细节
    target_w = 300
    target_h = max(1, round(cropped.height * target_w / cropped.width))
    small = cropped.resize((target_w, target_h), Image.Resampling.BOX)
    s_arr = np.array(small, dtype=np.float32)

    # 略收紧实心阈值并二次清理残余洋红，确保 0 品红噪点
    mask = s_arr[..., 3] >= 122.0
    frac = np.clip(s_arr[..., 3] / 255.0, 0.42, 1.0)
    for ch in range(3):
        s_arr[mask, ch] = np.clip(s_arr[mask, ch] / frac[mask], 0, 255)
    s_arr[..., 3] = np.where(mask, 255.0, 0.0)
    s_arr[~mask, :3] = 0.0

    # 对降采样后边缘任何偏品红/粉紫像素强行压成暗木棕
    sr0, sg0, sb0 = s_arr[..., 0], s_arr[..., 1], s_arr[..., 2]
    any_mag = mask & ((np.minimum(sr0, sb0) - sg0) > 12.0)
    slum = 0.299 * sr0 + 0.587 * sg0 + 0.114 * sb0
    s_arr[any_mag, 0] = np.clip(slum[any_mag] * 0.9, 0, 255)
    s_arr[any_mag, 1] = np.clip(slum[any_mag] * 0.82, 0, 255)
    s_arr[any_mag, 2] = np.clip(slum[any_mag] * 0.70, 0, 255)

    h, w = target_h, target_w
    yy, xx = np.mgrid[0:h, 0:w]
    u = xx / float(w)
    v = yy / float(h)

    # 补填乌篷正门格栅里被抠穿的小窗洞为深暖船舱内壁（消除门内白空洞）
    door_hole = (~mask) & (u > 0.52) & (u < 0.562) & (v > 0.735) & (v < 0.798)
    s_arr[door_hole] = [92.0, 56.0, 28.0, 255.0]
    mask = s_arr[..., 3] > 128.0

    # 剥离船首原本画死的静态道士（保留左侧吊灯杆 x<=54 与右侧缆绳 x>=82 及船舷 y>=165）
    # 这样船体与独立四态道士完全解耦，不会重影！
    static_taoist = (
        ((xx >= 50) & (xx <= 81) & (yy >= 122) & (yy <= 161)) |
        ((xx >= 55) & (xx <= 76) & (yy >= 162) & (yy <= 164)) |
        ((xx >= 61) & (xx <= 70) & (yy == 165))
    )
    s_arr[static_taoist] = [0.0, 0.0, 0.0, 0.0]
    mask = s_arr[..., 3] > 128.0

    # 先提取船首火盆发光区域（供夜晚动态点灯），随后把 Albedo 里画死的橙色火焰压成暗铁炭盆，确保白天彻底熄灯！
    sr_raw, sg_raw, sb_raw = s_arr[..., 0].copy(), s_arr[..., 1].copy(), s_arr[..., 2].copy()
    bow_fire = mask & (u > 0.035) & (u < 0.088) & (v > 0.605) & (v < 0.70) & (sr_raw > 140) & (sr_raw > sb_raw + 35)
    # 火盆上方的纯火舌像素擦掉（免得白天熄灯时浮着一团灰烟舌），只留铁笼与炭底
    flame_tip = bow_fire & (v < 0.658)
    s_arr[flame_tip] = [0.0, 0.0, 0.0, 0.0]
    coal_base = bow_fire & (~flame_tip)
    s_arr[coal_base, 0] = 52.0
    s_arr[coal_base, 1] = 44.0
    s_arr[coal_base, 2] = 38.0
    mask = s_arr[..., 3] > 128.0

    albedo_path = OUT_DIR / "boat_albedo.png"
    Image.fromarray(s_arr.astype(np.uint8), "RGBA").save(albedo_path)

    # 4. 派生 2D 法线贴图（让 2D 点光源照出木板与帆布立体起伏！）
    gray = (0.299 * s_arr[..., 0] + 0.587 * s_arr[..., 1] + 0.114 * s_arr[..., 2]) / 255.0
    gp = np.pad(gray, 1, mode="edge")
    gx = (gp[1:-1, 2:] - gp[1:-1, :-2]) * 2.8
    gy = (gp[2:, 1:-1] - gp[:-2, 1:-1]) * 2.8
    nx, ny, nz = -gx, -gy, np.ones_like(gx) * 0.82
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    n_img = np.zeros_like(s_arr, dtype=np.uint8)
    n_img[..., 0] = np.clip((nx / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 1] = np.clip((ny / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 2] = np.clip((nz / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    n_img[..., 3] = np.where(mask, 255, 0).astype(np.uint8)
    Image.fromarray(n_img, "RGBA").save(OUT_DIR / "boat_normal.png")

    # 5. 极其精准的自发光贴图（只点亮真实灯芯与小窗，绝不溢出到竹篷屋顶！）
    sr, sg, sb = s_arr[..., 0], s_arr[..., 1], s_arr[..., 2]
    em = np.zeros((h, w, 4), dtype=np.uint8)

    # 船首铁笼火盆（保留炭盆底热核，由夜间着色器动态燃起焰心）
    # 船尾朱红纸灯笼（u: 0.955..0.995, v: 0.60..0.69）
    stern_red = mask & (u > 0.955) & (u < 0.998) & (v > 0.60) & (v < 0.695) & (sr > 90) & (sr > sg + 25)
    # 缆绳上的两盏冷白小作业灯（精准锁定灯体小范围）
    lamp1 = mask & (u > 0.818) & (u < 0.844) & (v > 0.655) & (v < 0.705) & (gray > 0.42)
    lamp2 = mask & (u > 0.888) & (u < 0.914) & (v > 0.635) & (v < 0.688) & (gray > 0.42)
    # 乌篷门窗与两扇小窗洞微弱暖灯（严格限制在窗框高度 v: 0.735..0.798，绝不碰屋顶！）
    win1 = mask & (u > 0.522) & (u < 0.558) & (v > 0.74) & (v < 0.795) & (sr > 75) & (sr > sb + 20)
    win2 = mask & (u > 0.618) & (u < 0.672) & (v > 0.742) & (v < 0.792) & (sr > 88) & (sr > sb + 22)
    win3 = mask & (u > 0.715) & (u < 0.764) & (v > 0.742) & (v < 0.792) & (sr > 88) & (sr > sb + 22)

    em[bow_fire] = [255, 206, 98, 255]
    em[stern_red] = [240, 56, 50, 255]
    em[lamp1 | lamp2] = [208, 240, 255, 255]
    em[win1 | win2 | win3] = [235, 146, 58, 255]

    # 6. 像素级刚柔分离帆布柔性权重（写入 em 的 G 通道，在 u > 0.25 区域完全不与船首火盆冲突！）
    # 硬木桅杆 (x: 127..141) 与所有暗褐横竹骨/缆绳 (lum < 126) 严格锁定为 0.0 刚体，绝不扭曲！
    lum_albedo = 0.299 * sr + 0.587 * sg + 0.114 * sb
    in_sail_zone = mask & (u > 0.35) & (u < 0.67) & (v > 0.06) & (v < 0.64)
    is_mast = (xx >= 127) & (xx <= 141)
    is_cloth = in_sail_zone & (~is_mast) & (lum_albedo >= 126.0)
    # 距离最近刚体(桅杆/竹骨/透明边)越远，帆布越能轻微鼓风；紧贴木杆处严格为 0，杜绝拉扯锯齿
    dist_cloth = distance_transform_edt(is_cloth)
    flex = np.clip((dist_cloth - 1.0) / 8.5, 0.0, 1.0)
    flex = gaussian_filter(flex, sigma=1.1) * is_cloth.astype(np.float32)
    flex = np.clip(flex / max(1e-5, float(flex.max())), 0.0, 1.0)
    # 存入 em 的 G 通道（仅在 u > 0.25 帆区写入，完全保留船首火盆 RGB）
    sail_write = (u > 0.25) & (v < 0.66)
    em[sail_write, 1] = np.clip(flex[sail_write] * 255.0, 0, 255).astype(np.uint8)
    em[sail_write, 3] = 255

    Image.fromarray(em, "RGBA").save(OUT_DIR / "boat_emissive.png")

    # 保存一张刚柔遮罩可视化调试图用于肉眼检查（绿=柔性帆布，原图=刚体）
    dbg = s_arr.copy()
    dbg[..., 1] = np.clip(dbg[..., 1] * (1.0 - flex * 0.6) + 255.0 * flex * 0.85, 0, 255)
    dbg[..., 0] = np.clip(dbg[..., 0] * (1.0 - flex * 0.7), 0, 255)
    Image.fromarray(dbg.astype(np.uint8), "RGBA").save(OUT_DIR / "boat_flex_debug.png")

    # 精确测量桅杆顶端坐标（供着色器挂迎风飘带）
    mast_ys, mast_xs = np.where(mask & (xx >= 128) & (xx <= 138) & (yy < 40))
    mast_top = (round(float(mast_xs[mast_ys == mast_ys.min()].mean()) / w, 4), round(float(mast_ys.min()) / h, 4))

    def center_of(m):
        ys_, xs_ = np.where(m)
        if len(xs_) == 0:
            return None
        return (round(float(xs_.mean()) / w, 4), round(float(ys_.mean()) / h, 4), int(len(xs_)))

    print(f"Saved {albedo_path.name}: {w}x{h}, mast_top={mast_top}")
    print("bow_fire:", center_of(bow_fire))
    print("stern_red:", center_of(stern_red))
    print("lamp1:", center_of(lamp1), "lamp2:", center_of(lamp2))
    print("wins:", center_of(win1 | win2 | win3))


if __name__ == "__main__":
    process()
