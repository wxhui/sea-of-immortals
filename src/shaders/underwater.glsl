// === 沧溟立体多层海底世界（无沉船、4 层远中近纵深、光线随天气与日月实时流转、0 精灵扭曲、水面渐变过渡）===

// 像素小灵鱼（4-5px 离散帧尾鳍切换，严禁 UV 扭曲）
vec4 evalPixelFish(vec2 ip, vec2 pos, float dir, float phase, vec3 bodyCol, vec3 accentCol) {
  vec2 d = ip - floor(pos);
  d.x *= dir;
  if (abs(d.x) > 4.0 || abs(d.y) > 2.0) return vec4(0.0);
  float tailWig = step(0.5, fract(uTime * 4.2 + phase)) * 2.0 - 1.0;
  bool head = (d.x == 2.0 && d.y == 0.0);
  bool body = (d.x >= -1.0 && d.x <= 1.0 && abs(d.y) <= 1.0);
  bool fin  = (d.x == 0.0 && d.y == -2.0);
  bool tail = (d.x == -2.0 && d.y == 0.0)
           || (d.x == -3.0 && (d.y == tailWig || d.y == 0.0));
  if (!(head || body || fin || tail)) return vec4(0.0);
  vec3 c = (d.x == 1.0 && d.y == 0.0) ? accentCol : (tail || fin ? bodyCol * 0.72 : bodyCol);
  return vec4(c, 1.0);
}

// 像素发光水母（星夜深海缓慢脉动）
vec4 evalJellyfish(vec2 ip, vec2 pos, float phase) {
  vec2 d = ip - floor(pos);
  if (abs(d.x) > 3.0 || d.y < -2.0 || d.y > 5.0) return vec4(0.0);
  float pulse = step(0.5, fract(uTime * 1.1 + phase));
  bool bell = (d.y == -2.0 && abs(d.x) <= 1.0)
           || (d.y == -1.0 && abs(d.x) <= 2.0)
           || (d.y == 0.0 && abs(d.x) <= (pulse > 0.5 ? 2.0 : 1.0));
  float sway = floor(sin(uTime * 2.6 + d.y * 0.9 + phase * 6.0) + 0.5);
  bool tent = (d.y >= 1.0 && d.y <= 4.0) && (abs(d.x - sway) == 1.0 || (d.x == 0.0 && d.y <= 3.0));
  if (!bell && !tent) return vec4(0.0);
  vec3 col = bell ? vec3(0.58, 0.92, 0.98) : vec3(0.28, 0.62, 0.80);
  return vec4(col, bell ? 0.85 : 0.48);
}

// 100% 刚性采样 144x104 海底生物精灵表（idx=0 巨鲲, idx=1 玄龟）——严格遵守铁律：零 UV 扭曲！
vec4 sampleCreatureRigid(vec2 ip, vec2 centerPos, int idx) {
  vec2 d = ip - floor(centerPos);
  if (abs(d.x) > 72.0 || abs(d.y) > 26.0) return vec4(0.0);
  vec2 local = d + vec2(72.0, 26.0);
  if (local.x < 0.0 || local.x >= 144.0 || local.y < 0.0 || local.y >= 52.0) return vec4(0.0);
  vec2 uv = vec2((floor(local.x) + 0.5) / 144.0, (float(idx) * 52.0 + floor(local.y) + 0.5) / 104.0);
  return texture(uUwCreatures, uv);
}

