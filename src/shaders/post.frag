#version 300 es
precision highp float;

uniform sampler2D uScene;     // 低清锐利像素世界（竖屏 320x620 / 横屏 580x280）
uniform sampler2D uGlow;      // 线性自发光遮罩
uniform vec2 uRes;            // 屏幕画布分辨率
uniform vec2 uWorldSize;      // 当前逻辑像素宽高
uniform vec3 uCam;            // xy: 视野中心, z: 缩放 zoom
uniform vec2 uSunPos;         // 天体归一化坐标
uniform vec3 uRayColor;       // 体积光与天际薄霭色
uniform vec3 uWaterTint;      // 深海色基调
uniform vec3 uHighlightCol;   // 天象最亮高光色
uniform float uTime;
uniform float uWorldX;
uniform float uHorizon;       // 笔直海天交界线归一化 y (~0.70)
uniform float uBoatLine;      // 中景孤舟吃水线归一化 y (地平线前方，形成三层纵深！)
uniform float uWaveAmp;       // 浪高(逻辑像素)
uniform float uRays;
uniform float uBloom;
uniform float uMist;
uniform float uStorm;
uniform float uFlash;
uniform float uCinematic;

out vec4 frag;

float sat(float x) { return clamp(x, 0.0, 1.0); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 仅用于中景与近景大浪的波高函数（远处地平线保持 100% 笔直水平！）
float foreWave(float wx, float amp) {
  float w1 = sin(wx * 0.022 - uTime * 2.4) * 0.58;
  float w2 = sin(wx * 0.051 - uTime * 3.5 + 2.1) * 0.28;
  float w3 = sin(wx * 0.105 + uTime * 2.8) * 0.14;
  return (w1 + w2 + w3) * amp;
}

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

vec3 sampleBloom(vec2 uv) {
  vec2 texel = 1.0 / uWorldSize;
  vec3 acc = texture(uGlow, uv).rgb * 0.22;
  const float PI2 = 6.2831853;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * (PI2 / 8.0);
    vec2 dir = vec2(cos(a), sin(a));
    acc += texture(uGlow, uv + dir * texel * 2.6).rgb * 0.048;
    acc += texture(uGlow, uv + dir * texel * 6.4).rgb * 0.034;
    acc += texture(uGlow, uv + dir * texel * 12.8).rgb * 0.020;
  }
  return acc;
}

// 前景空心像素圆环散景（视频1标志性镜头景深水汽/微尘）
float pixelBokeh(vec2 pixPos, float time) {
  float acc = 0.0;
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float seed = hash12(vec2(fi * 13.7, 4.1));
    float speedX = -(5.0 + seed * 8.5) * (1.0 + uStorm * 1.1);
    float speedY = 2.6 + hash12(vec2(fi, 9.2)) * 4.8;
    vec2 span = uWorldSize + vec2(32.0, 20.0);
    vec2 pos = vec2(
      mod(hash12(vec2(fi, 1.3)) * span.x + time * speedX - uWorldX * 0.22, span.x) - 16.0,
      mod(hash12(vec2(fi, 2.7)) * span.y + time * speedY, span.y) - 10.0
    );
    vec2 pSnap = floor(pixPos);
    vec2 cSnap = floor(pos);
    float r = 2.2 + hash12(vec2(fi, 5.5)) * 2.8;
    float d = length(pSnap - cSnap);
    float ring = smoothstep(r + 0.9, r + 0.1, d) * smoothstep(r - 1.35, r - 0.55, d);
    float fill = smoothstep(r, 0.0, d) * 0.16;
    float twinkle = 0.45 + 0.55 * sin(time * (1.3 + seed * 2.0) + fi * 3.1);
    acc += (ring * 0.62 + fill) * twinkle;
  }
  return acc * (0.12 + uStorm * 0.28 + uMist * 0.20 + uCinematic * 0.10);
}

