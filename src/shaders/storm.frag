#version 300 es
precision highp float;

// === 沧溟寻仙 V2 · 透视海浪 / 动帆风力 / 立体阳光 / 独立四态道士 / 分形雷雨 ===
uniform sampler2D uAlbedo;     // 300x201 空甲板精雕古舟
uniform sampler2D uNormal;     // 300x201 古舟法线
uniform sampler2D uEmissive;   // 300x201 古舟自发光遮罩
uniform sampler2D uTaoistAlb;  // 1248x48 披发浪客 26 帧动作精灵表 (0-2坐 3-5立 6-13钓 14-25剑法)
uniform sampler2D uTaoistNrm;  // 1248x48 浪客法线
uniform sampler2D uKunAnim;    // 288x300 远处深渊巨鲲剪影 3 帧精灵表
uniform sampler2D uTengshe;    // 216x162 远海腾蛇巨物 4 通道结构精灵 (R明暗 G脊背受光 B双瞳 A剪影)

uniform vec2 uRes;
uniform vec2 uLogical;
uniform vec4 uBoatRect;        // xy: 船中心(逻辑像素), zw: 船精灵宽高
uniform float uBoatPitch;
uniform float uBoatFlip;       // -1.0 默认船首朝右, 1.0 朝左
uniform float uHorizonPx;
uniform float uWorldX;
uniform float uTime;
uniform float uFlash;
uniform float uBoltArc;
uniform float uBoltX;
uniform float uBoltSeed;
uniform float uCinematic;
uniform float uWind;           // 实时风力 + 阵风 (0.2..1.4)
uniform float uPose;           // 0=立, 1=坐, 2=卧, 3=钓
uniform float uDive;           // 0=常态天海, 1=垂钓下摇海底剖面
uniform vec4 uOmen;            // x:远空微暗(0..1), y:横向飞掠进度(0..1), z:淡金侧瞳(0..1), w:延迟余波(0..1)
uniform vec4 uOmenEx;          // x:振翅帧号(0..3), y:飞行方向(+1左->右 / -1右->左), z:克制微仰(0..1), w:保留
uniform vec4 uGearVis;         // x:佩剑品阶, y:槎首灵灯品阶, z:功法品阶, w:鱼篓/护舟品阶 (0..4)
uniform float uMoonPhase;      // 随机月相 (0..1: 峨眉/上弦/盈凸/满月/亏凸/下弦/残月)

// 六大天象实时插值光色参数
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyLow;
uniform vec3 uCloudHi;
uniform vec3 uCloudLo;
uniform vec3 uMistCol;
uniform vec3 uWaterFar;
uniform vec3 uWaterNear;
uniform vec3 uCrestCol;
uniform vec3 uAmbCol;
uniform vec3 uRimCol;
uniform vec3 uSunCol;
uniform vec4 uSunCfg;          // xy: 天体 UV, z: 半径, w: isMoon
uniform vec4 uEnvA;            // x: lamp(仅夜亮), y: farDark, z: rain, w: mist
uniform vec4 uEnvB;            // x: stars, y: storm, z: waveAmp, w: vig
uniform float uSunGlow;        // 白昼/日出/日落阳光普照度

out vec4 frag;

float sat(float x) { return clamp(x, 0.0, 1.0); }

// 4x4 Bayer 有序抖动阈值（0..1），用于像素限色色阶平滑过渡
float bayer4(vec2 p) {
  int x = int(mod(floor(p.x), 4.0));
  int y = int(mod(floor(p.y), 4.0));
  int idx = y * 4 + x;
  float m = 0.0;
  if (idx == 0) m = 0.0;   else if (idx == 1) m = 8.0;  else if (idx == 2) m = 2.0;  else if (idx == 3) m = 10.0;
  else if (idx == 4) m = 12.0; else if (idx == 5) m = 4.0; else if (idx == 6) m = 14.0; else if (idx == 7) m = 6.0;
  else if (idx == 8) m = 3.0;  else if (idx == 9) m = 11.0; else if (idx == 10) m = 1.0; else if (idx == 11) m = 9.0;
  else if (idx == 12) m = 15.0; else if (idx == 13) m = 7.0; else if (idx == 14) m = 13.0; else m = 5.0;
  return (m + 0.5) / 16.0;
}

float ditherStep(float t, float levels, vec2 px) {
  float v = sat(t) * levels;
  float b = bayer4(px);
  return clamp(floor(v + (b - 0.5) * 0.85) / levels, 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float a = 0.5, sum = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return sum;
}

// 槎首灵灯品阶光色（0凡暖橙 -> 1灵碧青 -> 2玄冰蓝 -> 3仙玄紫 -> 4神鎏金）
vec3 lampTierCol(float lv) {
  if (lv > 3.5) return vec3(1.18, 0.94, 0.36);
  if (lv > 2.5) return vec3(0.86, 0.44, 1.08);
  if (lv > 1.5) return vec3(0.36, 0.74, 1.15);
  if (lv > 0.5) return vec3(0.48, 0.96, 0.68);
  return vec3(1.05, 0.52, 0.17);
}

// 佩剑品阶剑光色（0凡寒白 -> 1灵青锋 -> 2玄寒雷 -> 3仙紫霄 -> 4神鎏金）
vec3 swordTierCol(float lv) {
  if (lv > 3.5) return vec3(1.0, 0.88, 0.44);
  if (lv > 2.5) return vec3(0.86, 0.62, 1.0);
  if (lv > 1.5) return vec3(0.52, 0.84, 1.0);
  if (lv > 0.5) return vec3(0.56, 0.98, 0.78);
  return vec3(0.86, 0.95, 1.0);
}

vec2 worldToBoatUV(vec2 p) {
  vec2 d = p - uBoatRect.xy;
  float c = cos(-uBoatPitch), s = sin(-uBoatPitch);
  vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  r.x *= uBoatFlip;
  return r / uBoatRect.zw + 0.5;
}

vec2 boatUVToWorld(vec2 buv) {
  vec2 r = (buv - 0.5) * uBoatRect.zw;
  r.x *= uBoatFlip;
  float c = cos(uBoatPitch), s = sin(uBoatPitch);
  return uBoatRect.xy + vec2(r.x * c - r.y * s, r.x * s + r.y * c);
}

// 像素分档立体受光（明/中/暗 3 档 + 锐利轮廓光，保住固有色、告别柔焦喷枪感！）
vec3 applySurfaceLighting(vec3 alb, vec3 nrm, vec2 p, vec2 buv, vec2 fireP, float flicker, float isSail) {
  float topMask = step(0.45, 1.0 - buv.y);
  // 中性基础环境光（保住温润木色与青灰道袍，不被环境强行染脏）
  vec3 baseAmb = mix(vec3(0.46, 0.50, 0.56), uAmbCol * 1.65, 0.58);
  vec3 light = baseAmb * (0.78 + 0.28 * topMask);

  // 1. 太阳/月光 3 档离散分档受光（暗 0.52 / 中 0.92 / 亮 1.28）
  if (dot(uSunCol, uSunCol) > 0.001) {
    vec2 sunPx = uSunCfg.xy * uLogical;
    vec2 toSun2 = sunPx - p;
    vec3 sunDir = normalize(vec3(toSun2, 42.0));
    float ndl = max(0.0, dot(nrm, sunDir));
    float sunDirSign = sign(uSunCfg.x - (uBoatRect.x / uLogical.x));
    float sideAlign = ((buv.x - 0.5) * uBoatFlip) * sunDirSign;
    float shadeVal = ndl * 0.65 + (sideAlign * 0.5 + 0.5) * 0.35;
    // 3 档明暗阶梯
    float band = shadeVal > 0.64 ? 1.28 : (shadeVal > 0.36 ? 0.90 : 0.54);
    vec3 sunTint = mix(vec3(1.0), normalize(uSunCol + vec3(0.001)) * 1.65, 0.48);
    float sunStrength = (uSunCfg.w > 0.5) ? 0.55 : (0.72 + 0.25 * uSunGlow);
    light += sunTint * band * sunStrength * 0.62;

    // 1px 迎光锐利轮廓光（仅最受光边缘跃升 1 档）
    float rim = max(0.0, dot(normalize(vec3(nrm.xy, 0.22)), normalize(vec3(toSun2, 10.0))));
    if (rim > 0.78 && topMask > 0.5) {
      light += uRimCol * (0.32 + 0.28 * uSunGlow);
    }
    // 帆布微透光（受风呼吸时在 2 档间起伏）
    if (isSail > 0.01 && uSunGlow > 0.05) {
      float sailBand = step(0.50, ndl);
      light += sunTint * isSail * uSunGlow * (0.14 + 0.14 * sailBand);
    }
  }

  // 2. 夜间槎首灵灯 5 档干净阶梯衰减（光色与照亮半径随灵灯品阶同步蜕变！）
  float lamp = uEnvA.x;
  if (lamp > 0.01) {
    vec2 dFire = fireP - p;
    float distFire = length(dFire);
    float lampRadius = 26.0 + uGearVis.y * 4.5;
    float rawAtt = 1.0 / (1.0 + pow(distFire / lampRadius, 2.05));
    float fireTier = rawAtt < 0.12 ? 0.0 : floor(rawAtt * 5.0 + 0.5) / 5.0;
    float ndlFire = step(0.12, dot(nrm, normalize(vec3(dFire, 18.0)))) * 0.45 + 0.55;
    light += lampTierCol(uGearVis.y) * 2.15 * fireTier * ndlFire * flicker * lamp;
  }

  // 3. 雷霆双闪
  if (uFlash > 0.01) {
    light += vec3(1.10, 1.32, 1.68) * uFlash * (0.45 + 0.55 * step(0.2, nrm.y));
  }

  vec3 lit = alb * light;
  // 暗夜船尾自然压暗 1 档，凸显船首孤灯焦点
  float farDark = step(0.62, buv.x) * 0.5 + step(0.82, buv.x) * 0.5;
  lit *= (1.0 - farDark * uEnvA.y * 0.85 * (1.0 - uFlash * 0.85));
  return lit;
}

// 苍劲枯木根雕扁舟（96x31 原生粗像素，100% 刚性清晰不扭曲）
vec4 shadeBoat(vec2 p, vec2 fireP, float flicker) {
  vec2 buv = worldToBoatUV(p);
  if (buv.x < 0.0 || buv.x > 1.0 || buv.y < 0.0 || buv.y > 1.0) return vec4(0.0);

  vec2 sampleUV = buv;
  vec2 texDim = vec2(96.0, 31.0);
  vec2 snapBuv = (floor(sampleUV * texDim) + 0.5) / texDim;
  vec4 alb = texture(uAlbedo, snapBuv);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uNormal, snapBuv).rgb * 2.0 - 1.0;
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, sampleUV, fireP, flicker, 0.0);

  // 夜间点亮槎首枯枝纸灯暖核（随灵灯品阶实时变色）
  float lamp = uEnvA.x;
  if (lamp > 0.02) {
    vec3 emi = texture(uEmissive, snapBuv).rgb;
    vec3 lCol = lampTierCol(uGearVis.y);
    float onlyBowLamp = step(sampleUV.x, 0.18) * lamp;
    lit += emi * onlyBowLamp * (lCol * 1.85) * (0.85 + 0.20 * flicker);

    float fStep = floor(uTime * 8.0);
    float fJit = (hash12(vec2(fStep, 3.1)) - 0.5) * 0.8;
    vec2 fOff = floor(p) - floor(fireP + vec2(fJit, 0.0));
    float flameDist = length(fOff * vec2(1.2, 0.9));
    if (flameDist < 1.8) {
      lit = mix(lit, lCol * 1.95, 0.72 * lamp);
      if (flameDist < 0.9) lit = mix(lCol * 2.1, vec3(2.4, 2.35, 2.2), 0.55);
    }
  }
  return vec4(lit, 1.0);
}

