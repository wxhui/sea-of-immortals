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

  // 读取像素级刚柔遮罩（桅杆与 5 根横竹骨严格为 0.0，绝不扭曲！）
  float clothFlex = texture(uEmissive, buv).g * step(0.25, buv.x) * step(buv.y, 0.66);

  // 物理正确的单向柔和鼓风呼吸（最大 ~0.9px，且只在柔软帆布格正中微微鼓胀，无任何蛇形高频扭曲！）
  float gustBreath = 0.55 + 0.45 * sin(uTime * (1.45 + uWind * 0.85) - buv.y * 2.4);
  float microRipple = sin(uTime * (3.2 + uWind * 2.4) - buv.x * 9.0 + buv.y * 4.5);
  float billow = clothFlex * (0.0022 + 0.0026 * uWind) * gustBreath;
  vec2 sampleUV = clamp(buv - vec2(billow, clothFlex * microRipple * 0.0005 * uWind), 0.0, 0.999);

  // 确认偏移后仍处于帆布区，防止把相邻刚性竹骨像素拉进帆布
  float sampleFlex = texture(uEmissive, sampleUV).g * step(0.25, sampleUV.x) * step(sampleUV.y, 0.66);
  if (clothFlex > 0.02 && sampleFlex < 0.02) sampleUV = buv;

  vec2 texDim = vec2(300.0, 201.0);
  vec2 snapBuv = (floor(sampleUV * texDim) + 0.5) / texDim;
  vec4 alb = texture(uAlbedo, snapBuv);
  if (alb.a < 0.5) return vec4(0.0);

  vec3 nrm = texture(uNormal, snapBuv).rgb * 2.0 - 1.0;
  // 帆布吸风鼓满时的法线鼓腹弧度：阳光/月光/灯火在 8 格帆布上自然流转呼吸！
  if (clothFlex > 0.01) {
    float bulge = clothFlex * (0.14 + 0.24 * uWind) * gustBreath;
    nrm.x -= bulge + clothFlex * microRipple * 0.09 * uWind;
    nrm.y += clothFlex * cos(uTime * (1.45 + uWind * 0.85) - buv.y * 2.4) * 0.08 * uWind;
  }
  nrm.x *= uBoatFlip;
  nrm = normalize(nrm);

  vec3 lit = applySurfaceLighting(alb.rgb, nrm, p, sampleUV, fireP, flicker, clothFlex);

  // 仅夜晚点亮船首炭盆热核与被风吹斜的跃动焰心
  float lamp = uEnvA.x;
  if (lamp > 0.02) {
    vec3 emi = texture(uEmissive, snapBuv).rgb;
    float onlyBowLamp = step(sampleUV.x, 0.14) * lamp;
    lit += emi * onlyBowLamp * vec3(1.85, 1.50, 1.10) * (0.85 + 0.25 * flicker);

    // 火焰随风向后微斜跃动
    float windTilt = (0.35 + 0.75 * uWind) * uBoatFlip;
    vec2 fOff = p - (fireP + vec2(sin(uTime * 15.0) * 0.45 + windTilt * 0.9, -1.6));
    fOff.x -= fOff.y * 0.28 * windTilt;
    float flameDist = length(fOff * vec2(1.35, 0.72));
    if (flameDist < 3.3) {
      float fCore = smoothstep(3.3, 0.4, flameDist) * flicker * lamp;
      lit = mix(lit, vec3(1.90, 1.10, 0.28), fCore * 0.88);
      if (flameDist < 1.4) lit = mix(lit, vec3(2.45, 2.05, 1.25), fCore);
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
  // 船体 UV 中的道士脚底锚点（垂钓靠船首使竹竿与鱼线伸出船头前方，坐/卧稳居甲板中前部）
  vec2 footBuv = poseIdx == 3 ? vec2(0.172, 0.824)
               : poseIdx == 2 ? vec2(0.242, 0.834)
               : poseIdx == 1 ? vec2(0.226, 0.832)
               :                vec2(0.218, 0.828);
  // 极细微沉稳呼吸微动（不扭曲任何像素）
  float breath = sin(uTime * (poseIdx == 1 ? 1.45 : 1.95)) * (poseIdx == 2 ? 0.0012 : 0.0022);
  float cellH = 0.268;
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
  vec2 mastTopP = boatUVToWorld(vec2(0.4417, 0.022));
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

// 细腻繁星与淡银星河
vec3 starField(vec2 suv, float horizonN) {
  float starsAmt = uEnvB.x;
  if (starsAmt < 0.01) return vec3(0.0);
  float skyMask = smoothstep(horizonN, horizonN * 0.10, suv.y);
  vec2 cell = floor(suv * uLogical * 0.68);
  vec2 f = fract(suv * uLogical * 0.68) - 0.5;
  float h = hash12(cell);
  float star = 0.0;
  if (h > 0.985) {
    float tw = 0.62 + 0.38 * sin(uTime * (1.8 + fract(h * 73.0) * 3.0) + h * 190.0);
    star = smoothstep(0.42, 0.04, length(f)) * tw * (0.55 + 0.45 * fract(h * 31.0));
  }
  float bandCoord = (suv.x * 0.72 + suv.y * 0.58 - 0.54);
  float milky = exp(-bandCoord * bandCoord * 32.0) * fbm(vec2(suv.x * 4.5 + 1.3, suv.y * 7.5)) * 0.135;
  vec3 tint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.94, 0.82), fract(h * 19.0));
  return (tint * star * 1.38 + vec3(0.45, 0.62, 0.92) * milky) * starsAmt * skyMask;
}

