#version 300 es
precision highp float;

uniform sampler2D uScene;     // 384x216 NEAREST 像素世界
uniform sampler2D uGlow;      // 384x216 LINEAR 自发光源遮罩
uniform vec2 uRes;            // 画布分辨率
uniform vec2 uWorldSize;      // 384, 216
uniform vec3 uCam;            // xy: 视野中心(0..1), z: 缩放 zoom (1.0 全景 ~ 1.48 精致近景)
uniform vec2 uSunPos;         // 天体在像素画布中的归一化坐标 (0..1)
uniform vec3 uRayColor;       // 体积光色
uniform vec3 uWaterTint;      // 水面深色基调
uniform vec3 uHighlightCol;   // 天象最亮奶油高光色
uniform float uTime;
uniform float uWorldX;
uniform float uHorizon;       // 水线归一化 y (148/216)
uniform float uWaveAmp;       // 浪高(逻辑像素)
uniform float uRays;          // 体积光强度
uniform float uBloom;         // 泛光强度
uniform float uMist;          // 雨雾弥散度
uniform float uStorm;         // 雷暴强度
uniform float uFlash;         // 闪电瞬亮
uniform float uCinematic;     // 电影宽广留白权重 (0..1)

out vec4 frag;

float sat(float x) { return clamp(x, 0.0, 1.0); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 与 JS weather.js 严格同源的 2D 横版波浪高度（单位：320x580 逻辑像素）
float waveHeight(float wx) {
  float w1 = sin(wx * 0.036 - uTime * 2.1) * 0.54;
  float w2 = sin(wx * 0.078 - uTime * 3.25 + 1.4) * 0.30;
  float w3 = sin(wx * 0.155 + uTime * 2.55 + 0.6) * 0.16;
  return (w1 + w2 + w3) * uWaveAmp;
}

// 将屏幕 UV 映射到 384x216 像素画布 UV（支持任意屏幕宽高比 cover 裁切 + 双态平滑缩放）
vec2 screenToWorldUV(vec2 suv) {
  float canvasAspect = uRes.x / max(1.0, uRes.y);
  float worldAspect = uWorldSize.x / uWorldSize.y;
  vec2 d = suv - 0.5;
  if (canvasAspect > worldAspect) {
    d.y *= worldAspect / canvasAspect;
  } else {
    d.x *= canvasAspect / worldAspect;
  }
  return uCam.xy + d / uCam.z;
}

// 多半径柔滑 HDR Bloom 采样（在粗像素上罩出克制高级的电影级空气光晕）
vec3 sampleBloom(vec2 uv) {
  vec2 texel = 1.0 / uWorldSize;
  vec3 acc = texture(uGlow, uv).rgb * 0.22;
  const float PI2 = 6.2831853;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * (PI2 / 8.0);
    vec2 dir = vec2(cos(a), sin(a));
    acc += texture(uGlow, uv + dir * texel * 2.8).rgb * 0.048;
    acc += texture(uGlow, uv + dir * texel * 6.8).rgb * 0.034;
    acc += texture(uGlow, uv + dir * texel * 13.5).rgb * 0.020;
  }
  return acc;
}

// 视频1标志性：前景空心像素圆环散景水珠/灵气微粒（在粗像素上营造镜头景深）
float pixelBokeh(vec2 pixPos, float time) {
  float acc = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float seed = hash12(vec2(fi * 13.7, 4.1));
    float speedX = -(5.5 + seed * 9.0) * (1.0 + uStorm * 1.1);
    float speedY = 2.8 + hash12(vec2(fi, 9.2)) * 5.2;
    vec2 pos = vec2(
      mod(hash12(vec2(fi, 1.3)) * 360.0 + time * speedX - uWorldX * 0.22, 360.0) - 20.0,
      mod(hash12(vec2(fi, 2.7)) * 590.0 + time * speedY, 590.0) - 10.0
    );
    // 像素对齐的圆环（空心像素气泡质感，完全复刻视频1）
    vec2 pSnap = floor(pixPos);
    vec2 cSnap = floor(pos);
    float r = 2.4 + hash12(vec2(fi, 5.5)) * 3.2;
    float d = length(pSnap - cSnap);
    float ring = smoothstep(r + 0.9, r + 0.1, d) * smoothstep(r - 1.35, r - 0.55, d);
    float fill = smoothstep(r, 0.0, d) * 0.18;
    float twinkle = 0.45 + 0.55 * sin(time * (1.4 + seed * 2.0) + fi * 3.1);
    acc += (ring * 0.65 + fill) * twinkle;
  }
  return acc * (0.14 + uStorm * 0.28 + uMist * 0.22 + uCinematic * 0.12);
}