// 随天气与日月方位实时流转的破碎像素丁达尔水下光柱
float evalDynamicWaterRays(vec2 ip, float wd, float dn, float boatShadow) {
  float depthFade = pow(1.0 - dn, 1.20);
  if (depthFade <= 0.02) return 0.0;
  // 入射斜率严格跟随太阳/月亮水平位置：右升向左上斜射、中天垂直、左落反转！
  float sunXNorm = uSunCfg.x;
  float slope = clamp((sunXNorm - 0.5) * 1.15, -0.58, 0.58);
  float sx = ip.x + wd * slope;
  float nWide = vnoise(vec2(sx * 0.036 + uTime * 0.12, 1.7));
  float nFine = vnoise(vec2(sx * 0.092 - uTime * 0.20 + 5.3, wd * 0.008));
  float nShim = vnoise(vec2(sx * 0.17 + uTime * 0.40, wd * 0.022));
  float raw = nWide * 0.55 + nFine * 0.32 + nShim * 0.13;
  float beam = step(0.55, raw) * 0.40 + step(0.66, raw) * 0.38 + step(0.76, raw) * 0.36;
  // 光柱在太阳/月亮正下方最充沛
  float sunFocus = 0.55 + 0.62 * exp(-pow((ip.x - sunXNorm * uLogical.x) / (uLogical.x * 0.46), 2.0));
  // 雨雾/阴天光柱自然减弱；晴天/日出明亮；雷闪瞬间全亮
  float weatherGain = mix(0.45, 1.05, uSunGlow) * (1.0 - uEnvA.w * 0.45) + uFlash * 0.85;
  return ditherStep(sat(beam * sunFocus * depthFade * weatherGain * (1.0 - boatShadow * 0.68)), 3.0, ip);
}