// 硬边像素飘带（严格对齐 1px 美术网格，零柔边抗锯齿）
vec4 evalRibbon(vec2 p, vec2 anchorP, float lenPx, float baseW, float phaseOff, vec3 baseTint, vec2 fireP, float flicker) {
  float dir = uBoatFlip;
  vec2 ip = floor(p);
  vec2 ap = floor(anchorP);
  float dx = (ip.x - ap.x) * dir;
  if (dx < 0.0 || dx > lenPx) return vec4(0.0);
  float t = sat(dx / max(1.0, lenPx));
  float droop = mix(lenPx * 0.28, lenPx * 0.05, sat(uWind)) * (t * t);
  float waveAmp = (0.55 + 1.45 * uWind) * pow(t, 1.1);
  float wave = sin(uTime * (5.2 + uWind * 5.8) - t * 6.4 + phaseOff) * waveAmp;
  float ribbonY = floor(ap.y + droop + wave + 0.5);
  float halfW = floor(baseW * mix(1.0, 0.3, t) + 0.35);
  if (abs(ip.y - ribbonY) > halfW) return vec4(0.0);

  vec3 nrm = vec3(0.0, -0.3, 0.95);
  vec2 buv = worldToBoatUV(p);
  vec3 lit = applySurfaceLighting(baseTint, nrm, p, buv, fireP, flicker, 0.65);
  return vec4(lit, 1.0);
}

// 1:1 同密度披发浪客 26 帧动作精灵（1248x48，48x48 单格严格对齐 96x31 枯木扁舟像素！）
vec4 shadeTaoist(vec2 p, vec2 fireP, float flicker, out vec2 rodBaseWorld, out vec2 rodTipWorld, out vec2 scarfAnchorWorld) {
  int frameIdx = clamp(int(floor(uPose + 0.5)), 0, 25);
  bool isFish = (frameIdx >= 6 && frameIdx <= 13);
  // 立于枯木扁舟中偏右平整甲板（垂钓时前移一步靠近槎首）
  vec2 footBuv = isFish ? vec2(0.40, 0.72) : vec2(0.47, 0.72);
  // 1:1 像素密度：48 美术像素 / 31 舟高，48 美术像素 / 96 舟宽
  float cellH = 48.0 / 31.0;
  float cellW = 48.0 / 96.0;

  // 水上垂钓竹竿尖端世界坐标（用于挂载细银丝鱼线）
  vec2 tipOff = frameIdx == 8  ? vec2(11.0, -18.0)
              : frameIdx == 9  ? vec2(14.0, -15.0)
              : frameIdx == 12 ? vec2(10.0, -26.0)
              : frameIdx == 13 ? vec2(-6.0, -34.0)
              :                  vec2(11.0, -17.0);
  vec2 footW = floor(boatUVToWorld(footBuv));
  rodBaseWorld = footW;
  rodTipWorld = footW + vec2(-uBoatFlip * tipOff.x, tipOff.y);
  scarfAnchorWorld = footW;

  vec2 buv = worldToBoatUV(p);
  vec2 cellUV = vec2(
    (buv.x - footBuv.x) / cellW + 0.5,
    0.9583 - (footBuv.y - buv.y) / cellH
  );
  if (cellUV.x < 0.0 || cellUV.x > 1.0 || cellUV.y < 0.0 || cellUV.y > 1.0) return vec4(0.0);

  vec2 pxInCell = floor(cellUV * 48.0) + 0.5;
  vec2 sheetUV = vec2((float(frameIdx) * 48.0 + pxInCell.x) / 1248.0, pxInCell.y / 48.0);
  vec4 alb = texture(uTaoistAlb, sheetUV);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uTaoistNrm, sheetUV).rgb * 2.0 - 1.0;
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, buv, fireP, flicker, 0.0);

  // 打坐吐纳灵气微光（随功法品阶显色增强）
  if (frameIdx <= 2 && (uEnvB.x > 0.2 || uSunGlow > 0.2 || uGearVis.z > 0.5)) {
    float aura = step(0.18, 0.36 - length(cellUV - vec2(0.5, 0.72))) * (0.5 + 0.5 * sin(uTime * 2.1));
    vec3 qiCol = swordTierCol(uGearVis.z);
    lit += qiCol * aura * (0.16 + 0.07 * uGearVis.z);
  }
  return vec4(lit, 1.0);
}

// 合成苍劲枯木扁舟 + 26 帧披发浪客 + 水上垂钓银丝鱼线 + 演武剑光弧
vec4 shadeVessel(vec2 p, vec2 fireP, float flicker, bool drawLine) {
  vec4 boat = shadeBoat(p, fireP, flicker);
  vec2 ip = floor(p);
  vec4 outCol = boat;

  vec2 rodBase, rodTip, scarfAnchor;
  vec4 taoist = shadeTaoist(p, fireP, flicker, rodBase, rodTip, scarfAnchor);
  outCol = mix(outCol, taoist, taoist.a);

  int frameIdx = clamp(int(floor(uPose + 0.5)), 0, 25);

  // 演武剑光弧（横斩 16-17 / 挑剑 19 / 凌空重劈 22，颜色与锋芒宽度随佩剑品阶实时蜕变！）
  if (drawLine && (frameIdx == 16 || frameIdx == 17 || frameIdx == 19 || frameIdx == 22)) {
    vec2 rel = ip - rodBase;
    rel.x *= (-uBoatFlip);
    float arcW = 1.05 + min(0.55, uGearVis.x * 0.14);
    float arcHit = 0.0;
    if (frameIdx == 16 || frameIdx == 17) {
      float r = length((rel - vec2(6.0, -13.0)) * vec2(0.65, 1.55));
      arcHit = step(abs(r - 12.0), arcW) * step(2.0, rel.x);
    } else if (frameIdx == 19) {
      float r = length((rel - vec2(4.0, -16.0)) * vec2(0.85, 0.85));
      arcHit = step(abs(r - 13.0), arcW) * step(0.0, rel.x) * step(rel.y, -8.0);
    } else if (frameIdx == 22) {
      float r = length((rel - vec2(7.0, -18.0)) * vec2(1.15, 0.72));
      arcHit = step(abs(r - 14.0), arcW + 0.15) * step(3.0, rel.x);
    }
    if (arcHit > 0.5) {
      vec3 slashCol = mix(swordTierCol(uGearVis.x), vec3(1.0, 0.98, 0.90), 0.18 * uSunGlow);
      outCol = mix(outCol, vec4(slashCol, 1.0), 0.88 * (1.0 - taoist.a * 0.55));
    }
  }

  // 水上垂钓细银丝鱼线（挥竿落水至提竿阶段 9..12，绝不再切海底！）
  if (drawLine && frameIdx >= 9 && frameIdx <= 12) {
    vec2 waterHit = floor(vec2(rodTip.x - uBoatFlip * (24.0 + sin(uTime * 1.4) * 1.5), uHorizonPx + 24.0));
    if (ip.y >= rodTip.y && ip.y <= waterHit.y) {
      float t = sat((ip.y - rodTip.y) / max(1.0, waterHit.y - rodTip.y));
      float tension = frameIdx == 12 ? 0.35 : (2.2 + uWind * 2.2);
      float sag = sin(t * 3.14159) * tension * uBoatFlip;
      float lineX = floor(mix(rodTip.x, waterHit.x, t) + sag + 0.5);
      if (abs(ip.x - lineX) < 0.6) {
        vec3 lineCol = mix(vec3(0.72, 0.84, 0.94), vec3(0.98, 0.90, 0.74), uSunGlow);
        if (uEnvA.x > 0.1) lineCol += vec3(0.65, 0.40, 0.16) * step(length(p - fireP), 28.0) * uEnvA.x;
        outCol = mix(outCol, vec4(lineCol, 1.0), 0.75 * (1.0 - outCol.a * 0.7));
      }
    }
  }
  return outCol;
}

