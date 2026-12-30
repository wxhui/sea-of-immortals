#version 300 es
precision highp float;

// === 沧溟寻仙 V2 · 透视海浪 / 动帆风力 / 立体阳光 / 独立四态道士 / 分形雷雨 ===
uniform sampler2D uAlbedo;     // 300x201 空甲板精雕古舟
uniform sampler2D uNormal;     // 300x201 古舟法线
uniform sampler2D uEmissive;   // 300x201 古舟自发光遮罩
uniform sampler2D uTaoistAlb;  // 128x32 独立道士四态精灵 (0立 1坐 2卧 3钓)
uniform sampler2D uTaoistNrm;  // 128x32 道士法线
uniform sampler2D uKunAnim;    // 288x300 百丈巨鲲 3 帧纵向动画精灵表
uniform sampler2D uTurtleAnim; // 168x32 灵巧玄龟 3 帧横向动画精灵表
uniform sampler2D uTengsheAnim;// 288x330 云海腾蛇 3 帧纵向动画精灵表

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
  return floor(v + (b - 0.5) * 0.85) / levels;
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

  // 2. 夜间船首孤灯 5 档干净阶梯衰减（无远处点状噪点，自然融入夜影）
  float lamp = uEnvA.x;
  if (lamp > 0.01) {
    vec2 dFire = fireP - p;
    float distFire = length(dFire);
    float rawAtt = 1.0 / (1.0 + pow(distFire / 26.0, 2.05));
    float fireTier = rawAtt < 0.12 ? 0.0 : floor(rawAtt * 5.0 + 0.5) / 5.0;
    float ndlFire = step(0.12, dot(nrm, normalize(vec3(dFire, 18.0)))) * 0.45 + 0.55;
    light += vec3(2.25, 1.12, 0.36) * fireTier * ndlFire * flicker * lamp;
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

// 精雕动态古舟：硬木桅杆与横竹骨 100% 刚性挺拔，仅 8 格纯帆布心随风克制鼓腹与光影呼吸！
vec4 shadeBoat(vec2 p, vec2 fireP, float flicker) {
  vec2 buv = worldToBoatUV(p);
  if (buv.x < -0.01 || buv.x > 1.01 || buv.y < -0.01 || buv.y > 1.01) return vec4(0.0);
  if (buv.x < 0.0 || buv.x > 1.0 || buv.y < 0.0 || buv.y > 1.0) return vec4(0.0);

  // 读取像素级刚柔遮罩（桅杆与横竹骨严格为 0.0，绝不扭曲！）
  float clothFlex = texture(uEmissive, buv).g * step(0.42, buv.x) * step(buv.y, 0.66);

  // 粗像素网格下严禁亚像素 UV 偏移（彻底消除竖影/剪切扭曲），改用纯法线鼓腹呼吸表现海风吹拂！
  float gustBreath = 0.55 + 0.45 * sin(uTime * (1.65 + uWind * 0.95) - buv.y * 2.4);
  float microRipple = sin(uTime * (3.2 + uWind * 2.2) - buv.x * 8.0 + buv.y * 4.2);
  vec2 sampleUV = buv;

  vec2 texDim = vec2(144.0, 84.0);
  vec2 snapBuv = (floor(sampleUV * texDim) + 0.5) / texDim;
  vec4 alb = texture(uAlbedo, snapBuv);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uNormal, snapBuv).rgb * 2.0 - 1.0;
  if (clothFlex > 0.01) {
    float bulge = clothFlex * (0.18 + 0.28 * uWind) * gustBreath;
    nrm.x -= bulge + clothFlex * microRipple * 0.10 * uWind;
    nrm.y += clothFlex * cos(uTime * (1.65 + uWind * 0.95) - buv.y * 2.4) * 0.10 * uWind;
  }
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, sampleUV, fireP, flicker, clothFlex);

  // 仅夜晚点亮船首炭盆热核与 4 帧离散像素跃动火苗 + 偶升火星
  float lamp = uEnvA.x;
  if (lamp > 0.02) {
    vec3 emi = texture(uEmissive, snapBuv).rgb;
    float onlyBowLamp = step(sampleUV.x, 0.10) * lamp;
    lit += emi * onlyBowLamp * vec3(1.85, 1.45, 0.95) * (0.85 + 0.20 * flicker);

    float fStep = floor(uTime * 8.0);
    float fJit = (hash12(vec2(fStep, 3.1)) - 0.5) * 1.2;
    vec2 fOff = floor(p) - floor(fireP + vec2(fJit + 0.4 * uBoatFlip, -1.0));
    float flameDist = length(fOff * vec2(1.25, 0.85));
    if (flameDist < 2.4) {
      lit = mix(lit, vec3(1.95, 1.08, 0.26), 0.90 * lamp);
      if (flameDist < 1.2) lit = vec3(2.45, 2.08, 1.28);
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

// 1:1 同密度独立四态道士（128x32 精灵表，32x32 单格严格对齐 144x84 古舟像素！）
vec4 shadeTaoist(vec2 p, vec2 fireP, float flicker, out vec2 rodBaseWorld, out vec2 rodTipWorld, out vec2 scarfAnchorWorld) {
  int poseIdx = int(floor(uPose + 0.5));
  vec2 footBuv = poseIdx == 3 ? vec2(0.220, 0.812)
               : poseIdx == 2 ? vec2(0.355, 0.822)
               : poseIdx == 1 ? vec2(0.335, 0.820)
               :                vec2(0.315, 0.812);
  // 1:1 像素密度：32 美术像素 / 84 船高，32 美术像素 / 144 船宽
  float cellH = 32.0 / 84.0;
  float cellW = 32.0 / 144.0;

  // 垂钓竹竿柄与竿梢（从竿柄向前上方伸出 11px 像素竹竿）
  vec2 baseBuv = vec2(
    footBuv.x + (0.375 - 0.5) * cellW,
    footBuv.y - (0.96875 - 0.75) * cellH
  );
  rodBaseWorld = floor(boatUVToWorld(baseBuv));
  rodTipWorld = rodBaseWorld + vec2(-uBoatFlip * 12.0, -5.0 + floor(sin(uTime * 2.0) * 0.8 + 0.5));

  vec2 scarfCell = poseIdx == 0 ? vec2(0.56, 0.34)
                 : poseIdx == 1 ? vec2(0.56, 0.52)
                 : poseIdx == 3 ? vec2(0.58, 0.48)
                 :                vec2(-1.0, -1.0);
  scarfAnchorWorld = boatUVToWorld(vec2(
    footBuv.x + (scarfCell.x - 0.5) * cellW,
    footBuv.y - (0.96875 - scarfCell.y) * cellH
  ));

  vec2 buv = worldToBoatUV(p);
  vec2 cellUV = vec2(
    (buv.x - footBuv.x) / cellW + 0.5,
    0.96875 - (footBuv.y - buv.y) / cellH
  );
  if (cellUV.x < 0.0 || cellUV.x > 1.0 || cellUV.y < 0.0 || cellUV.y > 1.0) return vec4(0.0);

  vec2 pxInCell = floor(cellUV * 32.0) + 0.5;
  vec2 sheetUV = vec2((float(poseIdx) * 32.0 + pxInCell.x) / 128.0, pxInCell.y / 32.0);
  vec4 alb = texture(uTaoistAlb, sheetUV);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uTaoistNrm, sheetUV).rgb * 2.0 - 1.0;
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, buv, fireP, flicker, 0.0);

  if (poseIdx == 1 && (uEnvB.x > 0.3 || uSunGlow > 0.3)) {
    float aura = step(0.18, 0.42 - length(cellUV - vec2(0.5, 0.65))) * (0.5 + 0.5 * sin(uTime * 1.8));
    lit += vec3(0.22, 0.48, 0.58) * aura * 0.14;
  }
  return vec4(lit, 1.0);
}