void main() {
  vec2 suv = gl_FragCoord.xy / uRes;
  suv.y = 1.0 - suv.y;
  vec2 uv = screenToWorldUV(suv);

  vec2 pix = uv * uWorldSize;
  vec2 snapUV = (floor(pix) + 0.5) / uWorldSize;

  // === 核心透视原则 ===
  // 1. 远方海天交界线(horizonPx) 100% 笔直水平，绝不扭弯！
  // 2. 主角小船在中景航道(boatPx)航行，在它下方形成清晰的水平切碎倒影！
  // 3. 屏幕最底端叠加一层视差更快(1.65x)、更暗的近景大浪墙(forePx)，把机位锁死在低角度平视！
  float horizonPx = floor(uHorizon * uWorldSize.y);
  float boatPx = floor(uBoatLine * uWorldSize.y);
  float seaH = max(16.0, uWorldSize.y - horizonPx);

  vec3 col;
  vec3 bloom = vec3(0.0);

  if (pix.y < horizonPx) {
    // === 天空、海天溶色地平带、稀疏远岛、奇观与船身上半 ===
    col = texture(uScene, clamp(snapUV, 0.001, 0.999)).rgb;
    bloom = sampleBloom(clamp(uv, 0.001, 0.999));
  } else {
    float row = floor(pix.y);
    float wd = max(0.0, row - horizonPx);
    float depthNorm = sat(wd / seaH);

    // 真实低机位平视透视深度 z（远密近疏，纯水平展开，绝不斜切！）
    float perspZ = 1.0 / max(depthNorm + 0.075, 0.075);

    // 读取像素画布直出（水线以下只有船身下半截、船底白水线与雨滴涟漪带 alpha > 0！）
    vec4 direct = texture(uScene, clamp(snapUV, 0.001, 0.999));
    vec3 directGlow = sampleBloom(clamp(uv, 0.001, 0.999));

    // 海面倒影镜像基准轴：中景航道下方以 boatPx 倒映船身与灯火，远海带以 horizonPx 倒映天幕与远岛
    float mirrorAxis = row > boatPx + 4.0 ? boatPx + 4.0 : horizonPx;
    float mirrorDist = max(0.0, row - mirrorAxis);

    // 纯水平横向像素行错位（按透视距离远细近宽，彻底消灭斜条纹！）
    float hShiftAmp = (0.8 + depthNorm * 5.2) * (0.65 + uWaveAmp * 0.25);
    float hShift = sin(perspZ * 2.2 - uTime * 2.8) * hShiftAmp
                 + sin(row * 1.35 + uTime * 4.2) * (hShiftAmp * 0.35);
    float reflY = clamp(mirrorAxis - mirrorDist * (0.92 + 0.08 * sin(perspZ * 1.8 - uTime * 2.2)), 1.0, mirrorAxis - 1.0);
    vec2 reflPix = vec2(pix.x + hShift, reflY);
    vec2 reflSnapUV = (floor(reflPix) + 0.5) / uWorldSize;

    vec4 reflRaw = texture(uScene, clamp(reflSnapUV, 0.001, 0.999));
    // 若倒影落入透明远海区，则改采笔直地平线上方天色，确保倒影丝滑不断层
    vec3 reflScene = reflRaw.a > 0.25 ? reflRaw.rgb : texture(uScene, vec2(clamp(reflSnapUV.x, 0.001, 0.999), clamp((horizonPx - 1.5 - mirrorDist * 0.65) / uWorldSize.y, 0.002, uHorizon - 0.003))).rgb;
    vec3 reflGlow = sampleBloom(clamp(reflPix / uWorldSize, 0.001, 0.999));

    // 纯水平透视波带明暗（严格水平条纹，远密近疏，一眼就是浩瀚平视大海！）
    float horizWave = sin(perspZ * 3.1 - uTime * 2.5);
    float horizFine = sin(perspZ * 6.8 + uTime * 3.4);
    float waveBand = smoothstep(-0.35, 0.65, horizWave * 0.68 + horizFine * 0.32);

    // 海天一色渐变：靠近笔直地平线融入天际雾色，向近景逐渐沉入深邃墨海
    vec3 horizonColor = mix(uWaterTint * 1.25, uRayColor * 0.68, 0.42);
    vec3 deepSea = uWaterTint * 0.22;
    vec3 seaBase = mix(horizonColor, deepSea, pow(depthNorm, 0.68));
    float reflFade = exp(-depthNorm * 1.75) * (0.68 + 0.22 * waveBand);
    col = mix(seaBase, reflScene * (0.72 + 0.28 * waveBand), reflFade);

    // 船灯与奇观光晕在海面的水平碎裂倒影（严格按水平行闪烁！）
    float sparkRow = smoothstep(0.05, 0.78, sin(perspZ * 4.5 - uTime * 4.8) * 0.6 + sin(row * 1.6 - uTime * 3.2) * 0.4);
    col += reflGlow * (0.50 + 0.88 * sparkRow) * exp(-depthNorm * 1.15) * uBloom;

    // 日月垂直波光柱（顶部极窄紧接笔直地平线，向下透视渐宽，纯水平锯齿光条！）
    float sunPxX = uSunPos.x * uWorldSize.x;
    float colWidth = 2.2 + pow(depthNorm, 0.85) * 19.0;
    float jitter = sin(perspZ * 3.6 - uTime * 2.8) * (1.8 + depthNorm * 7.0)
                 + cos(row * 2.1 + uTime * 3.9) * (1.2 + depthNorm * 3.5);
    float distCol = abs((floor(pix.x) - sunPxX) + jitter * 0.42);
    float rowRnd = hash12(vec2(row, floor(uTime * 5.0)));
    float barEdge = colWidth * (0.42 + 0.46 * (sin(perspZ * 2.9 + uTime * 3.0) * 0.5 + 0.5) + 0.24 * rowRnd);
    float glitter = step(distCol, barEdge) * step(0.32, sin(perspZ * 5.2 - uTime * 3.8 + rowRnd * 3.5) * 0.5 + 0.5);
    float sunVis = (1.0 - uStorm * 0.78) * (1.0 - uMist * 0.52);
    col = mix(col, uHighlightCol, glitter * 0.86 * sunVis * (1.0 - depthNorm * 0.22));

    // 纯水平细碎微浪高光丝（严格水平，按透视距离远细近疏，绝不斜切！）
    float segId = floor((floor(pix.x) + uWorldX * (0.25 + depthNorm * 0.9)) / (6.0 + depthNorm * 18.0));
    float segRnd = hash12(vec2(row, segId));
    float crest = step(0.92 - uStorm * 0.08, segRnd) * smoothstep(0.45, 0.88, horizWave);
    col = mix(col, uHighlightCol, crest * (0.22 + uStorm * 0.32) * (0.4 + 0.6 * (1.0 - depthNorm)));

    // 紧贴笔直海天交界线的极柔海天溶色薄雾（先融远海，再叠中景船身，让船清晰浮于海雾之前！）
    float horizonMist = exp(-wd * 0.22);
    col = mix(col, horizonColor, horizonMist * (0.42 + uMist * 0.34));

    // 用精确 Alpha 通道覆盖中景船体下半截、船底白水线与水面雨滴涟漪（彻底零网格穿帮！）
    col = mix(col, direct.rgb, direct.a);
    bloom = mix(reflGlow * 0.26 * exp(-depthNorm * 1.5), directGlow, direct.a);

    // === 第 5 层：近景压景暗浪墙（视差 1.65x，位于海面下三分之一，清晰勾出低机位平视纵深！）===
    float foreBaseY = horizonPx + seaH * 0.62;
    float foreWX = pix.x + uWorldX * 1.65;
    float foreTopY = floor(foreBaseY + foreWave(foreWX, 2.8 + uWaveAmp * 1.15));
    if (row >= foreTopY) {
      float fDepth = sat((row - foreTopY) / max(10.0, uWorldSize.y - foreTopY));
      vec3 foreDark = mix(uWaterTint * 0.30, uWaterTint * 0.08, fDepth);
      float ridgeRim = step(row, foreTopY + 0.5) * (0.20 + uStorm * 0.26 + uFlash * 0.35);
      col = mix(foreDark, uHighlightCol, ridgeRim);
      bloom *= 0.22;
    }
  }

  // === 现代电影光影叠加 ===
  col += bloom * uBloom * 0.76;

  // 34° 斜向体积光柱（辽阔天空中的神圣丁达尔光束）
  if (uRays > 0.02) {
    float beamCoord = suv.x * 0.80 + suv.y * 0.58;
    float drift = uTime * 0.016 + uWorldX * 0.00016;
    float shaft1 = pow(sat(sin((beamCoord - drift) * 20.0) * 0.5 + 0.5), 3.4);
    float shaft2 = pow(sat(sin((beamCoord + drift * 0.6) * 35.0 + 1.9) * 0.5 + 0.5), 4.6);
    float shaft3 = pow(sat(sin((beamCoord - drift * 1.3) * 11.0 - 0.8) * 0.5 + 0.5), 2.2);
    float envelope = smoothstep(0.0, 0.64, suv.x) * smoothstep(0.92, 0.06, suv.y);
    float shafts = (shaft1 * 0.52 + shaft2 * 0.26 + shaft3 * 0.34) * envelope;
    float aboveWater = smoothstep(horizonPx + 20.0, horizonPx - 14.0, pix.y);
    col += uRayColor * shafts * uRays * (0.12 + 0.20 * aboveWater + uFlash * 0.20);
  }

  // 天水交界薄霭（雨雾模式更朦胧孤寂）
  if (uMist > 0.02) {
    float mistH = exp(-abs(pix.y - horizonPx) / (24.0 + uMist * 34.0));
    float mistDrift = 0.78 + 0.22 * sin(suv.x * 6.0 - uTime * 0.3);
    col = mix(col, uRayColor * 0.70, mistH * mistDrift * uMist * 0.34);
  }

  // 前景像素散景水汽圆环
  float bokeh = pixelBokeh(pix, uTime);
  col += mix(uHighlightCol, uRayColor, 0.5) * bokeh * 0.42;

  // 雷霆全屏瞬亮 + 电影暗角 + 柔和色调映射
  col += vec3(0.75, 0.88, 1.0) * uFlash * 0.22;
  vec2 vpos = suv - 0.5;
  float vig = 1.0 - dot(vpos, vpos) * (0.48 + uCinematic * 0.26 + uStorm * 0.20);
  col *= sat(vig);
  col = col / (1.0 + col * 0.16);

  frag = vec4(sat(col.r), sat(col.g), sat(col.b), 1.0);
}