// 细腻像素繁星（严格 1px 方格 + 轻微闪烁 + 偶划流星）
vec3 starField(vec2 pix, float horizonPx) {
  float starsAmt = uEnvB.x;
  if (starsAmt < 0.01 || pix.y >= horizonPx - 4.0) return vec3(0.0);
  float skyMask = smoothstep(horizonPx - 4.0, horizonPx * 0.14, pix.y);
  vec2 ip = floor(pix);
  // 稀疏 1px 像素星点（直接对齐美术网格）
  float h = hash12(ip + vec2(13.7, 29.3));
  float star = 0.0;
  if (h > 0.992) {
    float tw = 0.55 + 0.45 * step(0.45, fract(uTime * (0.4 + fract(h * 53.0) * 0.9) + h * 19.0));
    star = tw * (0.55 + 0.45 * fract(h * 31.0));
  }
  // 极低频夜空流星（每 11 秒划过一次斜向 6px 亮尾）
  float mCycle = mod(uTime + 2.5, 11.0);
  if (mCycle < 0.85) {
    float mt = mCycle / 0.85;
    vec2 mHead = vec2(uLogical.x * (0.85 - mt * 0.42), uLogical.y * (0.10 + mt * 0.14));
    vec2 d = ip - floor(mHead);
    float along = dot(d, normalize(vec2(1.0, -0.35)));
    float perp = abs(dot(d, normalize(vec2(0.35, 1.0))));
    if (along > 0.0 && along < 9.0 && perp < 0.75) {
      star = max(star, (1.0 - along / 9.0) * sin(mt * 3.14159) * 1.4);
    }
  }
  vec3 tint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.94, 0.82), step(0.65, fract(h * 19.0)));
  return tint * star * 1.25 * starsAmt * skyMask;
}

// 圆润像素日月（半整数圆半径消除平边与六边形；太阳炽白→暖金→赤橘无十字假芒；月亮为东方清冷弯月）
vec4 pixelCelestial(vec2 pix, float horizonPx) {
  float radN = uSunCfg.z;
  if (radN < 0.002 || pix.y >= horizonPx + 1.0) return vec4(0.0);
  // 像素中心对齐 + 半整数半径（N + 0.35）确保离散像素圆四边圆润无长平边
  vec2 center = floor(uSunCfg.xy * uLogical) + 0.5;
  float radPx = max(6.35, floor(radN * uLogical.y) + 0.35);
  vec2 d = (floor(pix) + 0.5) - center;
  float dist = length(d);
  if (dist > radPx) return vec4(0.0);

  // 星夜真实球面随机月相（峨眉/上弦/盈凸/满月/亏凸/下弦/残月，暗面 100% 透明透出繁星，绝无圆形背景盘！）
  if (uSunCfg.w > 0.5) {
    vec2 nxy = d / radPx;
    float nz = sqrt(max(0.0, 1.0 - dot(nxy, nxy)));
    float phi = mix(0.22 * 3.14159, 1.78 * 3.14159, fract(uMoonPhase));
    vec3 sunDir = normalize(vec3(sin(phi), -0.14, -cos(phi)));
    float lit = dot(vec3(nxy.x, nxy.y, nz), sunDir);
    if (lit <= 0.04) return vec4(0.0);
    float mare = step(0.58, vnoise(d * 0.34 + vec2(2.3, 4.1)));
    float limb = smoothstep(0.04, 0.24, lit);
    vec3 brightMoon = mix(vec3(0.76, 0.85, 0.94), vec3(0.96, 0.98, 1.00), limb);
    brightMoon = mix(brightMoon, vec3(0.78, 0.86, 0.93), mare * 0.32);
    return vec4(brightMoon, 1.0);
  }

  // 远景炽日：纯圆 3 阶热色温日轮（炽白心 -> 耀金中圈 -> 暖橘日轮边缘，零出戏十字光束！）
  float nr = dist / radPx;
  vec3 coreCol = vec3(1.00, 0.99, 0.91);
  vec3 midCol  = mix(vec3(1.00, 0.83, 0.38), uSunCol * 0.88, 0.38);
  vec3 edgeCol = mix(vec3(0.98, 0.48, 0.16), uSunCol * 0.72, 0.32);
  vec3 sunDisk = nr < 0.55 ? coreCol : (nr < 0.84 ? midCol : edgeCol);
  return vec4(sunDisk, 1.0);
}

// 定期掠过日月前方的像素飞鸟群（3-4 只 3px 振翅剪影鸟）
float pixelBirds(vec2 pix, float horizonPx) {
  if (uEnvB.y > 0.4) return 0.0;
  vec2 ip = floor(pix);
  float cycle = 16.0;
  float t = mod(uTime + 3.0, cycle);
  if (t > 12.0) return 0.0;
  float prog = t / 12.0;
  float baseX = mix(uLogical.x + 24.0, -24.0, prog);
  float baseY = uSunCfg.y * uLogical.y + sin(prog * 6.283) * 4.0 - 2.0;
  float hit = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 bp = floor(vec2(
      baseX + fi * 7.5 + sin(fi * 2.7) * 3.0,
      baseY + (fi - 1.5) * 4.2 + sin(uTime * 2.0 + fi * 1.9) * 1.5
    ));
    vec2 d = ip - bp;
    if (abs(d.x) <= 2.0 && abs(d.y) <= 1.0) {
      float flap = step(0.5, fract(uTime * 3.2 + fi * 0.27));
      // 展翅 'v' 与平翅 '-' 2 帧像素动画
      bool body = (d.x == 0.0 && d.y == 0.0);
      bool wing = (abs(d.x) == 1.0 && d.y == (flap > 0.5 ? -1.0 : 0.0))
               || (abs(d.x) == 2.0 && d.y == (flap > 0.5 ? -1.0 : 1.0));
      if (body || wing) hit = 1.0;
    }
  }
  return hit * step(pix.y, horizonPx - 6.0);
}

// 硬边错落像素云朵（完全独立于天空绝对高度飘移，绝不跟随太阳；自然流经日轮前方时边缘泛暖金光）
vec4 pixelClouds(vec2 pix, float horizonPx) {
  if (pix.y >= horizonPx - 4.0) return vec4(0.0);
  vec2 ip = floor(pix);
  float wx1 = ip.x + uWorldX * 0.05 + uTime * 1.35;
  float wx2 = ip.x + uWorldX * 0.11 + uTime * 2.30;
  float wx3 = ip.x + uWorldX * 0.16 + uTime * 3.05;

  // 云层 1：高空疏朗断开的小云团（固定天空 24% 高度）
  float band1 = exp(-pow((ip.y - horizonPx * 0.24) / (horizonPx * 0.10), 2.0));
  float break1 = smoothstep(0.32, 0.72, vnoise(vec2(wx1 * 0.011 + 4.1, 2.3)));
  float n1 = fbm(vec2(wx1 * 0.026, ip.y * 0.16)) * (0.65 + 0.35 * break1);
  float c1 = step(0.64, n1 * 0.84 + band1 * 0.22);

  // 云层 2：中空舒展浮云（固定天空 48% 高度，自由流过天空）
  float band2 = exp(-pow((ip.y - horizonPx * 0.48) / (horizonPx * 0.11), 2.0));
  float break2 = smoothstep(0.30, 0.70, vnoise(vec2(wx2 * 0.015 + 13.7, 5.9)));
  float n2 = fbm(vec2(wx2 * 0.032 + 19.3, ip.y * 0.22 + 7.1)) * (0.66 + 0.34 * break2);
  float c2 = step(0.65, n2 * 0.82 + band2 * 0.23);

  // 云层 3：低空远纱薄云（固定天空 66% 高度，与太阳位置完全独立，日出/日落时偶尔自然掠过日轮）
  float band3 = exp(-pow((ip.y - horizonPx * 0.66) / (horizonPx * 0.08), 2.0));
  float break3 = smoothstep(0.36, 0.74, vnoise(vec2(wx3 * 0.014 + 6.4, 9.2)));
  float n3 = fbm(vec2(wx3 * 0.034 + 3.2, ip.y * 0.24 + 1.4)) * (0.55 + 0.45 * break3);
  float c3 = step(0.62, n3 * 0.80 + band3 * 0.24);

  float cloud = max(max(c1 * 0.72, c2), c3 * 0.82);
  if (cloud < 0.05) return vec4(0.0);

  // 仅用于受光着色（绝不改变云的形状或位置！）：飘过日月附近时给云镶上暖金/银白透光边
  float sunRim = 0.0;
  float overSun = 0.0;
  if (uSunCfg.z > 0.002) {
    vec2 sunC = floor(uSunCfg.xy * uLogical) + 0.5;
    float radPx = max(6.35, floor(uSunCfg.z * uLogical.y) + 0.35);
    float dSun = length((ip + 0.5 - sunC) * vec2(0.76, 1.0));
    sunRim = exp(-dSun / (radPx * 2.5)) * uSunGlow;
    overSun = smoothstep(radPx * 1.15, radPx * 0.65, length(ip + 0.5 - sunC));
  }

  float hi = step(0.70, max(n1 * 0.84 + band1 * 0.22, n2 * 0.82 + band2 * 0.23));
  vec3 cLo = mix(uSkyMid * 0.88, uSkyLow * 0.74, 0.38);
  vec3 cHi = mix(uSkyLow * 0.78, uCloudHi * 1.02, 0.58);
  vec3 cCol = mix(cLo, cHi, hi);
  vec3 rimTint = uSunCfg.w > 0.5 ? vec3(0.74, 0.88, 1.0) : vec3(1.0, 0.78, 0.42);
  cCol = mix(cCol, rimTint, sat(sunRim * 0.58));
  float alpha = cloud * (0.42 + 0.26 * max(c2, c3)) * mix(1.0, 0.74, overSun);
  return vec4(cCol, alpha);
}