vec3 renderUnderwater(vec2 pix, float waterlineY, vec2 lurePos, vec2 fireP, vec3 skyEdgeCol, float diveAmt) {
  vec2 ip = floor(pix);
  float seaH = max(24.0, uLogical.y - waterlineY);
  float wd = max(0.0, ip.y - waterlineY);
  float dn = sat(wd / seaH);
  float isNight = uSunCfg.w;

  // 古舟正下方的水下遮光阴影
  float hullMinX = min(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float hullMaxX = max(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float underHull = smoothstep(hullMinX - 8.0, hullMinX + 6.0, ip.x) * smoothstep(hullMaxX + 8.0, hullMaxX - 6.0, ip.x);
  float boatShadow = underHull * exp(-wd / 26.0);

  // 1. 随天气与时间实时联动的深海色板（表层承接天空/日光色温，深渊沉入冷冽墨青蓝）
  vec3 sunWarm = mix(vec3(0.42, 0.78, 0.76), normalize(uSunCol + vec3(0.001)) * 0.95, 0.38 * uSunGlow);
  vec3 cSurf = mix(sunWarm, vec3(0.24, 0.44, 0.62), isNight);
  vec3 cTop  = mix(mix(vec3(0.10, 0.34, 0.42), uWaterFar * 1.15, 0.32), vec3(0.045, 0.145, 0.255), isNight);
  vec3 cMid  = mix(vec3(0.040, 0.155, 0.245), vec3(0.018, 0.068, 0.142), isNight);
  vec3 cDeep = mix(vec3(0.014, 0.050, 0.102), vec3(0.006, 0.020, 0.056), isNight);

  float b1 = ditherStep(smoothstep(0.0, 0.42, dn), 4.0, ip);
  float b2 = ditherStep(smoothstep(0.36, 1.0, dn), 4.0, ip);
  vec3 col = mix(mix(cTop, cMid, b1), cDeep, b2);

  // 2. 水面 → 水下平滑渐变过渡带（0..16px：承接天际色 skyEdgeCol，经 Bayer 抖动自然过渡到水体！）
  if (wd < 18.0) {
    float tSurf = 1.0 - wd / 18.0;
    // 紧贴水线 0..6px 柔和吸纳天空/水面折射色温，彻底告别刀切硬边！
    float blendSky = ditherStep(pow(sat(1.0 - wd / 7.5), 1.45), 3.0, ip);
    vec3 transCol = mix(cSurf, mix(skyEdgeCol, cSurf, 0.52), 0.72);
    col = mix(col, transCol, blendSky * (0.78 - boatShadow * 0.48));

    // 水底微起伏折射波纹（随波轻晃，自然引入下方光柱）
    float wA = sin((ip.x + uWorldX * 0.42) * 0.13 + uTime * 2.3 + wd * 0.42);
    float wB = sin((ip.x - uWorldX * 0.20) * 0.24 - uTime * 2.9 - wd * 0.68);
    float rip = wA * 0.55 + wB * 0.45;
    float brightRib = step(0.24 + (1.0 - tSurf) * 0.48, rip) * (1.0 - boatShadow * 0.75);
    col = mix(col, cSurf * 1.12, brightRib * tSurf * 0.55);
    col *= (1.0 - boatShadow * 0.36);
  }

  // 3. 天气/时间联动的破碎像素丁达尔水下光柱 + 夜间船首灯透水微暖光
  float rayAmt = evalDynamicWaterRays(ip, wd, dn, boatShadow);
  vec3 rayCol = mix(mix(vec3(0.18, 0.44, 0.44), uSunCol * 0.34, 0.42 * uSunGlow), vec3(0.08, 0.21, 0.34), isNight);
  rayCol += vec3(0.24, 0.36, 0.52) * uFlash;
  col += rayCol * rayAmt * 0.90;

  if (uEnvA.x > 0.05 && wd < 44.0) {
    float dLampUW = length((ip - vec2(fireP.x, waterlineY)) * vec2(0.85, 1.15));
    float lampPen = ditherStep(exp(-dLampUW / 20.0), 3.0, ip) * uEnvA.x;
    col += vec3(0.42, 0.22, 0.07) * lampPen * 0.75;
  }

  // === 第 1 层：极远景深渊山脊（视差 0.06x，极低对比空气透视）===
  float farX = ip.x + uWorldX * 0.06;
  float farRidgeY = uLogical.y - 54.0 - floor(
    sin(farX * 0.018 + 0.8) * 14.0 + cos(farX * 0.041) * 7.0 + sin(farX * 0.085) * 3.0
  );
  if (ip.y >= farRidgeY) {
    vec3 farCol = mix(cMid * 0.72, cDeep * 1.05, sat((ip.y - farRidgeY) / 48.0));
    col = mix(col, farCol, 0.76);
  }

  // 极远景剪影小鱼群（视差缓游，夹在远山与中景礁岭之间！）
  float scBaseX = mod(uTime * 5.2 + 38.0, uLogical.x + 80.0) - 40.0;
  float scBaseY = waterlineY + seaH * 0.28;
  for (int s = 0; s < 9; s++) {
    float fs = float(s);
    vec2 sp = vec2(
      scBaseX + mod(fs, 5.0) * 9.0 + floor(fs / 5.0) * 5.0 + sin(fs * 2.3) * 3.0,
      scBaseY + floor(fs / 5.0) * 8.0 + sin(fs * 1.7 + uTime * 1.3) * 4.0
    );
    vec2 d = ip - floor(sp);
    if (abs(d.x) <= 2.0 && abs(d.y) <= 1.0 && (d.y == 0.0 || d.x == 0.0 || d.x == -2.0)) {
      col = mix(col, cMid * 0.60, 0.62);
    }
  }

  // === 第 2 层：中远景受光礁石峰峦 + 100% 刚性无扭曲星点巨鲲（视差 0.18x）===
  float midX = ip.x + uWorldX * 0.18;
  float midRidgeY = uLogical.y - 30.0 - floor(
    sin(midX * 0.026 + 2.4) * 10.0 + cos(midX * 0.062) * 5.0
  );
  if (ip.y >= midRidgeY) {
    float md = ip.y - midRidgeY;
    vec3 midCol = mix(cMid * 0.56, cDeep * 0.90, ditherStep(sat(md / 26.0), 3.0, ip));
    // 峰峦顶缘被水下光柱照出 1-2px 淡青亮边，清晰拉开前后两层山体！
    if (md < 2.0) midCol = mix(midCol, cSurf * 0.65, 0.35 + 0.45 * rayAmt);
    col = midCol;
  }

  // 星点巨鲲（完全刚性整数平移，零扭曲！游在远山前方、中景鱼群后方）
  {
    float kCycle = 24.0;
    float kt = mod(uTime + 8.0, kCycle) / kCycle;
    float kx = mix(uLogical.x + 84.0, -84.0, kt);
    float ky = waterlineY + seaH * 0.27 + sin(kt * 6.283) * 3.5;
    vec4 kunPx = sampleCreatureRigid(ip, vec2(kx, ky), 0);
    if (kunPx.a > 0.5) {
      // 融入中远景空气透视，受光柱与天气亮度联动
      vec3 kCol = kunPx.rgb * mix(0.62, 1.02, 0.35 + 0.65 * (1.0 - isNight));
      kCol = mix(kCol, cMid * 1.15, 0.18);
      kCol += rayCol * rayAmt * 0.36;
      col = kCol;
    }
  }

  // === 第 3 层：中景垂钓舞台（海底沙床焦散 + 刚性深海玄龟 + 游弋灵鱼群 + 发光水母 + 鱼饵）===
  float nearBedX = ip.x + uWorldX * 0.34;
  float bedY = uLogical.y - 13.0 - floor(sin(nearBedX * 0.042) * 3.5 + cos(nearBedX * 0.095) * 1.5);
  if (ip.y >= bedY) {
    float sd = ip.y - bedY;
    vec3 sandCol = mix(cMid * 0.78, cDeep * 0.75, ditherStep(sat(sd / 14.0), 3.0, ip));
    float cWave = sin((nearBedX + uTime * 6.0) * 0.19 + sin(sd * 0.9) * 1.5)
                + cos((nearBedX - uTime * 4.0) * 0.11 + sd * 0.6);
    float caust = step(0.84, cWave) * (1.0 - sd / 14.0);
    sandCol = mix(sandCol, cSurf * 0.78, caust * (0.35 + 0.65 * rayAmt));
    col = sandCol;
  }

  // 深海玄龟（100% 刚性整数平移，零扭曲！在沙床上方自左向右悠然游过）
  {
    float tCycle = 26.0;
    float tt = mod(uTime + 3.0, tCycle) / tCycle;
    float tx = mix(-48.0, uLogical.x + 48.0, tt);
    float ty = uLogical.y - 34.0 + sin(tt * 6.283 + 1.2) * 2.5;
    vec4 turPx = sampleCreatureRigid(ip, vec2(tx, ty), 1);
    if (turPx.a > 0.5) {
      vec3 tCol = turPx.rgb * mix(0.64, 1.04, 0.35 + 0.65 * (1.0 - isNight));
      tCol += rayCol * rayAmt * 0.34;
      col = tCol;
    }
  }

  // 中景灵鱼群（12 条：9 条结伴流线游弋 + 3 条围着微光鱼饵试探徘徊）
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float dir = (i == 2 || i == 6 || i == 10)
      ? (cos(uTime * (0.85 + fi * 0.06) + fi) >= 0.0 ? 1.0 : -1.0)
      : (mod(fi, 3.0) < 2.0 ? -1.0 : 1.0);
    float fx, fy;
    if (i == 2 || i == 6 || i == 10) {
      fx = lurePos.x + sin(uTime * (0.85 + fi * 0.06) + fi) * 24.0;
      fy = lurePos.y + cos(uTime * 1.2 + fi * 1.9) * 8.0;
    } else {
      float spd = 8.5 + fract(fi * 0.37) * 6.5;
      float span = uLogical.x + 44.0;
      fx = dir > 0.0
        ? mod(uTime * spd + fi * 31.0, span) - 22.0
        : uLogical.x + 22.0 - mod(uTime * spd + fi * 37.0, span);
      fy = waterlineY + 26.0 + (fi / 12.0) * (seaH - 64.0) + sin(uTime * 1.6 + fi * 2.1) * 5.0;
    }
    vec3 fBody = mod(fi, 3.0) < 1.8 ? vec3(0.96, 0.40, 0.20) : vec3(0.96, 0.78, 0.34);
    fBody *= mix(0.76, 1.04, 1.0 - isNight * 0.55);
    vec3 fAcc = vec3(1.0, 0.95, 0.82);
    vec4 fPx = evalPixelFish(ip, vec2(fx, fy), dir, fi * 0.31, fBody, fAcc);
    if (fPx.a > 0.5) col = fPx.rgb;
  }

  // 星夜微光星辉水母
  if (isNight > 0.3) {
    for (int j = 0; j < 2; j++) {
      float fj = float(j);
      float jx = uLogical.x * (0.20 + fj * 0.60) + sin(uTime * 0.55 + fj * 3.1) * 8.0;
      float jy = waterlineY + 28.0 + mod(seaH - 58.0 - uTime * (3.0 + fj * 1.3) + fj * 38.0, max(16.0, seaH - 58.0));
      vec4 jPx = evalJellyfish(ip, vec2(jx, jy), fj * 0.45);
      col = mix(col, jPx.rgb, jPx.a);
    }
  }

  // 垂钓水下银丝鱼线 + 闪烁微光灵饵 + 上升 1px 气泡
  if (ip.y >= waterlineY && ip.y <= lurePos.y + 1.0) {
    float lt = sat((ip.y - waterlineY) / max(1.0, lurePos.y - waterlineY));
    float swayX = floor(sin(uTime * 1.8 - lt * 3.2) * 2.0 * lt + 0.5);
    float lx = floor(lurePos.x + swayX);
    if (abs(ip.x - lx) < 0.6) col = mix(col, cSurf * 1.15, 0.58);
  }
  vec2 lureP = floor(lurePos + vec2(sin(uTime * 1.8 - 3.2) * 2.0, 0.0));
  if (length(ip - lureP) <= 1.5) {
    col = mix(vec3(1.0, 0.78, 0.32), vec3(1.25, 1.06, 0.68), step(0.5, fract(uTime * 2.6)));
  }

  for (int b = 0; b < 7; b++) {
    float fb = float(b);
    float bSpan = max(18.0, (uLogical.y - 26.0) - waterlineY);
    float by = (b < 4 ? lureP.y : (uLogical.y - 24.0)) - mod(uTime * (8.5 + fb * 1.7) + fb * 15.0, bSpan);
    float bx = floor((b < 4 ? lureP.x : uLogical.x * (0.16 + fb * 0.14)) + sin(uTime * 3.0 + by * 0.25 + fb) * 2.0);
    if (by > waterlineY + 3.0 && ip.x == bx && ip.y == floor(by)) {
      col = mix(col, cSurf * 1.25, 0.80);
    }
  }

  // === 第 4 层：前景暗礁、摇曳长海草与点睛珊瑚框景（视差 0.62x，压暗锚定镜头纵深！）===
  float fgX = ip.x + uWorldX * 0.62;
  // 左右近景暗礁石角（形成前景景框，立刻拉出强空间纵深）
  float fgReefL = exp(-pow(ip.x / 24.0, 2.0)) * 16.0;
  float fgReefR = exp(-pow((uLogical.x - ip.x) / 26.0, 2.0)) * 18.0;
  float fgBedY = uLogical.y - 4.0 - floor(max(fgReefL, fgReefR) + sin(fgX * 0.14) * 2.0);
  if (ip.y >= fgBedY) {
    vec3 fgRock = cDeep * 0.58;
    if (ip.y == fgBedY) fgRock = mix(fgRock, cMid * 0.72, 0.65);
    col = fgRock;
  }

  // 左下近景 3 簇有机圆润珊瑚点睛 + 右下 5 缕深色摇曳前景长海草
  vec3 corLo = mix(vec3(0.58, 0.16, 0.15), vec3(0.32, 0.10, 0.15), isNight * 0.65);
  vec3 corHi = mix(vec3(0.94, 0.36, 0.22), vec3(0.58, 0.20, 0.22), isNight * 0.65);
  for (int c = 0; c < 3; c++) {
    float fc = float(c);
    vec2 cc = vec2(6.0 + fc * 7.0, fgBedY - 2.0 - mod(fc, 2.0) * 3.0);
    float rad = 5.0 - fc * 0.7;
    vec2 d = ip - floor(cc);
    if (length(d) <= rad) {
      float n = vnoise(ip * 0.45 + vec2(fc * 5.1, 2.3));
      if (n > 0.36 || length(d) < rad * 0.55) col = d.y < -1.0 ? corHi : corLo;
    }
  }
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    float kx = uLogical.x - 6.0 - fk * 5.5;
    float kh = 18.0 + mod(fk * 7.0, 14.0);
    float hBed = fgBedY - ip.y;
    if (hBed >= 0.0 && hBed <= kh) {
      float sway = floor(sin(uTime * 1.6 + fk * 1.7 - hBed * 0.18) * (hBed / kh) * 2.5 + 0.5);
      if (abs(ip.x - (kx + sway)) <= (hBed < kh * 0.45 ? 1.0 : 0.4)) {
        col = mix(cDeep * 0.52, vec3(0.08, 0.28, 0.26) * (1.0 - isNight * 0.40), hBed / kh);
      }
    }
  }

  return col;
}
