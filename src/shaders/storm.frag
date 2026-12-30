#version 300 es
precision highp float;

// === 沧溟寻仙 V2 · 透视海浪 / 动帆风力 / 立体阳光 / 独立四态道士 / 分形雷雨 ===
uniform sampler2D uAlbedo;     // 300x201 空甲板精雕古舟
uniform sampler2D uNormal;     // 300x201 古舟法线
uniform sampler2D uEmissive;   // 300x201 古舟自发光遮罩
uniform sampler2D uTaoistAlb;  // 256x64 独立道士四态精灵 (0立 1坐 2卧 3钓)
uniform sampler2D uTaoistNrm;  // 256x64 道士法线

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

// 统一立体光影着色器（用于古舟与独立道士）：强对比斜阳 + 迎光金边 + 帆布透光 + 仅夜船首灯 + 雷电
vec3 applySurfaceLighting(vec3 alb, vec3 nrm, vec2 p, vec2 buv, vec2 fireP, float flicker, float isSail) {
  float topMask = smoothstep(0.96, 0.08, buv.y);
  vec3 skyDir = normalize(vec3(0.20, -0.92, 0.34));
  float skyRim = max(0.0, dot(nrm, skyDir));
  vec3 light = uAmbCol * (0.62 + 0.58 * topMask)
             + uRimCol * skyRim * topMask * (0.28 + 0.22 * (1.0 - uSunGlow));

  // 1. 真实方向日光/月光：随太阳从右向左运行实时改变船上明暗光影与迎光轮廓金边！
  if (dot(uSunCol, uSunCol) > 0.001) {
    vec2 sunPx = uSunCfg.xy * uLogical;
    vec2 toSun2 = sunPx - p;
    vec3 sunDir = normalize(vec3(toSun2, 46.0));
    float ndl = max(0.0, dot(nrm, sunDir));
    // 太阳所在侧的自然明暗梯度（右升照亮船头、左落照亮船尾，立体明暗一目了然！）
    float sunDirSign = sign(uSunCfg.x - (uBoatRect.x / uLogical.x));
    float sideAlign = ((buv.x - 0.5) * uBoatFlip) * sunDirSign;
    float macroShade = mix(0.68, 1.32, smoothstep(-0.42, 0.42, sideAlign));
    // 船舱下方和船腹自然阴影对比
    float hullShadow = mix(0.70, 1.08, smoothstep(0.92, 0.56, buv.y));
    float shadowFactor = mix(1.0, macroShade * hullShadow, 0.72 * uSunGlow + 0.25);

    light += uSunCol * (0.14 + 0.86 * pow(ndl, 0.88)) * shadowFactor * (0.76 + 0.28 * topMask);

    // 迎光面锐利暖金轮廓光（Rim Light）
    float rim = pow(max(0.0, dot(normalize(vec3(nrm.xy, 0.25)), normalize(vec3(toSun2, 12.0)))), 2.4);
    light += uRimCol * rim * (0.36 + 0.55 * uSunGlow) * topMask;

    // 帆布阳光半透明透射（日出/烈日/日落时中式布帆沐浴在温暖透光里！）
    if (isSail > 0.01 && uSunGlow > 0.05) {
      light += uSunCol * isSail * uSunGlow * 0.28 * (0.6 + 0.4 * topMask);
    }
  }

  // 2. 船首唯一孤灯（严格仅夜晚亮起：星夜 & 暴雨！）
  float lamp = uEnvA.x;
  if (lamp > 0.01) {
    vec2 dFire = fireP - p;
    float distFire = length(dFire);
    float ndlFire = 0.26 + 0.74 * max(0.0, dot(nrm, normalize(vec3(dFire, 16.0))));
    float attFire = 1.0 / (1.0 + pow(distFire / 29.0, 2.10));
    float softBounce = 1.0 / (1.0 + pow(distFire / 70.0, 2.0));
    light += (vec3(3.25, 1.56, 0.46) * attFire * ndlFire
           + vec3(0.44, 0.21, 0.06) * softBounce) * flicker * lamp;
  }

  // 3. 雷霆双闪与云海余晖
  if (uFlash > 0.01) {
    vec3 boltDir = normalize(vec3(uBoltX * uLogical.x - p.x, -95.0, 34.0));
    light += vec3(1.28, 1.52, 1.88) * uFlash * (0.36 + 0.64 * max(0.0, dot(nrm, boltDir)));
  }

  vec3 lit = alb * light;

  // 暗夜船尾自然沉入夜色
  float farDark = smoothstep(0.38, 0.94, buv.x);
  lit *= (1.0 - farDark * uEnvA.y * (1.0 - uFlash * 0.85));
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

// 物理飘带辅助函数：绘制桅顶测风长带或道士斗笠/剑穗细飘带（真飘动、零本体扭曲！）
vec4 evalRibbon(vec2 p, vec2 anchorP, float lenPx, float baseW, float phaseOff, vec3 baseTint, vec2 fireP, float flicker) {
  // 风吹方向与船行进方向相反（船首朝右时风带向左后飘扬；船首朝左时向右后飘扬）
  float dir = uBoatFlip; // uBoatFlip=-1(船朝右) -> 风带向左(-1)飘；uBoatFlip=1(船朝左) -> 向右(+1)飘
  float dx = (p.x - anchorP.x) * dir;
  if (dx < -0.5 || dx > lenPx + 1.0) return vec4(0.0);
  float t = sat(dx / max(1.0, lenPx));
  // 风小时自然微垂、狂风时猎猎平飞并伴随顺畅行进波浪
  float droop = mix(lenPx * 0.34, lenPx * 0.06, sat(uWind)) * (t * t);
  float waveAmp = (0.65 + 1.75 * uWind) * pow(t, 1.15);
  float wave = sin(uTime * (5.8 + uWind * 6.5) - t * 6.8 + phaseOff) * waveAmp
             + sin(uTime * (9.4 + uWind * 5.0) - t * 11.5 + phaseOff * 1.7) * waveAmp * 0.28;
  float ribbonY = anchorP.y + droop + wave;
  float halfW = baseW * mix(1.0, 0.22, t);
  float dy = abs(p.y - ribbonY);
  float a = smoothstep(halfW + 0.45, max(0.05, halfW - 0.35), dy) * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.90, t);
  if (a < 0.02) return vec4(0.0);

  vec3 nrm = normalize(vec3(0.0, (p.y - ribbonY) / max(0.4, halfW) * 0.5, 0.85));
  vec2 buv = worldToBoatUV(p);
  vec3 lit = applySurfaceLighting(baseTint, nrm, p, buv, fireP, flicker, 0.65);
  return vec4(lit, a);
}