// 巡航参照物：极淡融入海雾的远海像素仙岛、礁石与偶现孤塔（每 ~24 秒缓缓向左掠过，营造真实航速感！）
float distantIsland(vec2 pix) {
  float period = 360.0;
  float wx = pix.x + uWorldX * 0.16 + 110.0;
  float seg = floor(wx / period);
  float lx = mod(wx, period) - period * 0.5;
  float h = hash12(vec2(seg, 11.7));
  if (h < 0.24) return 0.0;
  float span = 28.0 + hash12(vec2(seg, 3.1)) * 32.0;
  float u = lx / span;
  if (abs(u) > 1.25) return 0.0;
  float peak = (6.0 + hash12(vec2(seg, 5.9)) * 8.5) * (1.0 - uCinematic * 0.15);
  // 双峰仙屿 / 孤礁形态变化
  float profile = exp(-u * u * 3.6) * peak + exp(-pow((u - 0.42) * 3.4, 2.0)) * peak * 0.52;
  // 极低概率在主峰上加一座 3px 细长远海孤塔剪影
  if (h > 0.78 && abs(lx) < 1.1) profile = max(profile, peak + 3.2);
  profile = floor(profile * (0.88 + 0.12 * vnoise(vec2(wx * 0.11, seg))) + 0.5);
  float hFromSea = floor(uHorizonPx) - floor(pix.y);
  return step(0.0, hFromSea) * step(hFromSea, profile);
}

// 精致多级分形树状闪电（4 层分形折弯 + 上粗下细 + 3 级有机分叉 + 云腔紫蓝放电）
vec3 fractalLightning(vec2 suv, float horizonN) {
  if (uBoltArc < 0.03) return vec3(0.0);
  float s = uBoltSeed;
  // 4 层连续分形路径（平滑自然，告别机械锯齿！）
  float y = suv.y;
  float d1 = (vnoise(vec2(y * 7.5, s * 13.1)) - 0.5) * 0.13;
  float d2 = (vnoise(vec2(y * 19.0, s * 29.7)) - 0.5) * 0.045;
  float d3 = (vnoise(vec2(y * 46.0, s * 53.3)) - 0.5) * 0.016;
  float d4 = (vnoise(vec2(y * 110.0, s * 71.9)) - 0.5) * 0.005;
  float drift = (y - 0.25) * ((fract(s * 3.7) - 0.5) * 0.16);
  float mainX = uBoltX + drift + d1 + d2 + d3 + d4;

  float taper = mix(1.25, 0.58, sat(y / horizonN));
  float dx = abs(suv.x - mainX);
  float core = smoothstep(0.0022 * taper, 0.0003, dx);
  float innerGlow = exp(-dx / (0.0075 * taper)) * 0.65;
  float outerGlow = exp(-dx / 0.036) * 0.28;

  // 3 支有机树状分叉（左右错落）
  float branches = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float bStart = 0.14 + fi * 0.17 + fract(s * (7.1 + fi * 3.3)) * 0.06;
    float bLen = 0.16 + fract(s * (11.3 + fi * 5.1)) * 0.14;
    if (y > bStart && y < bStart + bLen) {
      float bt = (y - bStart) / bLen;
      float dir = (i == 1) ? -1.0 : 1.0;
      float bJitter = (vnoise(vec2(y * 36.0 + fi * 9.0, s * 41.0)) - 0.5) * 0.022
                    + (vnoise(vec2(y * 90.0 + fi * 17.0, s * 61.0)) - 0.5) * 0.006;
      float bx = mainX + dir * pow(bt, 0.85) * (0.095 + fi * 0.025) + bJitter;
      float db = abs(suv.x - bx);
      float bTap = (1.0 - bt * 0.72);
      float bCore = smoothstep(0.0014 * bTap, 0.0002, db) * (1.0 - bt) * 0.85;
      float bGlow = exp(-db / (0.0055 * bTap)) * (1.0 - bt) * 0.35;
      branches += bCore + bGlow;
    }
  }

  // 云层放电核紫蓝散射
  float cloudBurst = exp(-length((suv - vec2(uBoltX, 0.09)) * vec2(2.6, 5.2))) * 0.55;
  float endFade = smoothstep(horizonN + 0.02, horizonN - 0.06, y);
  vec3 boltCol = vec3(0.95, 0.98, 1.0) * (core + branches * 0.75)
               + vec3(0.56, 0.76, 1.0) * (innerGlow + outerGlow + branches * 0.45)
               + vec3(0.46, 0.58, 0.96) * cloudBurst;
  return boltCol * uBoltArc * endFade;
}

// 电影级 3 层高分辨率细雨丝（运行于物理像素 gl_FragCoord，细腻通透告别粗白棒！）
float fineCinemaRain(vec2 fragPx, vec2 fireScreenPx, float time) {
  float rainAmt = uEnvA.z;
  if (rainAmt < 0.01) return 0.0;
  float acc = 0.0;
  float tilt = 0.16 + 0.18 * uWind;
  vec2 rp = vec2(fragPx.x + fragPx.y * tilt, fragPx.y - fragPx.x * tilt * 0.35);

  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float colW = layer == 0 ? 15.0 : (layer == 1 ? 26.0 : 42.0);
    float rowH = layer == 0 ? 58.0 : (layer == 1 ? 92.0 : 145.0);
    float spd  = (layer == 0 ? 460.0 : (layer == 1 ? 740.0 : 1080.0)) * (0.65 + 0.45 * rainAmt);
    float widthPx = layer == 0 ? 0.65 : (layer == 1 ? 0.92 : 1.15);

    vec2 q = rp - vec2(-uWorldX * (0.3 + fl * 0.35), time * spd);
    float cid = floor(q.x / colW);
    float rid = floor(q.y / rowH);
    float h = hash12(vec2(cid + fl * 19.3, rid + fl * 47.7));
    float thresh = mix(0.86, layer == 0 ? 0.52 : (layer == 1 ? 0.64 : 0.78), rainAmt);
    if (h > thresh) {
      float lx = fract(q.x / colW) * colW;
      float ly = fract(q.y / rowH);
      float dropX = 2.0 + hash12(vec2(cid * 3.7, rid * 1.9 + fl)) * (colW - 4.0);
      float len = (0.20 + 0.08 * fl) + hash12(vec2(rid * 5.3, cid * 2.9)) * 0.24;
      float yOff = hash12(vec2(cid * 7.1 + fl, rid * 4.3)) * (0.94 - len);
      float localY = (ly - yOff) / len;
      if (localY > 0.0 && localY < 1.0) {
        // 真实运动模糊水丝：尾端渐隐、滴头微亮
        float longitudinal = smoothstep(0.0, 0.75, localY) * smoothstep(1.0, 0.88, localY);
        float radial = smoothstep(widthPx, 0.05, abs(lx - dropX));
        float depthFade = layer == 0 ? 0.34 : (layer == 1 ? 0.58 : 0.85);
        acc = max(acc, longitudinal * radial * depthFade);
      }
    }
  }
  float nearLamp = exp(-length(fragPx - fireScreenPx) / (uRes.y * 0.16)) * uEnvA.x;
  return acc * rainAmt * (0.58 + nearLamp * 0.65 + uFlash * 0.55);
}

// 物理透视海面波浪斜率（4 层非共频多向海浪，彻底告别 3 条色素带！）
vec2 computeWaveSlope(vec2 seaPos, float t, float amp) {
  vec2 s = vec2(0.0);
  // 波 1：主涌长浪（微微斜角推进）
  float p1 = dot(seaPos, vec2(0.32, 1.35)) - t * 1.45;
  s += vec2(0.32, 1.35) * cos(p1) * 0.18;
  // 波 2：反向交叉次涌（打破单调平行横条！）
  float p2 = dot(seaPos, vec2(-0.58, 2.05)) - t * 1.95 + 1.7;
  s += vec2(-0.58, 2.05) * cos(p2) * 0.13;
  // 波 3：中频风浪（带来自然波澜起伏）
  float p3 = dot(seaPos, vec2(1.15, 3.85)) - t * 2.75 + vnoise(seaPos * 0.45) * 2.2;
  s += vec2(1.15, 3.85) * cos(p3) * 0.085;
  // 波 4：细碎风纹鳞波（形成碎金/碎银反光颗粒感）
  float nA = vnoise(seaPos * vec2(2.6, 6.2) + vec2(t * 0.55, -t * 1.35));
  float nB = vnoise(seaPos * vec2(2.6, 6.2) + vec2(0.18, 0.0) + vec2(t * 0.55, -t * 1.35));
  float nC = vnoise(seaPos * vec2(2.6, 6.2) + vec2(0.0, 0.18) + vec2(t * 0.55, -t * 1.35));
  s += vec2(nB - nA, nC - nA) * (1.25 + 0.65 * uWind);
  return s * (0.45 + 0.55 * amp);
}