void main() {
  vec2 suv = gl_FragCoord.xy / uRes;
  suv.y = 1.0 - suv.y; // y=0 在屏幕顶部，与 2D Canvas 坐标系一致
  vec2 uv = screenToWorldUV(suv);

  // 像素坐标对齐（保证底图像素绝对锐利不模糊）
  vec2 pix = uv * uWorldSize;
  vec2 snapUV = (floor(pix) + 0.5) / uWorldSize;
  float wx = uWorldX + (pix.x - uWorldSize.x * 0.5);
  float horizonPx = uHorizon * uWorldSize.y + waveHeight(wx);

  vec3 col;
  vec3 bloom = vec3(0.0);

  if (pix.y < horizonPx) {
    // === 天空、仙山、单桅小渔舟与奇观主体 ===
    col = texture(uScene, clamp(snapUV, 0.001, 0.999)).rgb;
    bloom = sampleBloom(clamp(uv, 0.001, 0.999));
  } else {
    // === 实时像素级海面碎裂倒影 + 日月锯齿波光柱 ===
    float row = floor(pix.y);
    float wd = max(0.0, row - horizonPx);
    float depthNorm = sat(wd / (uWorldSize.y - horizonPx));

    // 多频横向像素行错位（暴风雨时错位更剧烈）
    float wAmp = (1.6 + depthNorm * 6.5) * (0.7 + uWaveAmp * 0.28);
    float shift = sin(row * 0.62 - uTime * 3.4 + wx * 0.025) * wAmp
                + sin(row * 1.45 + uTime * 4.8) * (wAmp * 0.42);
    // 垂直轻微波浪压缩拉伸
    float reflY = horizonPx - wd * (0.94 + 0.14 * sin(row * 0.35 - uTime * 2.6));
    vec2 reflPix = vec2(pix.x + shift, clamp(reflY, 1.0, horizonPx - 1.0));
    vec2 reflSnapUV = (floor(reflPix) + 0.5) / uWorldSize;

    vec3 reflScene = texture(uScene, clamp(reflSnapUV, 0.001, 0.999)).rgb;
    vec3 reflGlow = sampleBloom(clamp(reflPix / uWorldSize, 0.001, 0.999));

    // 深海吸光衰减：近水线倒影清晰，下方自然沉入墨海承托底部 UI
    float fade = exp(-depthNorm * 1.95) * 0.76;
    vec3 seaBase = mix(uWaterTint * 0.80, uWaterTint * 0.18, depthNorm);
    // 逐行暗色水波切缝（复刻视频1漆黑海面被横波切开的质感）
    float chopBand = sin(row * 0.85 - uTime * 3.8 + sin(pix.x * 0.045 + uTime) * 2.2);
    float rippleMask = smoothstep(-0.25, 0.55, chopBand);
    col = mix(seaBase, reflScene * (0.72 + 0.28 * rippleMask), fade);

    // 船灯/仙亭火光在漆黑海面的碎裂跳动倒影（视频1灵魂！）
    float sparkRow = smoothstep(0.05, 0.75, sin(row * 1.3 - uTime * 5.2 + pix.x * 0.08));
    col += reflGlow * (0.55 + 0.85 * sparkRow) * exp(-depthNorm * 1.1) * uBloom;

    // 日月波光柱（视频2灵魂：顶部窄、底部宽、逐行锯齿跳动的像素光条！）
    float sunPxX = uSunPos.x * uWorldSize.x;
    float colWidth = 4.5 + depthNorm * 22.0;
    float jitter = sin(row * 1.15 - uTime * 2.9) * (3.0 + depthNorm * 9.0)
                 + cos(row * 2.4 + uTime * 4.1) * (1.8 + depthNorm * 4.5);
    float distCol = abs((floor(pix.x) - sunPxX) + jitter * 0.45);
    float barNoise = hash12(vec2(row, floor(uTime * 5.5)));
    float barEdge = colWidth * (0.45 + 0.55 * sin(row * 0.92 + uTime * 3.2) * 0.5 + 0.35 * barNoise);
    float glitter = step(distCol, barEdge) * step(0.28, sin(row * 1.65 - uTime * 4.2 + barNoise * 4.0) * 0.5 + 0.5);
    float sunVis = (1.0 - uStorm * 0.78) * (1.0 - uMist * 0.48);
    col = mix(col, uHighlightCol, glitter * 0.88 * sunVis * (1.0 - depthNorm * 0.25));

    // 水面局部非周期细碎浪脊高光（告别整齐贴片横条，复刻视频1暗海细碎银丝）
    float rowSeed = hash12(vec2(row, floor(pix.x / 18.0)));
    float n1 = sin(pix.x * 0.055 - uTime * 2.2 + row * 0.43 + rowSeed * 6.28);
    float n2 = sin(pix.x * 0.13 + uTime * 3.1 - row * 0.87);
    float crestLine = step(0.88 - uStorm * 0.11, n1 * 0.62 + n2 * 0.38) * step(0.42, rowSeed);
    col = mix(col, uHighlightCol, crestLine * (0.28 + uStorm * 0.36) * (0.35 + 0.65 * (1.0 - depthNorm)));

    // 紧贴动态水线边缘的细微高光过渡
    float seam = exp(-wd * 0.85);
    col += uHighlightCol * seam * (0.08 + uStorm * 0.12);

    // 水面也透出一丝柔和漫反射泛光
    bloom = reflGlow * 0.32 * exp(-depthNorm * 1.6);
  }

  // === 1. 现代柔滑 HDR Bloom 叠加 ===
  col += bloom * uBloom * 0.78;

  // === 2. 斜向电影级动态体积光柱（复刻视频1右上方 34° 斜切光束，带云隙细暗纹）===
  if (uRays > 0.02) {
    // 沿 34° 斜向投影坐标
    float beamCoord = suv.x * 0.82 + suv.y * 0.56;
    float drift = uTime * 0.018 + uWorldX * 0.00018;
    float shaft1 = pow(sat(sin((beamCoord - drift) * 21.0) * 0.5 + 0.5), 3.2);
    float shaft2 = pow(sat(sin((beamCoord + drift * 0.6) * 37.0 + 1.9) * 0.5 + 0.5), 4.5);
    float shaft3 = pow(sat(sin((beamCoord - drift * 1.4) * 11.5 - 0.8) * 0.5 + 0.5), 2.0);
    // 强光集中在右上方并斜贯至中景渔舟与海面
    float envelope = smoothstep(0.02, 0.62, suv.x) * smoothstep(0.96, 0.08, suv.y);
    float shafts = (shaft1 * 0.52 + shaft2 * 0.28 + shaft3 * 0.36) * envelope;
    // 底部水线以下体积光渐隐
    float aboveWater = smoothstep(horizonPx + 24.0, horizonPx - 12.0, pix.y);
    col += uRayColor * shafts * uRays * (0.16 + 0.18 * aboveWater + uFlash * 0.22);
  }

  // === 3. 烟波雨雾与海面低垂薄霭 ===
  if (uMist > 0.02) {
    float mistH = exp(-abs(pix.y - horizonPx) / (26.0 + uMist * 24.0));
    float mistDrift = 0.75 + 0.25 * sin(suv.x * 7.0 - uTime * 0.35);
    col = mix(col, uRayColor * 0.72, mistH * mistDrift * uMist * 0.32);
  }

  // === 4. 前景像素化镜头散景圆环（复刻视频1风雪水汽气泡光斑）===
  float bokeh = pixelBokeh(pix, uTime);
  col += mix(uHighlightCol, uRayColor, 0.5) * bokeh * 0.45;

  // === 5. 雷霆闪电瞬时照亮全屏 + 电影胶片柔和暗角 ===
  col += vec3(0.75, 0.88, 1.0) * uFlash * 0.22;
  vec2 vpos = suv - 0.5;
  float vig = 1.0 - dot(vpos, vpos) * (0.52 + uCinematic * 0.28 + uStorm * 0.22);
  col *= sat(vig);

  // 轻微暖色电影色调映射，防止高亮过曝发白死板
  col = col / (1.0 + col * 0.18);
  frag = vec4(sat(col.r), sat(col.g), sat(col.b), 1.0);
}