// 独立四态道士（0站立 / 1盘坐 / 2斜躺 / 3垂钓）：本体与古剑 100% 刚性清晰绝不扭曲！
vec4 shadeTaoist(vec2 p, vec2 fireP, float flicker, out vec2 rodTipWorld, out vec2 scarfAnchorWorld) {
  int poseIdx = int(floor(uPose + 0.5));
  // 船体 UV 中的道士脚底锚点（新船前甲板宽敞，坐/卧/立稳居前中甲板，垂钓靠船首）
  vec2 footBuv = poseIdx == 3 ? vec2(0.215, 0.810)
               : poseIdx == 2 ? vec2(0.355, 0.822)
               : poseIdx == 1 ? vec2(0.335, 0.820)
               :                vec2(0.315, 0.812);
  // 极细微沉稳呼吸微动（不扭曲任何像素）
  float breath = sin(uTime * (poseIdx == 1 ? 1.45 : 1.95)) * (poseIdx == 2 ? 0.0012 : 0.0022);
  float cellH = 0.34;
  float cellW = cellH * (uBoatRect.w / uBoatRect.z);

  // 垂钓竿梢世界坐标
  vec2 rodBuv = vec2(
    footBuv.x + (0.2188 - 0.5) * cellW,
    footBuv.y - (0.96875 - 0.6094) * cellH + breath + sin(uTime * 2.1) * 0.0025
  );
  rodTipWorld = boatUVToWorld(rodBuv);

  // 斗笠后缘/领口飘带挂点（仅站立/盘坐/垂钓显示一缕极细随风飘带，身体纹丝不动）
  vec2 scarfCell = poseIdx == 0 ? vec2(0.56, 0.37)
                 : poseIdx == 1 ? vec2(0.56, 0.54)
                 : poseIdx == 3 ? vec2(0.58, 0.50)
                 :                vec2(-1.0, -1.0);
  scarfAnchorWorld = boatUVToWorld(vec2(
    footBuv.x + (scarfCell.x - 0.5) * cellW,
    footBuv.y - (0.96875 - scarfCell.y) * cellH + breath
  ));

  vec2 buv = worldToBoatUV(p);
  vec2 cellUV = vec2(
    (buv.x - footBuv.x) / cellW + 0.5,
    0.96875 - (footBuv.y - buv.y + breath) / cellH
  );
  if (cellUV.x < 0.0 || cellUV.x > 1.0 || cellUV.y < 0.0 || cellUV.y > 1.0) return vec4(0.0);

  // 彻底刚性采样 256x64 精灵表（杜绝果冻扭曲！）
  vec2 pxInCell = floor(cellUV * 64.0) + 0.5;
  vec2 sheetUV = vec2((float(poseIdx) * 64.0 + pxInCell.x) / 256.0, pxInCell.y / 64.0);
  vec4 alb = texture(uTaoistAlb, sheetUV);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uTaoistNrm, sheetUV).rgb * 2.0 - 1.0;
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, buv, fireP, flicker, 0.0);

  // 盘坐吐纳在静谧星夜/破晓时身周若隐若现一丝淡青灵韵
  if (poseIdx == 1 && (uEnvB.x > 0.3 || uSunGlow > 0.3)) {
    float aura = smoothstep(0.42, 0.14, length(cellUV - vec2(0.5, 0.68))) * (0.5 + 0.5 * sin(uTime * 1.8));
    lit += vec3(0.28, 0.52, 0.64) * aura * 0.14;
  }
  return vec4(lit, 1.0);
}