// 远空巨物腾蛇 4 帧纯侧面漠然飞掠（更远、更高、更幽深，穿梭于高空云海深处，毫不理会孤舟！）
vec3 evalTengshe(vec2 pix, float horizonPx, vec3 skyBg, out vec4 eyeOverlay) {
  eyeOverlay = vec4(0.0);
  float prog = uOmen.y;
  if (uOmen.x < 0.005 || prog <= 0.001 || prog >= 0.999 || pix.y >= horizonPx) return skyBg;

  vec2 ip = floor(pix);
  const vec2 drawDim = vec2(110.0, 92.0);
  const vec2 texCell = vec2(168.0, 140.0);
  int fIdx = clamp(int(floor(uOmenEx.x + 0.5)), 0, 3);
  float colF = mod(float(fIdx), 2.0);
  float rowF = floor(float(fIdx) / 2.0);
  float dir = uOmenEx.y < 0.0 ? -1.0 : 1.0;

  float span = uLogical.x + drawDim.x * 1.2;
  float startX = dir > 0.0 ? -drawDim.x * 0.60 : (uLogical.x + drawDim.x * 0.60);
  float centerX = floor(startX + dir * prog * span);
  float glideY = floor(horizonPx * 0.42 - (prog - 0.5) * 14.0 * dir + sin(uTime * 1.5) * 1.5);

  vec2 local = ip - vec2(centerX - drawDim.x * 0.5, glideY - drawDim.y * 0.5);
  if (local.x < 0.0 || local.x >= drawDim.x || local.y < 0.0 || local.y >= drawDim.y) return skyBg;

  vec2 cellNorm = (local + 0.5) / drawDim;
  if (dir < 0.0) cellNorm.x = 1.0 - cellNorm.x;
  vec2 texPx = floor(cellNorm * texCell) + 0.5;
  vec2 uv = (vec2(colF * texCell.x, rowF * texCell.y) + texPx) / vec2(336.0, 280.0);
  vec4 pk = texture(uTengshe, uv);
  if (pk.a < 0.5) return skyBg;

  float shade = pk.r;
  float rim = pk.g;
  float eye = pk.b;

  vec3 airCol = mix(skyBg, uSkyMid, 0.42);
  vec3 deepSlate = mix(skyBg * 0.48, mix(uSkyTop, uWaterFar, 0.42) * 0.52, 0.48);
  vec3 midSlate  = mix(deepSlate, airCol, 0.36);
  if (uSunCfg.w > 0.5) {
    deepSlate = mix(deepSlate, vec3(0.035, 0.068, 0.13), 0.72);
    midSlate = mix(midSlate, vec3(0.10, 0.17, 0.28), 0.62);
  }
  vec3 bodyCol = mix(deepSlate, midSlate, shade);
  bodyCol += vec3(0.24, 0.36, 0.54) * uFlash * (0.45 + 0.55 * shade);

  if (rim > 0.5) {
    vec2 sunPx = uSunCfg.xy * uLogical;
    float sunProximity = exp(-length(ip - sunPx) / 86.0);
    float dayRim = (1.0 - uSunCfg.w) * uSunGlow * (0.18 + 0.52 * sunProximity);
    float nightRim = uSunCfg.w * (0.18 + 0.32 * sunProximity);
    vec3 rimCol = uSunCfg.w > 0.5
      ? mix(skyBg, vec3(0.68, 0.82, 0.94), 0.48)
      : mix(uSkyLow, vec3(0.96, 0.94, 0.82), 0.52);
    bodyCol = mix(bodyCol, rimCol, clamp(dayRim + nightRim + uFlash * 0.35, 0.0, 0.56));
  }

  float edgeFade = smoothstep(0.0, 0.18, prog) * smoothstep(1.0, 0.82, prog);
  float baseAir = uSunCfg.w > 0.5 ? 0.22 : 0.44;
  float fogAmt = clamp(baseAir + (1.0 - edgeFade) * 0.65, 0.0, 0.96);
  float blendW = 1.0 - ditherStep(fogAmt, 6.0, pix);
  vec3 outCol = mix(skyBg, bodyCol, blendW);

  if (eye > 0.5 && uOmen.z > 0.05) {
    eyeOverlay = vec4(vec3(0.98, 0.90, 0.54), clamp(uOmen.z * edgeFade * 0.78, 0.0, 1.0));
  }
  return outCol;
}

// 异象高空多层遮掩云海（直接压在腾蛇巨翼与躯干前，营造时隐时现穿云感）+ 极小飞鸟
vec3 evalOmenAtmosphere(vec2 pix, float horizonPx, vec3 bg) {
  float om = uOmen.x * (1.0 - uDive * 0.9);
  if (om < 0.01 || pix.y >= horizonPx) return bg;
  vec2 ip = floor(pix);

  // 1. 3 层错落流动的高空像素云海直接横掠腾蛇身前（厚重蓬松、穿云若隐若现！）
  float wx = ip.x + uWorldX * 0.11 + uTime * 3.2;
  float y1 = exp(-pow((ip.y - horizonPx * 0.30) / 14.0, 2.0));
  float y2 = exp(-pow((ip.y - horizonPx * 0.46) / 16.0, 2.0));
  float y3 = exp(-pow((ip.y - horizonPx * 0.62) / 14.0, 2.0));
  float n1 = fbm(vec2(wx * 0.036 + 3.1, ip.y * 0.11));
  float n2 = fbm(vec2((wx * 0.78) * 0.030 + 17.4, ip.y * 0.10 + 4.2));
  float n3 = fbm(vec2((wx * 1.18) * 0.038 + 29.7, ip.y * 0.12 + 8.5));
  float c1 = step(0.62, n1 * 0.76 + y1 * 0.36) * step(0.10, y1);
  float c2 = step(0.60, n2 * 0.76 + y2 * 0.38) * step(0.10, y2);
  float c3 = step(0.63, n3 * 0.76 + y3 * 0.34) * step(0.10, y3);
  float fgCld = max(max(c1 * 0.85, c2), c3 * 0.78) * om;
  if (fgCld > 0.05) {
    vec3 cldCol = uSunCfg.w > 0.5
      ? mix(uSkyMid, vec3(0.16, 0.24, 0.36), 0.38)
      : mix(mix(uSkyMid, uSkyLow, 0.68), vec3(0.92, 0.95, 0.95), 0.32);
    bg = mix(bg, cldCol, fgCld * (uSunCfg.w > 0.5 ? 0.62 : 0.74));
  }

  // 2. 远海入水处极细白色像素水雾（仅海平线上方 0~9px）
  float hSea = max(0.0, horizonPx - ip.y);
  if (hSea <= 9.0) {
    float boil = hash12(vec2(floor((ip.x + uTime * 6.0) / 2.0), floor(hSea) * 2.3 + floor(uTime * 4.0) * 0.17));
    float mistLine = exp(-hSea / 3.8) * step(0.42 + hSea * 0.055, boil) * om;
    vec3 mistCol = mix(uSkyLow, vec3(0.92, 0.96, 0.96), uSunCfg.w > 0.5 ? 0.20 : 0.55);
    bg = mix(bg, mistCol, mistLine * 0.52);
  }

  // 3. 1~2 像素白色惊飞小海鸟群（点缀在巨翼旁作为极小比例尺参照）
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float spd = 11.0 + mod(fi * 3.7, 7.0);
    float bx = mod(uLogical.x * (0.12 + fi * 0.16) - uTime * spd + 240.0, uLogical.x + 24.0) - 12.0;
    float by = horizonPx - 24.0 - mod(fi * 19.3, 62.0) + sin(uTime * 2.4 + fi * 2.1) * 3.0;
    vec2 d = ip - floor(vec2(bx, by));
    float flap = step(0.5, fract(uTime * 4.2 + fi * 0.31));
    bool hit = (d.x == 0.0 && d.y == 0.0) || (abs(d.x) == 1.0 && d.y == (flap > 0.5 ? -1.0 : 0.0));
    if (hit) {
      vec3 birdCol = mix(uSkyLow, vec3(0.96, 0.98, 0.98), uSunCfg.w > 0.5 ? 0.35 : 0.80);
      bg = mix(bg, birdCol, om * 0.88);
    }
  }
  return bg;
}

// 渲染限色像素天空（二次贝塞尔无折点连续曲线 + 10 阶 Bayer 抖动，彻底消除三段色断层）
vec3 evalSky(vec2 suv, vec2 pix, float horizonN) {
  float yt = ditherStep(sat(pix.y / max(1.0, uHorizonPx)), 10.0, pix);
  vec3 bg = mix(mix(uSkyTop, uSkyMid, yt), mix(uSkyMid, uSkyLow, yt), yt);
  bg *= (1.0 - uOmen.x * 0.14 * (1.0 - uDive));

  bg += starField(pix, uHorizonPx);
  vec4 cel = pixelCelestial(pix, uHorizonPx);
  bg = mix(bg, cel.rgb, cel.a);

  // 远海巨物腾蛇（位于日月与前景云层之间）
  vec4 tengsheEye;
  bg = evalTengshe(pix, uHorizonPx, bg, tengsheEye);

  // 硬边像素云带飘过日月与腾蛇前方（形成绝佳前后遮挡）
  vec4 cld = pixelClouds(pix, uHorizonPx);
  bg = mix(bg, cld.rgb + vec3(0.14, 0.22, 0.34) * uFlash, cld.a);

  // 异象前景横云、远海入水白雾与 1~2px 比例尺惊飞小白鸟
  bg = evalOmenAtmosphere(pix, uHorizonPx, bg);

  // 唯一高光点：淡金双瞳穿透薄雾锁定孤舟！
  if (tengsheEye.a > 0.01) {
    bg = mix(bg, tengsheEye.rgb, tengsheEye.a);
  }

  float bird = pixelBirds(pix, uHorizonPx);
  if (bird > 0.5) {
    bg = mix(uSkyTop * 0.45, vec3(0.04, 0.06, 0.10), 0.75);
  }
  return bg;
}