// 日出/烈日/日落灿烂太阳（带暖金大气散射 + 柔和穿云曦光）与星夜皎月
vec3 celestialAndSunRays(vec2 suv, float horizonN, float cloudSilver) {
  float rad = uSunCfg.z;
  if (rad < 0.002) return vec3(0.0);
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 d = suv - uSunCfg.xy;
  d.x *= aspect;
  float dist = length(d);
  float aboveSea = smoothstep(horizonN + 0.015, horizonN - 0.015, suv.y);

  // 广阔的 Mie 大气前向暖光散射，让日出与烈日真正有“阳光洒满天海”的通透感！
  float halo = exp(-dist / (rad * 4.2)) * 0.52
             + exp(-dist / (rad * 10.5)) * (0.22 + 0.14 * uSunGlow)
             + exp(-dist / (rad * 24.0)) * (0.14 * uSunGlow);
  float disc = smoothstep(rad * 1.08, rad * 0.80, dist);

  if (uSunCfg.w > 0.5) {
    float mare = fbm(d * 38.0 + vec2(4.2, 1.8));
    vec3 moonFace = mix(vec3(0.84, 0.90, 0.98), vec3(1.06, 1.02, 0.95), smoothstep(0.32, 0.68, mare));
    return (moonFace * disc * 1.36 + vec3(0.48, 0.66, 0.96) * halo * 0.82) * aboveSea;
  }

  float heavyMist = smoothstep(0.74, 0.96, uEnvA.w);
  float softDisc = mix(disc, smoothstep(rad * 2.2, rad * 0.2, dist) * 0.26, heavyMist);
  float rimT = smoothstep(rad * 0.30, rad * 1.0, dist);
  vec3 coreCol = mix(mix(uSunCol * 1.08, vec3(1.55, 1.38, 1.06), 0.52), uSunCol * 1.24, rimT);

  // 非周期自然云隙曦光散射（告别均匀车轮辐条，柔和洒向海天）
  float rays = 0.0;
  if (uSunGlow > 0.15 && heavyMist < 0.7) {
    float ang = atan(d.y, d.x);
    float nRay = fbm(vec2(ang * 2.2 + 3.1, uTime * 0.04));
    float rayMask = smoothstep(0.46, 0.86, nRay) * exp(-dist * 1.8) * smoothstep(rad * 0.8, rad * 3.5, dist);
    rays = rayMask * uSunGlow * (0.14 + 0.10 * cloudSilver) * (1.0 - heavyMist);
  }
  return (coreCol * softDisc * (1.22 - heavyMist * 0.48) + uSunCol * (halo * 0.72 + rays)) * aboveSea;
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

// 渲染天空背景（同时用于天空本体与远海海天一线反射）
vec3 evalSky(vec2 suv, float horizonN, float aspect, out float mistDrift) {
  float cloudSpd = (0.006 + 0.010 * uWind);
  float cx = suv.x * aspect;
  float cyScale = mix(5.8, 3.2, uEnvB.y);
  vec2 cloudUV1 = vec2(cx * 2.1 + uWorldX * 0.00045 - uTime * cloudSpd, suv.y * cyScale);
  vec2 cloudUV2 = vec2(cx * 4.2 + uWorldX * 0.00085 - uTime * cloudSpd * 1.8, suv.y * (cyScale * 1.65) + 3.7);
  float cloudBase = fbm(cloudUV1);
  float cloudDetail = fbm(cloudUV2);
  float cloudLayer = cloudBase * 0.68 + cloudDetail * 0.32;
  float cloudSilver = smoothstep(0.46, 0.78, cloudLayer) * smoothstep(horizonN + 0.01, 0.08, suv.y);
  float cloudUnder = smoothstep(0.32, 0.64, cloudBase) * smoothstep(0.14, 0.62, suv.y) * smoothstep(horizonN + 0.04, 0.54, suv.y);

  float windShear = fbm(vec2((cx + suv.y * 0.36) * 4.8 - uTime * 0.08, suv.y * 2.2));
  float rainVeil = smoothstep(0.50, 0.82, windShear) * smoothstep(horizonN + 0.04, 0.24, suv.y) * 0.055 * uEnvB.y;

  vec3 bg = mix(uSkyTop, uSkyMid, smoothstep(0.0, horizonN * 0.56, suv.y));
  bg = mix(bg, uSkyLow, smoothstep(horizonN * 0.50, horizonN, suv.y));

  bg += starField(suv, horizonN) * (1.0 - cloudSilver * 0.65);
  bg += celestialAndSunRays(suv, horizonN, cloudSilver);

  float boltCloudGlow = exp(-abs(suv.x - uBoltX) * 2.6) * smoothstep(horizonN, 0.08, suv.y);
  float sunCloudBoost = (uSunCfg.z > 0.002) ? exp(-abs(suv.x - uSunCfg.x) * 2.0) * (0.55 + 0.35 * uSunGlow) : 0.0;
  bg += uCloudHi * cloudSilver * (0.85 + sunCloudBoost + uFlash * (3.2 + boltCloudGlow * 4.5));
  bg -= uCloudLo * cloudUnder * (1.0 - uFlash * 0.6);
  bg += vec3(0.10, 0.15, 0.22) * rainVeil * (1.0 + uFlash * 2.2);

  mistDrift = fbm(vec2(cx * 3.0 + uWorldX * 0.0012 - uTime * (0.018 + 0.022 * uWind), suv.y * 10.0));
  float lowMist = exp(-abs(suv.y - horizonN) / (0.045 + uEnvA.w * 0.036)) * (0.62 + 0.48 * mistDrift);
  vec3 mistTone = uMistCol + vec3(0.09, 0.13, 0.20) * uFlash;
  bg = mix(bg, mistTone, sat(lowMist * uEnvA.w));
  return bg;
}

vec3 renderScene(vec2 suv, vec2 fragPx) {
  vec2 pix = suv * uLogical;
  float aspect = uRes.x / max(1.0, uRes.y);
  float horizonN = uHorizonPx / uLogical.y;
  float flicker = 0.90 + 0.10 * sin(uTime * 13.7) + 0.05 * sin(uTime * 23.1);
  vec2 fireP = boatUVToWorld(vec2(0.0562, 0.6656));

  // 微起伏真实远海海平线轮廓（打破呆板一刀切直线！）
  float horizonWave = (vnoise(vec2(pix.x * 0.042 + uWorldX * 0.014, uTime * 0.45)) - 0.5) * (1.0 + 1.4 * uEnvB.z);
  float effHorizonPx = uHorizonPx + horizonWave;

  float mistDrift;
  vec3 bg = evalSky(suv, horizonN, aspect, mistDrift);
  vec3 mistTone = uMistCol + vec3(0.09, 0.13, 0.20) * uFlash;

  // 极稀疏淡墨远岛
  float isl = distantIsland(pix);
  if (isl > 0.01) {
    vec3 islCol = mix(uWaterFar * 0.72, mistTone, 0.48 + 0.35 * uEnvA.w);
    bg = mix(bg, islCol, isl * (0.48 - 0.18 * uEnvB.y));
  }

  // 船首孤灯在夜间空气中的暖橙辉光（白昼严格为 0！）
  float dFire = length(pix - fireP);
  float lamp = uEnvA.x;
  vec3 warmGlow = (vec3(1.0, 0.50, 0.15) * exp(-dFire / 16.0) * 0.46
                + vec3(0.86, 0.40, 0.11) * exp(-dFire / 48.0) * 0.18) * flicker * lamp;

  vec3 col = bg;

  if (pix.y < effHorizonPx) {
    col += warmGlow * 0.42;
    vec4 vesselPx = shadeVessel(pix, fireP, flicker, true);
    col = mix(col, vesselPx.rgb, vesselPx.a);
    col += warmGlow * 0.58;
    col += fractalLightning(suv, horizonN);
  } else {
    // === 物理透视海面 + 菲涅尔海天一线 + 多向碎金鳞波（彻底告别 3 条色素带！）===
    float wd = max(0.0, pix.y - effHorizonPx);
    float seaH = max(12.0, uLogical.y - uHorizonPx);
    float dn = sat(wd / seaH);

    // 真实透视投影海面坐标：远海压缩绵密、近海阔大舒展
    float zDist = 1.0 / (dn + 0.052);
    float worldSeaX = (suv.x - 0.5) * aspect * zDist * 1.15 + uWorldX * 0.018;
    vec2 seaPos = vec2(worldSeaX, zDist * 0.52);

    vec2 slope = computeWaveSlope(seaPos, uTime * (0.75 + 0.45 * uEnvB.z), uEnvB.z);
    vec3 waterN = normalize(vec3(slope.x, 1.0, slope.y));

    // 1. 菲涅尔海天融合：极远海掠射角反射高达 92% 天际霞光，形成浩瀚海天一线！
    float fresnel = mix(0.16, 0.94, pow(1.0 - dn, 2.6));
    float reflSkyY = sat(horizonN - (0.02 + dn * 0.36) + slope.y * 0.04);
    vec3 skyReflCol = mix(uSkyLow, uSkyMid, smoothstep(horizonN, horizonN * 0.42, reflSkyY));
    skyReflCol += uSunCol * exp(-abs(suv.x - uSunCfg.x) * 3.0) * (0.28 + 0.25 * uSunGlow) * (uSunCfg.z > 0.002 ? 1.0 : 0.0);
    skyReflCol += vec3(0.16, 0.24, 0.36) * uFlash;

    vec3 deepSea = mix(uWaterFar, uWaterNear, pow(dn, 0.72));
    vec3 waterCol = mix(deepSea, skyReflCol, fresnel * 0.78);

    // 海浪迎光/背光立体明暗（浪谷深沉、浪背映天光，立体波涛感瞬间浮现！）
    float waveFace = sat(0.5 + slope.y * 1.45);
    waterCol *= mix(0.76, 1.18, waveFace);

    // 海天一线极远亮带（微颤银金线，勾出苍溟天际的浩瀚空间感）
    float horizonLine = exp(-dn * 26.0) * (0.45 + 0.55 * vnoise(vec2(worldSeaX * 0.8, uTime * 0.6)));
    vec3 horizonGlowCol = mix(uMistCol * 1.15, uSunCol * 0.85, 0.35 * uSunGlow);
    waterCol += horizonGlowCol * horizonLine * (0.22 + 0.25 * uSunGlow + 0.22 * uFlash);

    // 2. 船体与独立道士的灵动破碎水面倒影（随四态姿态实时同步！）
    float reflY = effHorizonPx - wd * 0.92 + slope.y * (1.6 + dn * 5.2);
    vec2 reflP = vec2(pix.x + slope.x * (2.5 + dn * 9.5), reflY);
    vec4 reflVessel = shadeVessel(reflP, fireP, flicker, false);
    float fade = exp(-dn * 1.85);
    waterCol = mix(waterCol, reflVessel.rgb * 0.74, reflVessel.a * fade * (0.58 + 0.32 * waveFace));

    // 3. 太阳/明月物理镜面高光：成片自然发散的千点碎金/碎银鳞波！
    if (uSunCfg.z > 0.002) {
      vec3 viewDir = normalize(vec3((suv.x - 0.5) * aspect, 0.38 + dn * 0.45, 1.0));
      vec3 sunDirW = normalize(vec3((uSunCfg.x - 0.5) * aspect, max(0.08, horizonN - uSunCfg.y), 1.0));
      vec3 halfV = normalize(viewDir + sunDirW);
      float specTight = pow(max(0.0, dot(waterN, halfV)), 56.0);
      float specBroad = pow(max(0.0, dot(waterN, halfV)), 14.0);
      float dxSun = abs(suv.x - uSunCfg.x);
      float pathW = 0.032 + dn * 0.16;
      float pathMask = exp(-dxSun * dxSun / (pathW * pathW));
      float fogCut = 1.0 - smoothstep(0.6, 0.98, uEnvA.w) * 0.75;
      waterCol += uSunCol * pathMask * (specTight * 1.45 + specBroad * 0.34) * exp(-dn * 0.55) * fogCut;
    }

    // 4. 夜间船首孤灯落在水浪上的破碎暖橘倒影
    if (lamp > 0.01) {
      float reflFire = exp(-length((reflP - fireP) * vec2(0.84, 0.48)) / 24.0) * flicker * lamp;
      waterCol += vec3(1.18, 0.52, 0.14) * reflFire * (0.35 + 0.85 * waveFace) * exp(-dn * 1.15);
    }

    // 5. 船首破浪白沫尾迹 + 垂钓入水涟漪 + 落雨微水花
    float bowX = boatUVToWorld(vec2(0.04, 0.86)).x;
    float underBoat = smoothstep(uBoatRect.z * 0.54, uBoatRect.z * 0.08, abs(pix.x - uBoatRect.x));
    float bowWake = exp(-abs(pix.x - bowX) / 16.0) * exp(-wd * 0.55);
    float foamNoise = vnoise(vec2(pix.x * 0.24 + uWorldX * 0.14, wd * 0.35 - uTime * 2.2));
    float hullFoam = (exp(-wd * 1.1) * underBoat + bowWake * (0.55 + 0.65 * uWind)) * smoothstep(0.36, 0.82, foamNoise);
    waterCol += uCrestCol * hullFoam * (0.34 + 0.18 * uSunGlow);

    // 垂钓浮漂入水涟漪（与鱼线入水点对齐）
    if (int(floor(uPose + 0.5)) == 3) {
      vec2 rodTip, scarfTmp;
      shadeTaoist(vec2(-999.0), fireP, flicker, rodTip, scarfTmp);
      vec2 bobberP = vec2(rodTip.x - uBoatFlip * (22.0 + sin(uTime * 1.4) * 2.5), effHorizonPx + 10.0);
      float db = length((pix - bobberP) * vec2(0.65, 1.8));
      float ring = smoothstep(0.85, 0.15, abs(fract(db * 0.16 - uTime * 0.9) - 0.5)) * exp(-db * 0.12);
      waterCol += uCrestCol * ring * 0.52;
    }

    // 暴雨/雨雾落水细密小水花涟漪
    if (uEnvA.z > 0.1) {
      vec2 rCell = floor(vec2(worldSeaX * 3.8, zDist * 1.9));
      float rh = hash12(rCell + floor(uTime * 3.5));
      if (rh > 0.965) {
        vec2 rf = fract(vec2(worldSeaX * 3.8, zDist * 1.9)) - 0.5;
        float splash = smoothstep(0.35, 0.05, abs(length(rf) - fract(uTime * 3.5 + rh) * 0.42)) * (1.0 - dn * 0.5);
        waterCol += uCrestCol * splash * 0.24 * uEnvA.z;
      }
    }

    // 闪电倒影光柱
    if (uFlash > 0.01) {
      float boltRefl = exp(-abs(suv.x - uBoltX) * 8.5) * uFlash * (0.45 + 0.75 * waveFace) * exp(-dn * 1.2);
      waterCol += vec3(0.46, 0.68, 0.96) * boltRefl * 0.62;
    }

    // 贴海浮雾柔化海平线
    float waterMist = exp(-wd * 0.15) * (0.50 + 0.35 * mistDrift);
    waterCol = mix(waterCol, mistTone, sat(waterMist * (0.36 + 0.28 * uEnvA.w)));

    col = waterCol;
  }

  // 2. 电影级 3 层高分辨率细雨丝
  vec2 fireScreenPx = (fireP / uLogical) * uRes;
  fireScreenPx.y = uRes.y - fireScreenPx.y;
  float rain = fineCinemaRain(vec2(fragPx.x, uRes.y - fragPx.y), vec2(fireScreenPx.x, uRes.y - fireScreenPx.y), uTime);
  if (rain > 0.001) {
    float nearFire = exp(-dFire / 56.0) * lamp;
    vec3 baseRain = mix(vec3(0.72, 0.80, 0.82), vec3(0.54, 0.68, 0.86), uEnvB.y);
    vec3 rainCol = mix(baseRain, vec3(1.0, 0.68, 0.36), nearFire * 0.88);
    col += rainCol * rain * (0.48 + 0.22 * uEnvB.y);
  }

  // 3. 雷霆闪电余晖照亮天地水汽
  col += vec3(0.22, 0.34, 0.58) * uFlash * 0.13;

  return col;
}

void main() {
  vec2 suv = gl_FragCoord.xy / uRes;
  suv.y = 1.0 - suv.y;

  vec3 col = renderScene(suv, gl_FragCoord.xy);

  // 自适应电影暗角 + 细腻胶片粒 + ACES 色调映射
  vec2 fromCenter = suv - 0.5;
  float vig = 1.0 - dot(fromCenter, fromCenter) * (uEnvB.w + uCinematic * 0.18);
  col *= sat(vig);
  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.0) * 100.0) - 0.5) * 0.009;
  col += grain;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

  frag = vec4(sat(col.r), sat(col.g), sat(col.b), 1.0);
}