// 合成古舟 + 桅顶风带 + 独立道士 + 斗笠微带 + 垂钓动态柔韧鱼线（天空与水面倒影共用！）
vec4 shadeVessel(vec2 p, vec2 fireP, float flicker, bool drawLine) {
  vec4 boat = shadeBoat(p, fireP, flicker);

  // 1. 桅杆顶端迎风猎猎飘扬的暗朱测风长带（真物理飘动，瞬间带来海风感！）
  vec2 mastTopP = boatUVToWorld(vec2(0.5556, 0.012));
  vec4 mastFlag = evalRibbon(p, mastTopP, uBoatRect.z * (0.095 + 0.035 * uWind), 1.35, 0.4, vec3(0.58, 0.16, 0.13), fireP, flicker);
  vec4 outCol = mix(boat, mastFlag, mastFlag.a * (1.0 - boat.a * 0.6));

  // 2. 独立道士 + 斗笠后一缕极细迎风青灰飘带
  vec2 rodTip, scarfAnchor;
  vec4 taoist = shadeTaoist(p, fireP, flicker, rodTip, scarfAnchor);
  int poseIdx = int(floor(uPose + 0.5));
  if (poseIdx != 2) {
    vec4 scarf = evalRibbon(p, scarfAnchor, uBoatRect.z * (0.042 + 0.018 * uWind), 0.72, 2.1, vec3(0.24, 0.30, 0.36), fireP, flicker);
    outCol = mix(outCol, scarf, scarf.a * (1.0 - taoist.a));
  }
  outCol = mix(outCol, taoist, taoist.a);

  // 3. 垂钓姿态：从竿梢绘制一条随风微弧下垂入海的极细银丝鱼线
  if (drawLine && poseIdx == 3) {
    vec2 waterHit = vec2(rodTip.x - uBoatFlip * (22.0 + sin(uTime * 1.4) * 2.5), uHorizonPx + 10.0);
    if (p.y >= rodTip.y - 1.0 && p.y <= waterHit.y + 1.0) {
      float t = sat((p.y - rodTip.y) / max(1.0, waterHit.y - rodTip.y));
      float sag = sin(t * 3.14159) * (3.2 + uWind * 4.2 + sin(uTime * 3.2 + t * 5.0) * 0.8) * uBoatFlip;
      float lineX = mix(rodTip.x, waterHit.x, t) + sag;
      float dLine = abs(p.x - lineX);
      float lineA = smoothstep(0.85, 0.14, dLine) * 0.68;
      vec3 lineCol = mix(vec3(0.62, 0.74, 0.86), vec3(1.0, 0.90, 0.72), uSunGlow);
      if (uEnvA.x > 0.1) lineCol += vec3(0.85, 0.52, 0.20) * exp(-length(p - fireP) / 42.0) * uEnvA.x;
      outCol = mix(outCol, vec4(lineCol, 1.0), lineA * (1.0 - outCol.a * 0.7));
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

// 纯像素同心色阶日月（实心像素盘 + 2 阶加法色阶光圈，自然透亮不发紫！）
vec4 pixelCelestial(vec2 pix, float horizonPx) {
  float radN = uSunCfg.z;
  if (radN < 0.002 || pix.y >= horizonPx + 1.0) return vec4(0.0);
  vec2 center = floor(uSunCfg.xy * uLogical);
  float radPx = max(6.0, radN * uLogical.y * 1.08);
  vec2 d = floor(pix) - center;
  float dist = length(d);

  if (uSunCfg.w > 0.5) {
    if (dist < radPx) {
      float mare = step(0.56, vnoise(d * 0.24 + vec2(3.1, 1.7)));
      return vec4(mix(vec3(0.96, 0.98, 0.90), vec3(0.76, 0.85, 0.84), mare * 0.42), 1.0);
    }
    if (dist < radPx * 1.42) return vec4(vec3(0.16, 0.26, 0.38), 0.0);
    if (dist < radPx * 1.98) return vec4(vec3(0.06, 0.11, 0.19), 0.0);
    return vec4(0.0);
  }

  if (dist < radPx) return vec4(mix(uSunCol * 1.12, vec3(1.32, 1.22, 0.96), 0.58), 1.0);
  if (dist < radPx * 1.48) return vec4(uSunCol * 0.26, 0.0);
  if (dist < radPx * 2.15) return vec4(uSunCol * 0.11, 0.0);
  return vec4(0.0);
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

// 硬边横长分层像素云带（两层不同视差速度，从日月前缓缓飘过）
vec4 pixelClouds(vec2 pix, float horizonPx) {
  if (pix.y >= horizonPx - 3.0) return vec4(0.0);
  vec2 ip = floor(pix);
  // 远层慢云 + 近层稍快细云条（像月夜海港参考视频那样横贯日月前！）
  float wx1 = ip.x + uWorldX * 0.08 + uTime * (1.8 + uWind * 2.4);
  float wx2 = ip.x + uWorldX * 0.16 + uTime * (3.6 + uWind * 4.0);

  // 云层 1：高空横长条云
  float band1 = exp(-pow((ip.y - horizonPx * 0.26) / (horizonPx * 0.14), 2.0));
  float n1 = fbm(vec2(wx1 * 0.022, ip.y * 0.13));
  float c1 = step(0.57, n1 * 0.78 + band1 * 0.34);

  // 云层 2：中低空掠过日月的细长云缕
  float band2 = exp(-pow((ip.y - uSunCfg.y * uLogical.y - 3.0) / (horizonPx * 0.10), 2.0));
  float n2 = fbm(vec2(wx2 * 0.030 + 19.3, ip.y * 0.22 + 7.1));
  float c2 = step(0.60, n2 * 0.76 + band2 * 0.38);

  float cloud = max(c1 * 0.65, c2);
  if (cloud < 0.05) return vec4(0.0);
  // 云顶微亮、云底略暗的 2 档像素云色阶
  float hi = step(0.66, max(n1 * 0.78 + band1 * 0.34, n2 * 0.76 + band2 * 0.38));
  vec3 cCol = mix(uSkyMid * 0.78 + uCloudLo * 0.4, uSkyLow * 0.55 + uCloudHi * 0.65, hi);
  return vec4(cCol, cloud * (0.45 + 0.35 * c2));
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

// 渲染限色像素天空（6 阶 Bayer 抖动色带 + 像素繁星 + 3 阶像素日月 + 硬边横移像素云 + 掠月飞鸟）
vec3 evalSky(vec2 suv, vec2 pix, float horizonN) {
  float yt = sat(pix.y / max(1.0, uHorizonPx));
  float t1 = ditherStep(smoothstep(0.0, 0.58, yt), 5.0, pix);
  float t2 = ditherStep(smoothstep(0.46, 1.0, yt), 5.0, pix);
  vec3 bg = mix(uSkyTop, uSkyMid, t1);
  bg = mix(bg, uSkyLow, t2);

  bg += starField(pix, uHorizonPx);
  vec4 cel = pixelCelestial(pix, uHorizonPx);
  bg = cel.a > 0.5 ? cel.rgb : (bg + cel.rgb); // 实心像素日月盘 + 通透加法光圈

  // 硬边像素云带飘过日月前方
  vec4 cld = pixelClouds(pix, uHorizonPx);
  bg = mix(bg, cld.rgb + vec3(0.14, 0.22, 0.34) * uFlash, cld.a);

  // 掠过日月前方的像素飞鸟剪影
  float bird = pixelBirds(pix, uHorizonPx);
  if (bird > 0.5) {
    bg = mix(uSkyTop * 0.45, vec3(0.04, 0.06, 0.10), 0.75);
  }
  return bg;
}

vec3 renderScene(vec2 suv, vec2 fragPx) {
  vec2 pix = floor(suv * uLogical) + 0.5;
  float aspect = uRes.x / max(1.0, uRes.y);
  float horizonN = uHorizonPx / uLogical.y;
  float flicker = 0.90 + 0.10 * sin(uTime * 12.0);
  vec2 fireP = boatUVToWorld(vec2(0.029, 0.660));
  float effHorizonPx = floor(uHorizonPx);

  vec3 bg = evalSky(suv, pix, horizonN);
  vec3 mistTone = uMistCol + vec3(0.09, 0.13, 0.20) * uFlash;

  // 极稀疏淡墨远岛
  float isl = distantIsland(pix);
  if (isl > 0.5) {
    vec3 islCol = mix(uWaterFar * 0.65, uSkyLow * 0.55, 0.45);
    bg = mix(bg, islCol, 0.62);
  }

  // 夜间船首孤灯的克制阶梯暖光晕（对齐像素网格）
  float dFire = length(floor(pix) - floor(fireP));
  float lamp = uEnvA.x;
  float glowStep = ditherStep(exp(-dFire / 17.0), 4.0, pix);
  vec3 warmGlow = vec3(0.95, 0.48, 0.14) * glowStep * 0.34 * flicker * lamp;

  vec3 col = bg;

  if (pix.y < effHorizonPx) {
    col += warmGlow * 0.5;
    vec4 vesselPx = shadeVessel(pix, fireP, flicker, true);
    col = mix(col, vesselPx.rgb, vesselPx.a);
    col += warmGlow * 0.4;
    col += fractalLightning(suv, horizonN);
  } else {
    // === 水平短横线像素波光海面（吸收月夜海港参考视频：远密近疏、随波闪烁、破浪白沫！）===
    float wd = max(0.0, floor(pix.y - effHorizonPx));
    float seaH = max(12.0, uLogical.y - effHorizonPx);
    float dn = sat(wd / seaH);

    // 1. 限色 5 阶 Bayer 抖动深海基底（告别平滑渐变）
    float seaBand = ditherStep(pow(dn, 0.78), 5.0, pix);
    vec3 waterCol = mix(uWaterFar, uWaterNear, seaBand);

    // 极远海天交界 1px 亮银/晨金细线
    if (wd < 1.0) {
      waterCol = mix(waterCol, mix(uSkyLow, uCrestCol, 0.5), 0.55);
    }

    // 2. 离散行级破碎船体与道士倒影（按行整像素水平错位，清晰不糊！）
    float rowWave = sin(wd * 0.55 - uTime * 3.8 + uWorldX * 0.04)
                  + 0.5 * sin(wd * 1.15 + uTime * 2.4);
    float shiftPx = floor(rowWave * (0.6 + dn * 2.2) + 0.5);
    vec2 reflP = vec2(pix.x + shiftPx, effHorizonPx - wd * 0.92);
    vec4 reflVessel = shadeVessel(reflP, fireP, flicker, false);
    float reflFade = ditherStep(exp(-dn * 1.45), 4.0, pix);
    // 奇数/波谷行略断开，呈现自然水波切碎倒影感
    float cutRow = step(0.18, fract(wd * 0.37 + sin(uTime * 1.9 + wd * 0.4) * 0.25));
    waterCol = mix(waterCol, reflVessel.rgb * 0.68, reflVessel.a * reflFade * (0.45 + 0.45 * cutRow));

    // 3. 多层视差水平短横线像素波纹（远海短而密、近海长而疏，随航行持续向左滚过！）
    float zScale = mix(0.28, 1.0, pow(dn, 0.65)); // 透视速度与尺度
    float speedX = uWorldX * (0.20 + 0.85 * zScale) + uTime * (4.0 + 11.0 * zScale);
    float segLen = mix(3.0, 12.0, zScale);
    float rowId = floor(wd);
    float segX = floor((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float segLocal = fract((pix.x + speedX + hash12(vec2(rowId, 7.3)) * 29.0) / segLen);
    float hSeg = hash12(vec2(segX, rowId * 1.7 + floor(uTime * 2.6 + rowId * 0.3) * 0.13));

    // 基础海面暗/亮短横波纹（让整片海面有鲜活流动感）
    float dashMask = step(0.12, segLocal) * step(segLocal, 0.86);
    float waveSpark = step(0.64, hSeg) * dashMask;
    float darkTrough = step(hSeg, 0.22) * dashMask;
    waterCol = mix(waterCol, waterCol * 0.78, darkTrough * 0.65);
    waterCol = mix(waterCol, mix(waterCol, uCrestCol, 0.32), waveSpark * (0.35 + 0.30 * dn));

    // 4. 太阳/明月正下方的闪烁像素波光柱（宽窄交错的 1px 亮白/鎏金短横条！）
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

    // 5. 夜间船首暖橙孤灯的水平短横像素水波倒影
    if (lamp > 0.01) {
      float dxLamp = abs(pix.x - fireP.x);
      float lampW = mix(8.0, 22.0, dn);
      float inLamp = exp(-dxLamp * dxLamp / max(16.0, lampW * lampW)) * exp(-dn * 2.2);
      float lHash = hash12(vec2(floor((pix.x + speedX * 0.4) / 4.0), rowId * 2.3 + floor(uTime * 5.0) * 0.19));
      float lampDash = step(1.0 - inLamp * 0.88, lHash) * lamp * flicker;
      waterCol = mix(waterCol, vec3(1.05, 0.56, 0.18), lampDash * 0.85);
    }

    // 6. 船吃水线拍舷白沫 + 船首破浪水花 + 船尾像素航迹尾浪！
    float bowX = boatUVToWorld(vec2(0.08, 0.92)).x;
    float sternX = boatUVToWorld(vec2(0.92, 0.92)).x;
    float minX = min(bowX, sternX);
    float maxX = max(bowX, sternX);
    bool underHull = (pix.x >= minX - 2.0 && pix.x <= maxX + 2.0);
    // 紧贴船底的 1-2px 动态白沫水线
    if (underHull && wd <= 2.0) {
      float fLine = step(0.32, hash12(vec2(floor((pix.x + uWorldX * 0.8 + uTime * 14.0) / 3.0), rowId)));
      waterCol = mix(waterCol, uCrestCol, fLine * (wd < 1.0 ? 0.72 : 0.36));
    }
    // 船尾拖出的 V 形像素白色航迹（向船后方延伸渐散）
    float behind = (pix.x - sternX) * uBoatFlip; // 船首朝右(flip=-1)时，船尾在左，behind > 0 表示船尾后方
    if (behind > 0.0 && behind < 72.0) {
      float wakeSpread = 1.5 + behind * 0.12;
      if (wd >= 0.0 && wd <= wakeSpread + 1.5) {
        float edgeDist = abs(wd - wakeSpread * 0.65);
        float wNoise = hash12(vec2(floor((pix.x + uWorldX * 0.9 + uTime * 16.0) / 3.0), rowId * 2.1));
        float wakeHit = step(edgeDist, 1.2) * step(0.38 + behind / 95.0, wNoise);
        waterCol = mix(waterCol, uCrestCol, wakeHit * (1.0 - behind / 75.0) * 0.75);
      }
    }
    // 船首破浪小水花（2-3 像素离散跃动白沫）
    float dBow = abs(pix.x - bowX);
    if (dBow < 9.0 && wd < 3.0) {
      float sp = hash12(vec2(floor(pix.x * 0.5), floor(uTime * 7.0) + wd));
      if (sp > 0.58) waterCol = mix(waterCol, uCrestCol * 1.1, 0.82);
    }

    // 垂钓浮漂入水涟漪（像素同心环）
    if (int(floor(uPose + 0.5)) == 3) {
      vec2 rodTip, scarfTmp;
      shadeTaoist(vec2(-999.0), fireP, flicker, rodTip, scarfTmp);
      vec2 bobberP = floor(vec2(rodTip.x - uBoatFlip * (18.0 + sin(uTime * 1.6) * 2.0), effHorizonPx + 8.0));
      float db = length((floor(pix) - bobberP) * vec2(0.55, 1.7));
      float ring = step(abs(fract(db * 0.16 - uTime * 0.9) - 0.5), 0.12) * step(db, 12.0);
      waterCol = mix(waterCol, uCrestCol, ring * 0.65);
    }

    // 闪电倒影光柱
    if (uFlash > 0.01) {
      float boltRefl = exp(-abs(suv.x - uBoltX) * 8.5) * uFlash * exp(-dn * 1.2);
      waterCol += vec3(0.46, 0.68, 0.96) * boltRefl * 0.55;
    }

    col = waterCol;
  }

  // 2. 像素细雨丝（仅雨天激活）
  vec2 fireScreenPx = (fireP / uLogical) * uRes;
  fireScreenPx.y = uRes.y - fireScreenPx.y;
  float rain = fineCinemaRain(vec2(fragPx.x, uRes.y - fragPx.y), vec2(fireScreenPx.x, uRes.y - fireScreenPx.y), uTime);
  if (rain > 0.001) {
    float nearFire = exp(-dFire / 42.0) * lamp;
    vec3 baseRain = mix(vec3(0.72, 0.80, 0.82), vec3(0.54, 0.68, 0.86), uEnvB.y);
    vec3 rainCol = mix(baseRain, vec3(1.0, 0.68, 0.36), nearFire * 0.88);
    col += rainCol * step(0.18, rain) * (0.45 + 0.25 * uEnvB.y);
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