// 近中景亮色跃水灵鱼（炽红/鎏金双色灵鲤，高跃 26px + 清晰白色水花柱与双圈涟漪，0 扭曲！）
vec3 evalJumpingSpiritFish(vec2 ip, float seaY) {
  float cycle = 7.5;
  float t = mod(uTime + 1.4, cycle);
  if (t > 2.4) return vec3(0.0);
  float seg = floor((uTime + 1.4) / cycle);
  // 落在船身前方的近中景海面（偏右开阔处），清晰醒目！
  float startX = uLogical.x * (0.36 + hash12(vec2(seg, 4.7)) * 0.34);
  float dir = hash12(vec2(seg, 9.1)) > 0.45 ? 1.0 : -1.0;
  float jumpY = floor(seaY);
  float bodyType = 0.0; // 1=炽红灵鳞背, 2=鎏金亮白腹与尾鳍
  float splash = 0.0;

  if (t >= 0.10 && t <= 1.42) {
    float p = (t - 0.10) / 1.32;
    float px = floor(startX + dir * p * 42.0);
    float py = floor(jumpY - 4.0 * p * (1.0 - p) * 26.0);
    vec2 d = ip - vec2(px, py);
    d.x *= dir;
    if (abs(d.x) <= 7.0 && abs(d.y) <= 5.0 && ip.y <= jumpY) {
      if (p < 0.34) {
        // 帧 0：昂首破水跃出
        bool spine = (d.x >= -3.0 && d.x <= 4.0 && abs(d.y + floor(d.x * 0.65)) <= 1.0)
                  || (d.x == 0.0 && d.y == -2.0);
        bool gold  = (d.x >= -2.0 && d.x <= 3.0 && d.y == -floor(d.x * 0.65) + 1.0)
                  || (d.x == -4.0 && (d.y == 2.0 || d.y == 3.0))
                  || (d.x == -5.0 && (d.y == 2.0 || d.y == 4.0));
        if (gold) bodyType = 2.0; else if (spine) bodyType = 1.0;
      } else if (p < 0.68) {
        // 帧 1：最高点舒展跃空（体长 ~14px，亮丽鱼身 + 舒展尾鳍）
        bool spine = (d.x >= -3.0 && d.x <= 5.0 && d.y >= -1.0 && d.y <= 0.0)
                  || (d.x >= -1.0 && d.x <= 2.0 && d.y == -2.0);
        bool gold  = (d.x >= -2.0 && d.x <= 4.0 && d.y == 1.0)
                  || (d.x == -4.0 && abs(d.y) <= 1.0)
                  || (d.x == -5.0 && (abs(d.y) == 1.0 || abs(d.y) == 2.0))
                  || (d.x == -6.0 && abs(d.y) == 2.0);
        if (gold) bodyType = 2.0; else if (spine) bodyType = 1.0;
      } else {
        // 帧 2：灵巧俯身入水
        bool spine = (d.x >= -3.0 && d.x <= 4.0 && abs(d.y - floor(d.x * 0.65)) <= 1.0)
                  || (d.x == 0.0 && d.y == -2.0);
        bool gold  = (d.x >= -2.0 && d.x <= 3.0 && d.y == floor(d.x * 0.65) + 1.0)
                  || (d.x == -4.0 && (d.y == -2.0 || d.y == -3.0))
                  || (d.x == -5.0 && (d.y == -2.0 || d.y == -4.0));
        if (gold) bodyType = 2.0; else if (spine) bodyType = 1.0;
      }
    }
  }
  // 5 颗自然抛物线炸开的离散水珠 + 双圈像素扩散涟漪（告别方柱水花）
  for (int k = 0; k < 2; k++) {
    float st = k == 0 ? (t - 0.02) : (t - 1.36);
    float sx = k == 0 ? startX : (startX + dir * 42.0);
    if (st >= 0.0 && st < 0.85) {
      float sp = st / 0.85;
      vec2 ds = ip - vec2(floor(sx), jumpY);
      for (int d = 0; d < 5; d++) {
        float fd = float(d) - 2.0; // -2, -1, 0, +1, +2 向左右散射
        float vx = fd * (5.2 + abs(fd) * 1.1);
        float vh = 11.0 - abs(fd) * 2.2;
        float dxP = floor(vx * sp);
        float dyP = -floor(4.0 * sp * (1.0 - sp) * vh);
        if (sp < 0.72 && abs(ds.x - dxP) <= 0.6 && abs(ds.y - dyP) <= 0.6) splash = 1.0;
      }
      float r1 = 3.0 + sp * 13.0;
      float r2 = 1.0 + sp * 7.5;
      float ell = length(ds * vec2(0.62, 2.1));
      if ((abs(ell - r1) < 1.0 || abs(ell - r2) < 0.85) && ds.y >= -1.0) splash = max(splash, 0.88 * (1.0 - sp * 0.6));
    }
  }
  return vec3(bodyType, splash, 0.0);
}

//__UNDERWATER__

// 船底吃水线处的细腻微浪轮廓（±1px 克制自然微浪从船首向船尾滚过，告别大幅蛇形硬割线！）
float hullWaveOffset(float x) {
  float w1 = sin((x + uWorldX * 0.85) * 0.11 + uTime * 3.10) * 0.72;
  float w2 = sin((x + uWorldX * 1.35) * 0.24 + uTime * 4.40 + 1.3) * 0.36;
  return floor((w1 + w2) * (0.85 + 0.35 * uEnvB.z) + 0.5);
}