// 合成古舟 + 桅顶像素红带 + 1:1 道士 + 像素竹钓竿与硬边银丝鱼线
vec4 shadeVessel(vec2 p, vec2 fireP, float flicker, bool drawLine) {
  vec4 boat = shadeBoat(p, fireP, flicker);
  vec2 ip = floor(p);

  // 1. 桅杆顶端迎风飘扬的暗朱像素测风带
  vec2 mastTopP = boatUVToWorld(vec2(0.5556, 0.012));
  vec4 mastFlag = evalRibbon(p, mastTopP, floor(12.0 + 4.0 * uWind), 0.7, 0.4, vec3(0.68, 0.18, 0.14), fireP, flicker);
  vec4 outCol = mix(boat, mastFlag, mastFlag.a * (1.0 - boat.a * 0.6));

  // 2. 1:1 独立道士 + 斗笠后 1px 像素青灰飘带
  vec2 rodBase, rodTip, scarfAnchor;
  vec4 taoist = shadeTaoist(p, fireP, flicker, rodBase, rodTip, scarfAnchor);
  int poseIdx = int(floor(uPose + 0.5));
  if (poseIdx != 2) {
    vec4 scarf = evalRibbon(p, scarfAnchor, floor(5.0 + 2.0 * uWind), 0.1, 2.1, vec3(0.32, 0.38, 0.44), fireP, flicker);
    outCol = mix(outCol, scarf, scarf.a * (1.0 - taoist.a));
  }
  outCol = mix(outCol, taoist, taoist.a);

  // 3. 垂钓姿态：1px 像素竹钓竿 + 硬边像素鱼线
  if (drawLine && poseIdx == 3) {
    // 像素竹竿（从 rodBase 到 rodTip）
    float dxR = (ip.x - rodBase.x) * (-uBoatFlip);
    float lenR = abs(rodTip.x - rodBase.x);
    if (dxR >= 0.0 && dxR <= lenR) {
      float tR = dxR / max(1.0, lenR);
      float rodY = floor(mix(rodBase.y, rodTip.y, tR) + 0.5);
      if (abs(ip.y - rodY) < 0.6) {
        vec3 rodCol = applySurfaceLighting(vec3(0.58, 0.44, 0.26), vec3(0.0, -0.5, 0.85), p, worldToBoatUV(p), fireP, flicker, 0.0);
        outCol = vec4(rodCol, 1.0);
      }
    }
    // 硬边 1px 像素银丝鱼线
    vec2 waterHit = floor(vec2(rodTip.x - uBoatFlip * (14.0 + sin(uTime * 1.4) * 1.5), uHorizonPx + 14.0));
    if (ip.y >= rodTip.y && ip.y <= waterHit.y) {
      float t = sat((ip.y - rodTip.y) / max(1.0, waterHit.y - rodTip.y));
      float sag = sin(t * 3.14159) * (2.0 + uWind * 2.5) * uBoatFlip;
      float lineX = floor(mix(rodTip.x, waterHit.x, t) + sag + 0.5);
      if (abs(ip.x - lineX) < 0.6) {
        vec3 lineCol = mix(vec3(0.68, 0.80, 0.90), vec3(0.98, 0.90, 0.72), uSunGlow);
        if (uEnvA.x > 0.1) lineCol += vec3(0.70, 0.42, 0.16) * step(length(p - fireP), 26.0) * uEnvA.x;
        outCol = mix(outCol, vec4(lineCol, 1.0), 0.72 * (1.0 - outCol.a * 0.7));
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

// 干净实心像素日月盘（柔和大气光晕移至高清合成层，彻底告别粗糙同心光带！）
vec4 pixelCelestial(vec2 pix, float horizonPx) {
  float radN = uSunCfg.z;
  if (radN < 0.002 || pix.y >= horizonPx + 1.0) return vec4(0.0);
  vec2 center = floor(uSunCfg.xy * uLogical);
  float radPx = max(6.0, radN * uLogical.y * 1.06);
  vec2 d = floor(pix) - center;
  float dist = length(d);
  if (dist >= radPx) return vec4(0.0);

  if (uSunCfg.w > 0.5) {
    float mare = step(0.56, vnoise(d * 0.24 + vec2(3.1, 1.7)));
    return vec4(mix(vec3(0.96, 0.98, 0.90), vec3(0.76, 0.85, 0.84), mare * 0.42), 1.0);
  }
  return vec4(mix(uSunCol * 1.12, vec3(1.32, 1.22, 0.96), 0.58), 1.0);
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

// 硬边错落像素云朵（恒定单调向左缓慢漂移，绝不左右倒退；云朵疏朗断开不连成深色死带！）
vec4 pixelClouds(vec2 pix, float horizonPx) {
  if (pix.y >= horizonPx - 4.0) return vec4(0.0);
  vec2 ip = floor(pix);
  // 严禁乘波动的 uWind*uTime（否则风弱时会倒退！），改为恒定单调缓慢漂移
  float wx1 = ip.x + uWorldX * 0.06 + uTime * 1.45;
  float wx2 = ip.x + uWorldX * 0.13 + uTime * 2.55;

  // 云层 1：高空疏朗断开的小云团（加入大尺度聚散包络 break1，绝不连成一整条）
  float band1 = exp(-pow((ip.y - horizonPx * 0.25) / (horizonPx * 0.11), 2.0));
  float break1 = smoothstep(0.32, 0.72, vnoise(vec2(wx1 * 0.011 + 4.1, 2.3)));
  float n1 = fbm(vec2(wx1 * 0.026, ip.y * 0.16)) * (0.65 + 0.35 * break1);
  float c1 = step(0.64, n1 * 0.84 + band1 * 0.22);

  // 云层 2：中低空掠过日月的轻盈细云缕
  float band2 = exp(-pow((ip.y - uSunCfg.y * uLogical.y - 2.0) / (horizonPx * 0.10), 2.0));
  float break2 = smoothstep(0.28, 0.68, vnoise(vec2(wx2 * 0.014 + 13.7, 5.9)));
  float n2 = fbm(vec2(wx2 * 0.032 + 19.3, ip.y * 0.22 + 7.1)) * (0.68 + 0.32 * break2);
  float c2 = step(0.64, n2 * 0.82 + band2 * 0.26);

  float cloud = max(c1 * 0.72, c2);
  if (cloud < 0.05) return vec4(0.0);
  // 明亮柔和的 2 档云色（不再出现压抑发黑的连体深云）
  float hi = step(0.70, max(n1 * 0.84 + band1 * 0.22, n2 * 0.82 + band2 * 0.26));
  vec3 cLo = mix(uSkyMid * 0.92, uSkyLow * 0.72, 0.35);
  vec3 cHi = mix(uSkyLow * 0.72, uCloudHi * 0.95, 0.55);
  vec3 cCol = mix(cLo, cHi, hi);
  return vec4(cCol, cloud * (0.38 + 0.30 * c2));
}

// 极稀疏远海淡墨仙岛（大部分航程虚无海天一色）
float distantIsland(vec2 pix) {
  float period = 1800.0;
  float wx = pix.x + uWorldX * 0.14;
  float seg = floor(wx / period);
  float lx = mod(wx, period) - period * 0.5;
  float h = hash12(vec2(seg, 11.7));
  if (h < 0.46) return 0.0;
  float span = 44.0 + hash12(vec2(seg, 3.1)) * 34.0;
  float u = lx / span;
  if (abs(u) > 1.2) return 0.0;
  float peak = (9.5 + hash12(vec2(seg, 5.9)) * 9.5) * (1.0 - uCinematic * 0.18);
  float profile = exp(-u * u * 3.2) * peak + exp(-pow((u - 0.38) * 3.0, 2.0)) * peak * 0.50;
  profile *= 0.86 + 0.14 * vnoise(vec2(wx * 0.08, seg));
  float hFromSea = uHorizonPx - pix.y;
  return smoothstep(profile + 1.4, profile - 1.2, hFromSea) * step(0.0, hFromSea);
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
  return acc * rainAmt * (0.26 + nearLamp * 0.68 + uFlash * 0.65);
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

// 100% 刚性 3 帧往复循环采样百丈云海腾蛇 (288x330, 每帧 288x110) — 0 扭曲！
vec4 sampleTengsheAnim(vec2 ip, vec2 centerPos) {
  vec2 d = ip - floor(centerPos);
  if (abs(d.x) >= 144.0 || abs(d.y) >= 55.0) return vec4(0.0);
  vec2 local = d + vec2(144.0, 55.0);
  int step4 = int(mod(floor(uTime * 2.1), 4.0));
  int frame = (step4 == 3) ? 1 : step4;
  vec2 uv = vec2((floor(local.x) + 0.5) / 288.0, (float(frame) * 110.0 + floor(local.y) + 0.5) / 330.0);
  return texture(uTengsheAnim, uv);
}

// 渲染限色像素天空（远云 → 苍穹百丈云海腾蛇穿云遨游 → 近云遮挡 → 掠月飞鸟！）
vec3 evalSky(vec2 suv, vec2 pix, float horizonN) {
  vec2 ip = floor(pix);
  float yt = sat(pix.y / max(1.0, uHorizonPx));
  float t1 = ditherStep(smoothstep(0.0, 0.58, yt), 5.0, pix);
  float t2 = ditherStep(smoothstep(0.46, 1.0, yt), 5.0, pix);
  vec3 bg = mix(uSkyTop, uSkyMid, t1);
  bg = mix(bg, uSkyLow, t2);

  bg += starField(pix, uHorizonPx);
  vec4 cel = pixelCelestial(pix, uHorizonPx);
  bg = cel.a > 0.5 ? cel.rgb : (bg + cel.rgb);

  // 远层高空疏云（画在腾蛇身后，垫出深远天穹）
  float wx1 = ip.x + uWorldX * 0.06 + uTime * 1.45;
  float band1 = exp(-pow((ip.y - uHorizonPx * 0.25) / (uHorizonPx * 0.11), 2.0));
  float break1 = smoothstep(0.32, 0.72, vnoise(vec2(wx1 * 0.011 + 4.1, 2.3)));
  float n1 = fbm(vec2(wx1 * 0.026, ip.y * 0.16)) * (0.65 + 0.35 * break1);
  float c1 = step(0.64, n1 * 0.84 + band1 * 0.22);
  if (c1 > 0.5 && pix.y < uHorizonPx - 4.0) {
    float hi1 = step(0.70, n1 * 0.84 + band1 * 0.22);
    vec3 c1Col = mix(mix(uSkyMid * 0.92, uSkyLow * 0.72, 0.35), mix(uSkyLow * 0.72, uCloudHi * 0.95, 0.55), hi1);
    bg = mix(bg, c1Col + vec3(0.14, 0.22, 0.34) * uFlash, 0.42);
  }

  // === 天空巨物：苍穹云海腾蛇（大弧度 S 形翻涌遨游 + 振翅节拍推进 + 强空气透视距离感！）===
  if (pix.y < uHorizonPx - 6.0 && uHorizonPx > 72.0) {
    float tsPeriod = 34.0;
    float tst = mod(uTime + 11.0, tsPeriod) / tsPeriod;
    // 振翅拍云节拍变速：振翅推进略快、滑翔略缓，充满鲜活遨游感！
    float tsProg = tst + sin(uTime * 3.3) * 0.0045 + sin(tst * 12.566) * 0.018;
    float tx = mix(uLogical.x + 170.0, -170.0, tsProg);
    // 高空大弧度俯冲—拔升翻涌遨游曲线（绝非呆板直线！）
    float ty = uHorizonPx * 0.34 + sin(tsProg * 6.283 + 0.4) * (uHorizonPx * 0.16)
             + cos(uTime * 1.05) * 4.0;
    vec4 tsPx = sampleTengsheAnim(ip, vec2(tx, ty));
    if (tsPx.a > 0.5) {
      // 保留淡金竖瞳与金角微光，其余苍鳞融入天空空气透视（随高度与曲线远近呼吸！）
      bool isGoldEye = (tsPx.r > 0.62 && tsPx.g > 0.50 && tsPx.b < 0.42);
      float airFog = 0.42 + 0.14 * sin(tsProg * 6.283);
      vec3 skyTint = mix(uSkyMid, uSkyLow, sat(ip.y / max(1.0, uHorizonPx)));
      vec3 tsCol = tsPx.rgb * mix(0.68, 1.05, 0.35 + 0.65 * uSunGlow);
      // 日出/日落时腾蛇边缘沾染一丝暖霞，星夜融入幽蓝夜空
      tsCol = mix(tsCol, skyTint * 1.08, isGoldEye ? 0.10 : airFog);
      if (isGoldEye) tsCol += vec3(0.45, 0.32, 0.08) * (0.65 + 0.35 * uEnvA.x);
      tsCol += vec3(0.24, 0.34, 0.52) * uFlash;
      bg = tsCol;
    }
  }

  // 近层低空轻盈云缕（画在腾蛇前方！腾蛇穿云破雾若隐若现，距离感与压迫感直接拉满！）
  float wx2 = ip.x + uWorldX * 0.13 + uTime * 2.55;
  float band2 = exp(-pow((ip.y - uSunCfg.y * uLogical.y - 2.0) / (uHorizonPx * 0.11), 2.0));
  float break2 = smoothstep(0.28, 0.68, vnoise(vec2(wx2 * 0.014 + 13.7, 5.9)));
  float n2 = fbm(vec2(wx2 * 0.032 + 19.3, ip.y * 0.22 + 7.1)) * (0.68 + 0.32 * break2);
  float c2 = step(0.63, n2 * 0.82 + band2 * 0.27);
  if (c2 > 0.5 && pix.y < uHorizonPx - 4.0) {
    float hi2 = step(0.70, n2 * 0.82 + band2 * 0.27);
    vec3 c2Col = mix(mix(uSkyMid * 0.92, uSkyLow * 0.72, 0.35), mix(uSkyLow * 0.72, uCloudHi * 0.95, 0.55), hi2);
    bg = mix(bg, c2Col + vec3(0.14, 0.22, 0.34) * uFlash, 0.68);
  }

  // 掠过日月前方的像素飞鸟剪影（同时作为高空腾蛇的绝佳尺度参照！）
  float bird = pixelBirds(pix, uHorizonPx);
  if (bird > 0.5) {
    bg = mix(uSkyTop * 0.45, vec3(0.04, 0.06, 0.10), 0.75);
  }
  return bg;
}

// 近中景清晰跃水银豚（体长 ~13px，高跃 22px，亮银肚皮 + 青蓝脊背 + 醒目起落水花与涟漪，0 扭曲！）
vec3 evalJumpingDolphin(vec2 ip, float seaY) {
  float cycle = 9.0;
  float t = mod(uTime + 1.8, cycle);
  if (t > 2.4) return vec3(0.0);
  float seg = floor((uTime + 1.8) / cycle);
  // 落在船身前方的开阔近中景海面，一眼清晰可见！
  float startX = uLogical.x * (0.28 + hash12(vec2(seg, 4.7)) * 0.44);
  float dir = hash12(vec2(seg, 9.1)) > 0.5 ? 1.0 : -1.0;
  float jumpY = floor(seaY);
  float bodyType = 0.0; // 1=青蓝脊背, 2=亮银肚皮
  float splash = 0.0;

  // 1. 跃水主段 (0.12 .. 1.48s)
  if (t >= 0.12 && t <= 1.48) {
    float p = (t - 0.12) / 1.36;
    float px = floor(startX + dir * p * 44.0);
    float py = floor(jumpY - 4.0 * p * (1.0 - p) * 23.0);
    vec2 d = ip - vec2(px, py);
    d.x *= dir;
    if (abs(d.x) <= 7.0 && abs(d.y) <= 5.0 && ip.y <= jumpY) {
      if (p < 0.34) {
        // 帧 0：昂首跃出水面（45° 斜向上）
        bool back = (d.x >= -4.0 && d.x <= 3.0 && abs(d.y + floor(d.x * 0.7)) <= 1.0)
                 || (d.x == 0.0 && d.y == -2.0) || (d.x == -1.0 && d.y == -2.0)
                 || (d.x == -5.0 && (d.y == 3.0 || d.y == 4.0));
        bool belly = (d.x >= -2.0 && d.x <= 3.0 && d.y == -floor(d.x * 0.7) + 1.0);
        if (belly) bodyType = 2.0; else if (back) bodyType = 1.0;
      } else if (p < 0.68) {
        // 帧 1：最高点优雅水平拱背滑翔（约 13px 长）
        bool back = (d.x >= -4.0 && d.x <= 5.0 && d.y >= -1.0 && d.y <= 0.0)
                 || (d.x >= -1.0 && d.x <= 1.0 && d.y == -2.0)
                 || (d.x == 0.0 && d.y == -3.0)
                 || (d.x == -5.0 && abs(d.y) <= 1.0) || (d.x == -6.0 && abs(d.y) == 2.0);
        bool belly = (d.x >= -3.0 && d.x <= 4.0 && d.y == 1.0);
        if (belly) bodyType = 2.0; else if (back) bodyType = 1.0;
      } else {
        // 帧 2：优美俯身扎水（45° 斜向下）
        bool back = (d.x >= -4.0 && d.x <= 3.0 && abs(d.y - floor(d.x * 0.7)) <= 1.0)
                 || (d.x == 0.0 && d.y == -2.0) || (d.x == 1.0 && d.y == -2.0)
                 || (d.x == -5.0 && (d.y == -3.0 || d.y == -4.0));
        bool belly = (d.x >= -2.0 && d.x <= 3.0 && d.y == floor(d.x * 0.7) + 1.0);
        if (belly) bodyType = 2.0; else if (back) bodyType = 1.0;
      }
    }
  }
  // 2. 起跳水花 (0.04..0.60s) & 落水大水花涟漪 (1.40..2.30s)
  for (int k = 0; k < 2; k++) {
    float st = k == 0 ? (t - 0.04) : (t - 1.40);
    float sx = k == 0 ? startX : (startX + dir * 44.0);
    if (st >= 0.0 && st < 0.75) {
      float sp = st / 0.75;
      vec2 ds = ip - vec2(floor(sx), jumpY);
      float sprayH = floor(4.0 * sp * (1.0 - sp) * 10.0);
      if (abs(ds.x) <= floor(3.0 + sp * 6.0) && ds.y <= 0.0 && ds.y >= -sprayH) {
        if (hash12(vec2(floor(ds.x), floor(ds.y) + floor(st * 14.0))) > 0.45) splash = 1.0;
      }
      float r1 = 3.0 + sp * 11.0;
      float r2 = 1.0 + sp * 6.0;
      float ell = length(ds * vec2(0.65, 2.2));
      if ((abs(ell - r1) < 1.0 || abs(ell - r2) < 0.85) && ds.y >= -1.0) splash = max(splash, 0.85);
    }
  }
  return vec3(bodyType, splash, 0.0);
}

//__UNDERWATER__

// 船底吃水线处的起伏 2D 像素前景海浪轮廓（随航行滚过，浪峰吞没船底、浪谷露红舷！）
float hullWaveOffset(float x) {
  float w1 = sin((x + uWorldX * 0.62) * 0.095 + uTime * 2.55) * 1.85;
  float w2 = sin((x + uWorldX * 0.95) * 0.21 - uTime * 3.45 + 1.3) * 1.05;
  return floor((w1 + w2) * (0.72 + 0.55 * uEnvB.z) + 0.5);
}

vec3 renderScene(vec2 suv, vec2 fragPx) {
  vec2 pix = floor(suv * uLogical) + 0.5;
  float horizonN = uHorizonPx / uLogical.y;
  float flicker = 0.90 + 0.10 * sin(uTime * 12.0);
  vec2 fireP = boatUVToWorld(vec2(0.029, 0.660));
  float effHorizonPx = floor(uHorizonPx);
  // 常态航行船坐进海面中景(远海下方 10px)；垂钓下摇时切为水线平视切面，夹层收拢为 0，无缝过渡！
  float seaBackDepth = floor(10.0 * (1.0 - uDive) + 0.5);
  float baseWaterY = effHorizonPx + seaBackDepth; // 全局恒定水平基准（严禁含 pix.x 波形，杜绝水下生物按列扭曲！）
  float waterlineY = baseWaterY + hullWaveOffset(pix.x);

  vec3 bg = evalSky(suv, pix, horizonN);

  // 极稀疏淡墨远岛（垂钓水下切面时淡出）
  float isl = distantIsland(pix) * (1.0 - uDive);
  if (isl > 0.5) {
    vec3 islCol = mix(uWaterFar * 0.65, uSkyLow * 0.55, 0.45);
    bg = mix(bg, islCol, 0.62);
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

    // 1. 限色 5 阶 Bayer 抖动深海基底
    float seaBand = ditherStep(pow(dn, 0.78), 5.0, pix);
    vec3 waterCol = mix(uWaterFar, uWaterNear, seaBand);
    if (wd < 1.0) waterCol = mix(waterCol, mix(uSkyLow, uCrestCol, 0.5), 0.55);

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

    // 3. 多层视差水平短横线像素波纹（远密近疏、向左滚过）
    float zScale = mix(0.28, 1.0, pow(dn, 0.65));
    float speedX = uWorldX * (0.20 + 0.85 * zScale) + uTime * (4.0 + 11.0 * zScale);
    float segLen = mix(3.0, 12.0, zScale);
    float rowId = floor(wd);
    float segX = floor((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float segLocal = fract((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float hSeg = hash12(vec2(segX, rowId * 1.7 + floor(uTime * 2.6 + rowId * 0.3) * 0.13));

    float dashMask = step(0.12, segLocal) * step(segLocal, 0.86);
    float waveSpark = step(0.64, hSeg) * dashMask;
    float darkTrough = step(hSeg, 0.22) * dashMask;
    waterCol = mix(waterCol, waterCol * 0.78, darkTrough * 0.65);
    waterCol = mix(waterCol, mix(waterCol, uCrestCol, 0.32), waveSpark * (0.35 + 0.30 * dn));

    // 4. 太阳/明月闪烁像素波光柱
    if (uSunCfg.z > 0.002) {
      float sunX = uSunCfg.x * uLogical.x;
      float dxSun = abs(pix.x - sunX);
      float colW = mix(10.0, 34.0, pow(dn, 0.85)) * (0.85 + 0.35 * sin(rowId * 0.6 - uTime * 2.4));
      float inPath = exp(-dxSun * dxSun / max(16.0, colW * colW));
      float glintHash = hash12(vec2(floor((pix.x + speedX * 0.5) / mix(2.0, 8.0, zScale)), rowId * 3.1 + floor(uTime * 4.5) * 0.17));
      float glint = step(1.0 - inPath * 0.82, glintHash);
      vec3 glintCol = (uSunCfg.w > 0.5) ? vec3(0.84, 0.94, 0.98) : mix(uSunCol * 1.15, vec3(1.25, 1.05, 0.68), 0.5);
      waterCol = mix(waterCol, glintCol, glint * (0.72 + 0.25 * (1.0 - dn)));
    }

    // 5. 夜间船首暖橙孤灯水平短横波光倒影
    if (lamp > 0.01 && pix.y >= waterlineY - 1.0) {
      float dxLamp = abs(pix.x - fireP.x);
      float lampW = mix(8.0, 22.0, dn);
      float inLamp = exp(-dxLamp * dxLamp / max(16.0, lampW * lampW)) * exp(-dn * 2.0);
      float lHash = hash12(vec2(floor((pix.x + speedX * 0.4) / 4.0), rowId * 2.3 + floor(uTime * 5.0) * 0.19));
      float lampDash = step(1.0 - inLamp * 0.88, lHash) * lamp * flicker;
      waterCol = mix(waterCol, vec3(1.05, 0.56, 0.18), lampDash * 0.85);
    }

    // 6. 垂钓浮漂像素同心涟漪
    if (int(floor(uPose + 0.5)) == 3) {
      vec2 rodBase, rodTip, scarfTmp;
      shadeTaoist(vec2(-999.0), fireP, flicker, rodBase, rodTip, scarfTmp);
      vec2 bobberP = floor(vec2(rodTip.x - uBoatFlip * (14.0 + sin(uTime * 1.4) * 1.5), effHorizonPx + 14.0));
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

  // 7. 船体与道士绘制在“起伏前景浪脊”上方：浪峰高于吃水线时自然遮挡船底！
  if (pix.y < waterlineY) {
    vec4 vesselPx = shadeVessel(pix, fireP, flicker, true);
    col = mix(col, vesselPx.rgb, vesselPx.a);
  }

  // 8. 船底起伏像素浪脊线 + 拍舷白沫 + 船首破浪飞沫 + 船尾 V 形起伏航迹！
  {
    float bowX = boatUVToWorld(vec2(0.08, 0.92)).x;
    float sternX = boatUVToWorld(vec2(0.92, 0.92)).x;
    float minX = min(bowX, sternX);
    float maxX = max(bowX, sternX);
    float dwWave = pix.y - waterlineY; // 0 = 起伏浪脊线正中

    // 紧贴船底的起伏浪峰亮脊 + 浪谷接触暗影（垂钓态仅在船身下方轻柔过渡，绝不切出硬黑带！）
    if (pix.x >= minX - 6.0 && pix.x <= maxX + 6.0) {
      if (dwWave >= -1.0 && dwWave <= 1.2) {
        float foam = step(0.32, hash12(vec2(floor((pix.x + uWorldX * 0.75 + uTime * 12.0) / 2.0), floor(dwWave))));
        vec3 crestTint = mix(mix(uSkyLow, uWaterFar * 1.4, 0.5), uCrestCol, 0.65);
        col = mix(col, crestTint, foam * (dwWave < 0.4 ? 0.78 : 0.40) * (1.0 - uDive * 0.35));
      } else if (dwWave > 1.2 && dwWave <= 3.0 && uDive < 0.5) {
        col *= 0.78;
      }
    }

    // 船首破浪飞溅水花（在浪脊上方 1-4px 跃动 1px 亮沫）
    float dBow = abs(pix.x - bowX);
    if (dBow < 10.0 && dwWave >= -4.0 && dwWave <= 2.0) {
      float sp = hash12(vec2(floor(pix.x), floor(pix.y) + floor(uTime * 8.0) * 7.0));
      float prob = 0.55 + (dBow / 10.0) * 0.25 + max(0.0, -dwWave) * 0.08;
      if (sp > prob) col = mix(col, uCrestCol * 1.15, 0.88);
    }

    // 船尾起伏 V 形像素航迹
    float behind = (pix.x - sternX) * uBoatFlip;
    if (behind > 0.0 && behind < 76.0) {
      float wakeSpread = 1.5 + behind * 0.13;
      if (dwWave >= -1.0 && dwWave <= wakeSpread + 1.5) {
        float edgeDist = abs(dwWave - wakeSpread * 0.62);
        float wNoise = hash12(vec2(floor((pix.x + uWorldX * 0.85 + uTime * 15.0) / 3.0), floor(dwWave) * 2.1));
        float wakeHit = step(edgeDist, 1.1) * step(0.35 + behind / 95.0, wNoise);
        col = mix(col, uCrestCol, wakeHit * (1.0 - behind / 78.0) * 0.78);
      }
    }
  }

  if (pix.y < effHorizonPx) {
    col += fractalLightning(suv, horizonN);
  }

  // 9. 近中景银豚跃水与醒目起落水花（常态航行可见，位于船前近景海面，一眼清晰灵动！）
  if (uDive < 0.65) {
    float dAlpha = 1.0 - smoothstep(0.15, 0.65, uDive);
    vec3 dol = evalJumpingDolphin(floor(pix), baseWaterY + 18.0);
    if (dol.x > 0.5) {
      vec3 backCol  = mix(vec3(0.16, 0.34, 0.48), uSkyLow * 0.65, 0.25);
      vec3 bellyCol = mix(vec3(0.76, 0.88, 0.94), uCrestCol * 1.05, 0.45);
      col = mix(col, dol.x > 1.5 ? bellyCol : backCol, 0.96 * dAlpha);
    }
    if (dol.y > 0.1) {
      col = mix(col, uCrestCol * 1.15, dol.y * 0.88 * dAlpha);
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
      vec3 baseRain = mix(vec3(0.72, 0.80, 0.82), vec3(0.54, 0.68, 0.86), uEnvB.y);
      vec3 rainCol = mix(baseRain, vec3(1.0, 0.68, 0.36), nearFire * 0.88);
      col += rainCol * step(0.18, rain) * (0.45 + 0.25 * uEnvB.y);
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