vec3 renderScene(vec2 suv, vec2 fragPx) {
  vec2 pix = floor(suv * uLogical) + 0.5;
  float horizonN = uHorizonPx / uLogical.y;
  float flicker = 0.90 + 0.10 * sin(uTime * 12.0);
  vec2 fireP = boatUVToWorld(vec2(0.0408, 0.2645));
  float effHorizonPx = floor(uHorizonPx);
  // 常态航行船坐进海面中景(远海下方 22px，露出辽阔远海纵深)；垂钓下摇时切为水线平视切面，夹层收拢为 0！
  float seaBackDepth = floor(22.0 * (1.0 - uDive) + 0.5);
  float baseWaterY = effHorizonPx + seaBackDepth; // 全局恒定水平基准（严禁含 pix.x 波形，杜绝水下生物按列扭曲！）
  float waterlineY = baseWaterY + hullWaveOffset(pix.x);

  vec3 bg = evalSky(suv, pix, horizonN);

  // 海平线严格连续收口：天空底部与海面起点统一收敛至 uSkyLow（杜绝星夜/暴雨亮度跳变横杠！）
  vec3 horizonHaze = uSkyLow;
  if (pix.y < effHorizonPx && uDive < 0.95) {
    float skyDist = max(0.0, effHorizonPx - pix.y);
    float skyHaze = exp(-skyDist / 10.0) * 0.48 * (1.0 - uDive);
    bg = mix(bg, horizonHaze, ditherStep(skyHaze, 6.0, pix));
  }

  // 极淡雾色远海岛礁（底边自然溶入海平线雾气，垂钓下潜时淡出）
  float isl = distantIsland(pix) * (1.0 - uDive);
  if (isl > 0.5) {
    float hFromSea = max(0.0, effHorizonPx - pix.y);
    float baseFade = smoothstep(0.0, 3.5, hFromSea);
    vec3 islCol = mix(uSkyLow, uWaterFar * 0.78, 0.48);
    bg = mix(bg, islCol, 0.56 * baseFade);
  }

  // 像素层不再画粗糙棋盘格大灯晕（柔和光晕已移至高清合成层）
  float dFire = length(floor(pix) - floor(fireP));
  float lamp = uEnvA.x;
  vec3 col = bg;

  // 先渲染全海面（常态为波光倒影；垂钓下摇 uDive > 0.02 时在吃水线下方展开立体多层海底！）
  if (pix.y >= effHorizonPx) {
    if (uDive > 0.02 && pix.y >= waterlineY) {
      vec2 rodBase, rodTip, scarfTmp;
      shadeTaoist(vec2(-999.0), fireP, flicker, rodBase, rodTip, scarfTmp);
      float lureX = rodTip.x - uBoatFlip * (14.0 + sin(uTime * 1.4) * 1.5);
      float lureY = mix(baseWaterY + 20.0, uLogical.y - 36.0, 0.54);
      vec3 uwCol = renderUnderwater(pix, waterlineY, baseWaterY, vec2(lureX, lureY), fireP, bg, uDive);
      col = uwCol;
    } else if (uDive > 0.92 && pix.y < waterlineY) {
      // 平视切面下：浪谷微露之处直接延续天际暖/冷空气渐变，绝不夹出违和深蓝海面条！
      col = bg;
    } else {
    float wd = max(0.0, floor(pix.y - effHorizonPx));
    float seaH = max(12.0, uLogical.y - effHorizonPx);
    float dn = sat(wd / seaH);

    // 1. 海平线严格零跳变融接 + 非线性 Z-Depth 水色透视（wd=0 处严格等于 uSkyLow，彻消星夜/暴雨横线！）
    float farBlend = ditherStep(smoothstep(0.0, 0.24, dn), 6.0, pix);
    vec3 farSeaBase = mix(horizonHaze, uWaterFar, farBlend);
    float seaBand = ditherStep(pow(dn, 1.75), 7.0, pix);
    vec3 waterCol = mix(farSeaBase, uWaterNear, seaBand);
    // 海平线下方 0~18px 像素级 Bayer 抖动海雾过渡带（天海无痕相融）
    float seaMist = exp(-wd / 12.0) * 0.65 * (1.0 - uDive);
    waterCol = mix(waterCol, horizonHaze, ditherStep(seaMist, 6.0, pix));

    // 2. 离散行级破碎船体倒影（仅在船吃水线下方出现，按行整像素错位！）
    if (pix.y >= waterlineY) {
      float dw = pix.y - waterlineY;
      float rowWave = sin(dw * 0.55 - uTime * 3.8 + uWorldX * 0.04) + 0.5 * sin(dw * 1.15 + uTime * 2.4);
      float shiftPx = floor(rowWave * (0.6 + dn * 2.2) + 0.5);
      vec2 reflP = vec2(pix.x + shiftPx, waterlineY - dw * 0.92);
      vec4 reflVessel = shadeVessel(reflP, fireP, flicker, false);
      float reflFade = ditherStep(exp(-dw / max(18.0, seaH * 0.65)), 4.0, pix);
      float cutRow = step(0.20, fract(dw * 0.37 + sin(uTime * 1.9 + dw * 0.4) * 0.25));
      waterCol = mix(waterCol, reflVessel.rgb * 0.66, reflVessel.a * reflFade * (0.42 + 0.45 * cutRow));
    }

    // 3. 非线性 Z-Depth 透视像素波纹（近景显著提速强化迎浪巡航感，远海前 6px 静谧归 0！）
    float zCurve = pow(dn, 1.85);
    float zScale = pow(dn, 1.40);
    float waveVis = smoothstep(0.06, 0.44, dn);
    float speedX = uWorldX * (0.20 + 1.45 * zCurve) + uTime * (3.2 + 18.5 * zCurve);
    float segLen = mix(2.0, 14.0, zScale);
    float rowId = floor(wd);
    float segX = floor((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float segLocal = fract((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float hSeg = hash12(vec2(segX, rowId * 1.7 + floor(uTime * 2.6 + rowId * 0.3) * 0.13));

    float dashMask = step(0.12, segLocal) * step(segLocal, 0.86);
    float waveSpark = step(0.62, hSeg) * dashMask;
    float darkTrough = step(hSeg, 0.24) * dashMask;
    waterCol = mix(waterCol, waterCol * 0.76, darkTrough * 0.68 * waveVis);
    waterCol = mix(waterCol, mix(waterCol, uCrestCol, 0.34), waveSpark * 0.62 * waveVis);

    // 3b. 近中景斜向透视滚涌浪脊（引入 wd*0.55 斜向透视，告别纯水平横条错觉，瞬间拉满迎浪疾行感！）
    if (dn > 0.14) {
      float swellBand = floor(wd / 3.0);
      float swellSpd = uWorldX * (0.55 + 2.15 * zCurve) + uTime * (7.5 + 26.0 * zCurve);
      float cellW = mix(30.0, 68.0, zScale);
      float slant = wd * 0.55 * (-uBoatFlip);
      float sx = (pix.x + slant + swellSpd + hash12(vec2(swellBand, 19.7)) * 120.0);
      float cid = floor(sx / cellW);
      float cf = fract(sx / cellW);
      float pick = hash12(vec2(cid, swellBand * 3.7 + 1.3));
      float rowInBand = mod(floor(wd), 3.0);
      float streak = step(0.80, pick) * step(0.16, cf) * step(cf, 0.62) * step(rowInBand, 0.5);
      waterCol = mix(waterCol, mix(waterCol, uCrestCol, 0.58), streak * smoothstep(0.14, 0.42, dn) * 0.78);
    }

    // 3d. 近景高速掠过的漂浮浪沫带（2.1x 航速飞逝，强视觉速度锚点）
    if (dn > 0.56) {
      float fSpd = uWorldX * 2.15 + uTime * 34.0;
      float fRow = floor(wd / 5.0);
      float fx = pix.x + fSpd + hash12(vec2(fRow, 63.1)) * 180.0;
      float fCell = floor(fx / 110.0);
      float fLoc = fract(fx / 110.0);
      float fPick = hash12(vec2(fCell, fRow * 4.9));
      if (fPick > 0.72 && fLoc > 0.25 && fLoc < 0.34 && mod(floor(wd), 5.0) < 1.0) {
        waterCol = mix(waterCol, mix(uCrestCol, vec3(0.95, 0.99, 1.0), 0.35), 0.52 * smoothstep(0.56, 0.78, dn));
      }
    }

    // 3e. 雨雾/暴雨「雨打水面」像素水花跳珠 + 椭圆涟漪环（随暴雨强度拉满，近大远密！）
    if (uEnvA.z > 0.12 && dn > 0.06) {
      float rainStr = uEnvA.z;
      float cellSz = mix(7.0, 18.0, pow(dn, 1.25));
      vec2 gp = vec2(pix.x + speedX * 0.22, wd);
      vec2 cid = floor(gp / cellSz);
      vec2 loc = fract(gp / cellSz) - 0.5;
      float seed = hash12(cid + vec2(37.1, 89.3));
      float cyc = 0.28 + fract(seed * 11.7) * 0.24;
      float phase = fract(uTime / cyc + seed * 7.3);
      float cycleId = floor(uTime / cyc + seed * 7.3);
      float hitChance = hash12(cid * 1.3 + vec2(cycleId * 5.7, 2.1));
      if (hitChance > mix(0.92, 0.52, rainStr)) {
        float dEll = length(vec2(loc.x * 1.0, loc.y * 2.4)) * cellSz;
        float maxR = mix(2.0, 6.2, dn);
        float ringR = phase * maxR;
        float ring = step(abs(dEll - ringR), 0.75) * (1.0 - phase) * step(0.18, phase);
        float splashDot = step(phase, 0.30) * step(abs(loc.x * cellSz), 0.75)
                        * step(abs(loc.y * cellSz + phase * 5.5), 0.95);
        float rainHit = max(ring * 0.78, splashDot * 0.95) * rainStr * smoothstep(0.06, 0.24, dn);
        vec3 spCol = mix(uCrestCol, vec3(0.92, 0.96, 1.0), 0.55);
        waterCol = mix(waterCol, spCol, clamp(rainHit, 0.0, 0.88));
      }
    }

    // 4. 倒梯形透视日/月波光水路（从海平线正下方起笔：远端窄密星点 -> 近端宽大水波光斑！）
    if (uSunCfg.z > 0.002) {
      float sunX = uSunCfg.x * uLogical.x;
      float sway = sin(rowId * 0.55 - uTime * 2.3 + uWorldX * 0.025) * (0.8 + dn * 8.0);
      float dxSun = abs((pix.x + sway) - sunX);
      float colW = mix(3.2, 36.0, pow(dn, 1.45)) * (0.86 + 0.28 * sin(rowId * 0.62 - uTime * 2.4));
      float inPath = exp(-dxSun * dxSun / max(9.0, colW * colW));
      float glintCell = mix(1.5, 9.5, pow(dn, 1.38));
      float glintHash = hash12(vec2(floor((pix.x + speedX * 0.45) / glintCell), rowId * 3.1 + floor(uTime * 4.5) * 0.17));
      // 远端贴近海平线处聚成细碎明亮水门星点，近端展开宽大破碎水波光斑
      float farShimmer = exp(-dn * 5.2) * inPath * 0.48;
      float glint = step(1.0 - inPath * mix(0.90, 0.78, dn), glintHash);
      vec3 glintCol = (uSunCfg.w > 0.5) ? vec3(0.84, 0.94, 0.98) : mix(uSunCol * 1.15, vec3(1.26, 1.08, 0.74), 0.52);
      waterCol = mix(waterCol, glintCol, sat(farShimmer + glint * mix(0.85, 0.74, dn)));
    }

    // 5. 夜间槎首灵灯水平短横波光倒影（随灵灯品阶实时换色）
    if (lamp > 0.01 && pix.y >= waterlineY - 1.0) {
      float dxLamp = abs(pix.x - fireP.x);
      float lampW = mix(8.0, 22.0 + uGearVis.y * 3.0, dn);
      float inLamp = exp(-dxLamp * dxLamp / max(16.0, lampW * lampW)) * exp(-dn * 2.0);
      float lHash = hash12(vec2(floor((pix.x + speedX * 0.4) / 4.0), rowId * 2.3 + floor(uTime * 5.0) * 0.19));
      float lampDash = step(1.0 - inLamp * 0.88, lHash) * lamp * flicker;
      waterCol = mix(waterCol, lampTierCol(uGearVis.y), lampDash * 0.85);
    }

    // 6. 水上垂钓浮漂像素同心涟漪
    int poseF = clamp(int(floor(uPose + 0.5)), 0, 25);
    if (poseF >= 9 && poseF <= 12) {
      vec2 rodBase, rodTip, scarfTmp;
      shadeTaoist(vec2(-999.0), fireP, flicker, rodBase, rodTip, scarfTmp);
      vec2 bobberP = floor(vec2(rodTip.x - uBoatFlip * (24.0 + sin(uTime * 1.4) * 1.5), effHorizonPx + 24.0));
      float db = length((floor(pix) - bobberP) * vec2(0.55, 1.7));
      float ring = step(abs(fract(db * 0.16 - uTime * 0.9) - 0.5), 0.12) * step(db, 11.0);
      waterCol = mix(waterCol, uCrestCol, ring * 0.65);
    }

    // 闪电倒影光柱
    if (uFlash > 0.01) {
      float boltRefl = exp(-abs(suv.x - uBoltX) * 8.5) * uFlash * exp(-dn * 1.2);
      waterCol += vec3(0.46, 0.68, 0.96) * boltRefl * 0.55;
    }

    col = waterCol;
    }
  }

  // 7. 船体与道士绘制（船底最后 1~2px 自然浸水润色，与下方船影无缝相融，彻底告别生硬切割感！）
  if (pix.y < waterlineY) {
    vec4 vesselPx = shadeVessel(pix, fireP, flicker, true);
    float wetEdge = smoothstep(2.5, 0.0, waterlineY - pix.y) * (1.0 - uDive * 0.6);
    vec3 wetHull = mix(vesselPx.rgb, mix(uWaterFar, uWaterNear, 0.55) * 0.85, wetEdge * 0.34);
    col = mix(col, wetHull, vesselPx.a);
  }

  // 8. 连贯航行水动力：船首八字破浪白肩 → 沿舷高速滑逝断续细沫 → 船尾扩散 V 形白沫尾流（彻底去硬白线与黑边！）
  {
    float bowX = boatUVToWorld(vec2(0.08, 0.92)).x;
    float sternX = boatUVToWorld(vec2(0.92, 0.92)).x;
    float hullLen = max(12.0, abs(sternX - bowX));
    float alongX = (pix.x - bowX) * uBoatFlip; // 0 = 船首切水点, hullLen = 船尾
    float alongN = alongX / hullLen;
    float dwWave = pix.y - waterlineY; // 0 = 微浪吃水线
    vec3 foamCol = mix(uCrestCol, vec3(0.93, 0.97, 1.0), 0.42);

    // 8a. 槎首周期性「拍舷白浪涌」+ 沿舷向后飞逝的碎沫（每 ~2.4 秒一朵 3-5px 翻卷白浪狠拍槎首！）
    if (alongN >= -0.16 && alongN <= 1.08 && uDive < 0.78) {
      float swellBoost = uOmen.w * 0.26;
      float bowSurge = pow(0.5 + 0.5 * sin(uTime * 2.6 + uWorldX * 0.06), 2.6);
      float flow = alongX - uWorldX * 1.25 - uTime * (24.0 + uOmen.w * 8.0);
      float segF = fract(flow / 6.0);
      float segH = hash12(vec2(floor(flow / 6.0), floor(dwWave) * 3.1 + 5.7));
      float bowBoost = exp(-max(0.0, alongN + 0.05) * 4.4);
      float waveY = mix(0.0, 1.4 * sat(alongN * 4.0), bowBoost);
      float band = step(abs(dwWave - waveY), bowBoost > 0.35 ? 1.2 : 0.65);
      float dash = step(0.16, segF) * step(segF, mix(0.55, 0.90, bowBoost));
      float sparse = step(mix(0.60 - swellBoost, 0.20 - swellBoost * 0.5, bowBoost), segH);
      float hullFoam = band * dash * sparse * (0.40 + 0.52 * bowBoost + swellBoost * 0.4) * (1.0 - uDive * 0.5);

      // 槎首翻卷拍舷浪头（高 3-5px 的像素浪团，让航行撞浪感立体有体量！）
      if (alongN >= -0.14 && alongN <= 0.16 && dwWave <= 1.5 && dwWave >= -(2.0 + 3.2 * bowSurge)) {
        float bx = (alongN + 0.02) * 8.5;
        float crestH = (1.0 - bx * bx) * (2.2 + 3.0 * bowSurge);
        float bNoise = hash12(vec2(floor(pix.x), floor(pix.y) + floor(uTime * 7.0) * 3.1));
        if (-dwWave <= crestH && bNoise > 0.26) {
          hullFoam = max(hullFoam, 0.88 * (0.65 + 0.35 * bowSurge));
        }
      }
      col = mix(col, foamCol, hullFoam);
    }

    // 8b. 船首真实重力抛物线破浪水珠（5 颗相位错开的水滴粒子向前扬起、随相对水流向后弧落入水！）
    if (uDive < 0.75) {
      float sprayFade = 1.0 - uDive;
      vec2 ip = floor(pix);
      float bowFloorX = floor(bowX);
      float bowWaterY = floor(waterlineY);
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float cyc = 0.72 + fi * 0.09;
        float p = fract((uTime + fi * 0.37) / cyc);
        float hPeak = 4.5 + mod(fi * 2.3, 4.5);
        float fwd = 3.5 + mod(fi * 1.9, 4.0);
        float px = bowFloorX + floor((-uBoatFlip) * (fwd * p - (10.5 + fi * 1.6) * p * p) + 0.5);
        float py = bowWaterY - floor(4.0 * p * (1.0 - p) * hPeak + 0.5);
        if (p < 0.88 && abs(ip.x - px) < 0.6 && abs(ip.y - py) < 0.6) {
          col = mix(col, vec3(0.96, 0.99, 1.0), (1.0 - p * 0.5) * 0.92 * sprayFade);
        }
      }
    }

    // 8c. 船尾扩散型双股 V 形白沫尾流（自然衔接船尾吃水点，随航速向后拉长变宽、断散淡出）
    float behind = (pix.x - sternX) * uBoatFlip;
    if (behind > -4.0 && behind < 112.0 && uDive < 0.75) {
      float bPos = max(0.0, behind);
      float bNorm = sat(bPos / 112.0);
      float vSpread = 1.2 + bPos * 0.145;
      float wakeFlow = bPos - uWorldX * 1.15 - uTime * 22.0;
      float segW = mix(3.5, 9.5, bNorm);
      float segId = floor(wakeFlow / segW);
      float segF = fract(wakeFlow / segW);
      float dash = step(0.14, segF) * step(segF, mix(0.86, 0.50, bNorm));
      float nUpper = hash12(vec2(segId, 4.3));
      float nLower = hash12(vec2(segId + 17.0, 9.1));
      float nMid = hash12(vec2(floor(wakeFlow / 4.0), floor(dwWave) * 2.7));
      float upperArm = step(abs(dwWave + 0.1 - vSpread * 0.15), 0.85) * step(0.28 + bNorm * 0.42, nUpper) * dash;
      float lowerArm = step(abs(dwWave - vSpread * 0.82), 1.05) * step(0.24 + bNorm * 0.45, nLower) * dash;
      float innerFoam = step(0.0, dwWave) * step(dwWave, vSpread * 0.82) * step(0.70 + bNorm * 0.22, nMid);
      float joinFade = smoothstep(-4.0, 2.0, behind);
      float wakeAlpha = max(max(upperArm * 0.68, lowerArm * 0.84), innerFoam * 0.38) * pow(1.0 - bNorm, 1.15) * joinFade * (1.0 - uDive);
      vec3 wakeCol = uGearVis.w > 1.5 ? mix(foamCol, swordTierCol(uGearVis.w), 0.36 * (1.0 - bNorm)) : foamCol;
      col = mix(col, wakeCol, wakeAlpha);
    }
  }

  if (pix.y < effHorizonPx) {
    col += fractalLightning(suv, horizonN);
  }

  // 9. 近中景炽红/鎏金跃水灵鱼与高亮水花（日出与星夜下都一眼清晰吸睛！）
  if (uDive < 0.65) {
    float dAlpha = 1.0 - smoothstep(0.15, 0.65, uDive);
    vec3 sf = evalJumpingSpiritFish(floor(pix), baseWaterY + 18.0);
    if (sf.x > 0.5) {
      vec3 redScale  = mix(vec3(0.98, 0.36, 0.18), vec3(0.92, 0.44, 0.24), uSunCfg.w);
      vec3 goldBelly = mix(vec3(1.05, 0.92, 0.56), vec3(0.96, 0.88, 0.62), uSunCfg.w);
      col = mix(col, sf.x > 1.5 ? goldBelly : redScale, 0.98 * dAlpha);
    }
    if (sf.y > 0.1) {
      vec3 foamHi = mix(vec3(0.96, 0.98, 1.0), uCrestCol * 1.25, 0.45);
      col = mix(col, foamHi, sf.y * 0.94 * dAlpha);
    }
  }

  // 2. 像素细雨丝（严格只下在水面之上，绝不穿透进入海底剖面！）
  bool inUnderwater = (uDive > 0.02 && pix.y >= waterlineY);
  if (!inUnderwater) {
    vec2 fireScreenPx = (fireP / uLogical) * uRes;
    fireScreenPx.y = uRes.y - fireScreenPx.y;
    float rain = fineCinemaRain(vec2(fragPx.x, uRes.y - fragPx.y), vec2(fireScreenPx.x, uRes.y - fireScreenPx.y), uTime);
    if (rain > 0.001) {
      float nearFire = exp(-dFire / 42.0) * lamp;
      vec3 baseRain = mix(vec3(0.76, 0.84, 0.86), vec3(0.54, 0.68, 0.86), uEnvB.y);
      vec3 rainCol = mix(baseRain, vec3(1.0, 0.68, 0.36), nearFire * 0.88);
      col += rainCol * step(0.10, rain) * (0.36 + 0.34 * uEnvB.y);
    }
    // 烟波雨雾流动浓雾层（uEnvA.w > 0.58 时在海平线上下翻涌浓郁乳灰水雾，真正呈现烟波浩渺！）
    float heavyMist = smoothstep(0.58, 0.96, uEnvA.w);
    if (heavyMist > 0.01) {
      float mDist = abs(pix.y - effHorizonPx);
      float mBand = exp(-mDist / 44.0);
      float mFlow = fbm(vec2((pix.x + uWorldX * 0.18 + uTime * 4.5) * 0.028, pix.y * 0.045));
      float mFlow2 = fbm(vec2((pix.x + uWorldX * 0.35 + uTime * 8.2) * 0.042 + 9.3, pix.y * 0.06));
      float mistDensity = clamp((mBand * 0.64 + (mFlow * 0.55 + mFlow2 * 0.45) * 0.52 * exp(-mDist / 78.0)) * heavyMist, 0.0, 0.74);
      float dMist = ditherStep(mistDensity, 6.0, pix);
      vec3 fogTone = mix(uMistCol, vec3(0.74, 0.80, 0.80), 0.35 * (1.0 - uEnvB.y));
      col = mix(col, fogTone, dMist * 0.68);
    }
  }

  // 3. 雷霆闪电余晖照亮天地水汽
  col += vec3(0.22, 0.34, 0.58) * uFlash * 0.13;

  return col;
}

void main() {
  vec2 suv = gl_FragCoord.xy / uRes;
  suv.y = 1.0 - suv.y;

  vec3 col = renderScene(suv, gl_FragCoord.xy);

  // 克制暗角 + ACES 色调映射（移除物理高频噪点，保持像素画面干净清透）
  vec2 fromCenter = suv - 0.5;
  float vig = 1.0 - dot(fromCenter, fromCenter) * (uEnvB.w * 0.85 + uCinematic * 0.18);
  col *= sat(vig);
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

  frag = vec4(sat(col.r), sat(col.g), sat(col.b), 1.0);
}
