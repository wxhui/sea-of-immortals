// === 沧溟立体多层海底世界（百丈巨鲲 3 帧真动画 + 玄龟 3 帧划水 + 强空气透视距离感 + 天气时间联动光线）===

// 像素小灵鱼（4-5px 离散帧尾鳍切换，零 UV 扭曲）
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

// 像素滑翔魔鬼鱼/鳐鱼（离散 2 帧优雅扇翼）
float evalMantaRay(vec2 ip, vec2 pos, float dir, float phase) {
  vec2 d = ip - floor(pos);
  d.x *= dir;
  if (abs(d.x) > 10.0 || abs(d.y) > 5.0) return 0.0;
  float flap = step(0.5, fract(uTime * 1.45 + phase));
  bool body = (d.x >= -3.0 && d.x <= 4.0 && abs(d.y) <= 1.0)
           || (d.x >= 5.0 && d.x <= 6.0 && d.y == 0.0);
  bool tail = (d.x >= -9.0 && d.x <= -4.0 && d.y == (d.x < -6.0 ? 1.0 : 0.0));
  float wy = flap > 0.5 ? 2.0 : -2.0;
  bool wing = (d.x >= -2.0 && d.x <= 2.0 && d.y == wy)
           || (d.x >= -1.0 && d.x <= 1.0 && d.y == wy * 1.5);
  return (body || tail || wing) ? 1.0 : 0.0;
}

// 像素发光/半透明水母（离散脉动）
vec4 evalJellyfish(vec2 ip, vec2 pos, float phase, float isNight) {
  vec2 d = ip - floor(pos);
  if (abs(d.x) > 3.0 || d.y < -2.0 || d.y > 5.0) return vec4(0.0);
  float pulse = step(0.5, fract(uTime * 1.15 + phase));
  bool bell = (d.y == -2.0 && abs(d.x) <= 1.0)
           || (d.y == -1.0 && abs(d.x) <= 2.0)
           || (d.y == 0.0 && abs(d.x) <= (pulse > 0.5 ? 2.0 : 1.0));
  float sway = floor(sin(uTime * 2.5 + d.y * 0.9 + phase * 6.0) + 0.5);
  bool tent = (d.y >= 1.0 && d.y <= 4.0) && (abs(d.x - sway) == 1.0 || (d.x == 0.0 && d.y <= 3.0));
  if (!bell && !tent) return vec4(0.0);
  vec3 cBell = mix(vec3(0.72, 0.94, 0.96), vec3(0.58, 0.92, 1.0), isNight);
  vec3 cTent = mix(vec3(0.38, 0.72, 0.78), vec3(0.28, 0.64, 0.86), isNight);
  float a = bell ? mix(0.62, 0.88, isNight) : mix(0.34, 0.52, isNight);
  return vec4(bell ? cBell : cTent, a);
}

// 100% 刚性 3 帧往复循环采样百丈巨鲲 (288x300, 每帧 288x100) — 0 UV 扭曲！
vec4 sampleKunAnim(vec2 ip, vec2 centerPos) {
  vec2 d = ip - floor(centerPos);
  if (abs(d.x) >= 144.0 || abs(d.y) >= 50.0) return vec4(0.0);
  vec2 local = d + vec2(144.0, 50.0);
  // 4 拍沉稳往复循环：0 -> 1 -> 2 -> 1（约 1.8 fps，充满百丈巨物的质量感！）
  int step4 = int(mod(floor(uTime * 1.8), 4.0));
  int frame = (step4 == 3) ? 1 : step4;
  vec2 uv = vec2((floor(local.x) + 0.5) / 288.0, (float(frame) * 100.0 + floor(local.y) + 0.5) / 300.0);
  return texture(uKunAnim, uv);
}

// 100% 刚性 3 帧往复循环采样灵巧玄龟 (168x32, 每帧 56x32) — 0 UV 扭曲！
vec4 sampleTurtleAnim(vec2 ip, vec2 centerPos) {
  vec2 d = ip - floor(centerPos);
  if (abs(d.x) >= 28.0 || abs(d.y) >= 16.0) return vec4(0.0);
  vec2 local = d + vec2(28.0, 16.0);
  int step4 = int(mod(floor(uTime * 3.1), 4.0));
  int frame = (step4 == 3) ? 1 : step4;
  vec2 uv = vec2((float(frame) * 56.0 + floor(local.x) + 0.5) / 168.0, (floor(local.y) + 0.5) / 32.0);
  return texture(uTurtleAnim, uv);
}

// 随天气与日月方位实时流转的破碎像素丁达尔水下光柱
float evalDynamicWaterRays(vec2 ip, float wd, float dn, float boatShadow) {
  float depthFade = pow(1.0 - dn, 1.20);
  if (depthFade <= 0.02) return 0.0;
  float sunXNorm = uSunCfg.x;
  float slope = clamp((sunXNorm - 0.5) * 1.15, -0.58, 0.58);
  float sx = ip.x + wd * slope;
  float nWide = vnoise(vec2(sx * 0.036 + uTime * 0.12, 1.7));
  float nFine = vnoise(vec2(sx * 0.092 - uTime * 0.20 + 5.3, wd * 0.008));
  float nShim = vnoise(vec2(sx * 0.17 + uTime * 0.40, wd * 0.022));
  float raw = nWide * 0.55 + nFine * 0.32 + nShim * 0.13;
  float beam = step(0.55, raw) * 0.40 + step(0.66, raw) * 0.38 + step(0.76, raw) * 0.36;
  float sunFocus = 0.55 + 0.62 * exp(-pow((ip.x - sunXNorm * uLogical.x) / (uLogical.x * 0.46), 2.0));
  float weatherGain = mix(0.45, 1.05, uSunGlow) * (1.0 - uEnvA.w * 0.45) + uFlash * 0.85;
  return ditherStep(sat(beam * sunFocus * depthFade * weatherGain * (1.0 - boatShadow * 0.68)), 3.0, ip);
}

vec3 renderUnderwater(vec2 pix, float waterlineY, float baseWaterY, vec2 lurePos, vec2 fireP, vec3 skyEdgeCol, float diveAmt) {
  vec2 ip = floor(pix);
  float seaH = max(24.0, uLogical.y - baseWaterY);
  float wdWave = max(0.0, ip.y - waterlineY);
  float wd = max(0.0, ip.y - baseWaterY);
  float dn = sat(wd / seaH);
  float isNight = uSunCfg.w;

  // 古舟正下方的水下遮光阴影
  float hullMinX = min(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float hullMaxX = max(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float underHull = smoothstep(hullMinX - 8.0, hullMinX + 6.0, ip.x) * smoothstep(hullMaxX + 8.0, hullMaxX - 6.0, ip.x);
  float boatShadow = underHull * exp(-wd / 26.0);

  // 1. 天气时间联动深海色板
  vec3 sunWarm = mix(vec3(0.42, 0.78, 0.76), normalize(uSunCol + vec3(0.001)) * 0.95, 0.38 * uSunGlow);
  vec3 cSurf = mix(sunWarm, vec3(0.24, 0.44, 0.62), isNight);
  vec3 cTop  = mix(mix(vec3(0.10, 0.34, 0.42), uWaterFar * 1.15, 0.32), vec3(0.045, 0.145, 0.255), isNight);
  vec3 cMid  = mix(vec3(0.040, 0.155, 0.245), vec3(0.018, 0.068, 0.142), isNight);
  vec3 cDeep = mix(vec3(0.014, 0.050, 0.102), vec3(0.006, 0.020, 0.056), isNight);

  float b1 = ditherStep(smoothstep(0.0, 0.42, dn), 4.0, ip);
  float b2 = ditherStep(smoothstep(0.36, 1.0, dn), 4.0, ip);
  vec3 waterBg = mix(mix(cTop, cMid, b1), cDeep, b2);
  vec3 col = waterBg;

  // 2. 水面 → 水下平滑渐变过渡带
  if (wdWave < 18.0) {
    float tSurf = 1.0 - wdWave / 18.0;
    float blendSky = ditherStep(pow(sat(1.0 - wdWave / 7.5), 1.45), 3.0, ip);
    vec3 transCol = mix(cSurf, mix(skyEdgeCol, cSurf, 0.52), 0.72);
    col = mix(col, transCol, blendSky * (0.78 - boatShadow * 0.48));
    float wA = sin((ip.x + uWorldX * 0.42) * 0.13 + uTime * 2.3 + wdWave * 0.42);
    float wB = sin((ip.x - uWorldX * 0.20) * 0.24 - uTime * 2.9 - wdWave * 0.68);
    float rip = wA * 0.55 + wB * 0.45;
    float brightRib = step(0.24 + (1.0 - tSurf) * 0.48, rip) * (1.0 - boatShadow * 0.75);
    col = mix(col, cSurf * 1.12, brightRib * tSurf * 0.55);
    col *= (1.0 - boatShadow * 0.36);
  }

  // 3. 丁达尔光柱 + 夜间船首灯透水微暖光
  float rayAmt = evalDynamicWaterRays(ip, wd, dn, boatShadow);
  vec3 rayCol = mix(mix(vec3(0.18, 0.44, 0.44), uSunCol * 0.34, 0.42 * uSunGlow), vec3(0.08, 0.21, 0.34), isNight);
  rayCol += vec3(0.24, 0.36, 0.52) * uFlash;
  col += rayCol * rayAmt * 0.90;

  if (uEnvA.x > 0.05 && wd < 44.0) {
    float dLampUW = length((ip - vec2(fireP.x, baseWaterY)) * vec2(0.85, 1.15));
    float lampPen = ditherStep(exp(-dLampUW / 20.0), 3.0, ip) * uEnvA.x;
    col += vec3(0.42, 0.22, 0.07) * lampPen * 0.75;
  }

  // === 第 1 层：极远景深渊山脊 + 远景剪影鱼群（75% 深海雾化，视差 0.05x）===
  float farX = ip.x + uWorldX * 0.05;
  float farRidgeY = uLogical.y - floor(seaH * 0.30) - floor(
    sin(farX * 0.017 + 0.8) * 13.0 + cos(farX * 0.039) * 6.0 + sin(farX * 0.082) * 3.0
  );
  if (ip.y >= farRidgeY) {
    vec3 farCol = mix(waterBg * 0.80, cDeep * 0.95, sat((ip.y - farRidgeY) / 48.0));
    col = mix(col, farCol, 0.70);
  }

  for (int g = 0; g < 2; g++) {
    float fg = float(g);
    float gDir = g == 0 ? 1.0 : -1.0;
    float gBaseX = gDir > 0.0
      ? mod(uTime * 5.2 + 35.0, uLogical.x + 90.0) - 45.0
      : uLogical.x + 45.0 - mod(uTime * 4.6 + 80.0, uLogical.x + 90.0);
    float gBaseY = baseWaterY + seaH * (0.22 + fg * 0.32);
    for (int s = 0; s < 8; s++) {
      float fs = float(s);
      vec2 sp = vec2(
        gBaseX + mod(fs, 4.0) * 9.0 + floor(fs / 4.0) * 5.0 + sin(fs * 2.3) * 2.5,
        gBaseY + floor(fs / 4.0) * 7.5 + sin(fs * 1.7 + uTime * 1.3 + fg) * 3.5
      );
      vec2 d = ip - floor(sp);
      if (abs(d.x) <= 2.0 && abs(d.y) <= 1.0 && (d.y == 0.0 || d.x == 0.0 || d.x == -2.0 * gDir)) {
        col = mix(col, waterBg * 0.62, 0.52); // 强空气透视淡剪影
      }
    }
  }

  // === 第 2 层：深渊远中景「百丈巨鲲」（大幅度潜浮遨游 + 摆尾推进变速 + 远近雾度呼吸！）===
  {
    float kPeriod = 36.0;
    float kt = mod(uTime + 13.0, kPeriod) / kPeriod;
    // 与 3 帧摆尾周期同步的推进-滑翔韵律（摆尾发力前冲、平展略缓，告别呆板匀速！）
    float kProg = kt + sin(uTime * 2.8) * 0.0042 + sin(kt * 12.566) * 0.022;
    float kx = mix(uLogical.x + 175.0, -175.0, kProg);
    // 大弧度深渊遨游：先从深渊下方向右上昂首上浮掠过光柱，再舒展沉潜回深海！
    float ky = baseWaterY + seaH * 0.44
             + sin(kProg * 6.283 + 1.1) * (seaH * 0.19)
             + cos(kProg * 12.566) * (seaH * 0.05);
    vec4 kunPx = sampleKunAnim(ip, vec2(kx, ky));
    if (kunPx.a > 0.5) {
      vec3 kCol = kunPx.rgb * mix(0.64, 1.02, 0.32 + 0.68 * (1.0 - isNight));
      // 远近深度呼吸雾化（26%..48%）：游近光柱时更清晰、沉潜远去时更幽深神秘！
      float kunFog = 0.36 + 0.12 * sin(kProg * 6.283 + 1.1);
      kCol = mix(kCol, waterBg * 1.08, kunFog);
      kCol += rayCol * rayAmt * 0.44;
      col = kCol;
    }
    // 5 条仅 3px 大的微小伴游鱼紧随巨鲲身周（极致尺度参照，衬托巨鲲百丈之巨！）
    for (int rem = 0; rem < 5; rem++) {
      float fr = float(rem);
      float rx = floor(kx - 40.0 + fr * 34.0 + sin(uTime * 2.2 + fr * 2.1) * 4.0);
      float ry = floor(ky - 28.0 + mod(fr * 19.0, 48.0) + cos(uTime * 1.8 + fr * 1.7) * 3.0);
      vec2 dr = ip - vec2(rx, ry);
      if (abs(dr.x) <= 1.0 && dr.y == 0.0) {
        col = mix(col, mix(cSurf, waterBg, 0.45), 0.72);
      }
    }
    // 巨鲲巨尾扫出的上升尾流微气泡
    for (int kb = 0; kb < 5; kb++) {
      float fkb = float(kb);
      float bx = floor(kx + 112.0 + fkb * 11.0 + sin(uTime * 2.8 + fkb) * 2.0);
      float by = floor(ky + 4.0 - mod(uTime * 7.5 + fkb * 6.0, 26.0));
      if (ip.x == bx && ip.y == by && by > baseWaterY + 4.0) col = mix(col, cSurf * 1.12, 0.65);
    }
  }

  // === 第 3 层：中景受光礁岭 + 优雅魔鬼鱼（遮挡巨鲲下腹，强力拉开前后景深！）===
  float midX = ip.x + uWorldX * 0.18;
  float midRidgeY = uLogical.y - floor(seaH * 0.16) - floor(
    sin(midX * 0.026 + 2.4) * 9.0 + cos(midX * 0.062) * 4.5
  );
  if (ip.y >= midRidgeY) {
    float md = ip.y - midRidgeY;
    vec3 midCol = mix(cMid * 0.56, cDeep * 0.90, ditherStep(sat(md / 26.0), 3.0, ip));
    if (md < 2.0) midCol = mix(midCol, cSurf * 0.65, 0.35 + 0.45 * rayAmt);
    col = midCol;
  }

  // 2 只滑翔魔鬼鱼（中景穿行）
  for (int m = 0; m < 2; m++) {
    float fm = float(m);
    float mDir = m == 0 ? 1.0 : -1.0;
    float mt = mod(uTime * (0.048 + fm * 0.012) + fm * 0.48, 1.0);
    float mx = mDir > 0.0 ? mix(-26.0, uLogical.x + 26.0, mt) : mix(uLogical.x + 26.0, -26.0, mt);
    float my = baseWaterY + seaH * (0.30 + fm * 0.28) + sin(mt * 12.56 + fm * 2.0) * 10.0;
    if (evalMantaRay(ip, vec2(mx, my), mDir, fm * 0.5) > 0.5) {
      vec3 mCol = mix(cMid * 0.58, cTop * 0.88, 0.42) + rayCol * rayAmt * 0.24;
      col = mix(mCol, waterBg, 0.22);
    }
  }

  // === 第 4 层：中近景垂钓主舞台（焦散沙床 + 3 帧划水灵巧玄龟 + 18 条三色灵鱼 + 4 只水母 + 鱼饵）===
  float nearBedX = ip.x + uWorldX * 0.34;
  float bedY = uLogical.y - 12.0 - floor(sin(nearBedX * 0.042) * 3.0 + cos(nearBedX * 0.095) * 1.5);
  if (ip.y >= bedY) {
    float sd = ip.y - bedY;
    vec3 sandCol = mix(cMid * 0.78, cDeep * 0.75, ditherStep(sat(sd / 14.0), 3.0, ip));
    float cWave = sin((nearBedX + uTime * 6.0) * 0.19 + sin(sd * 0.9) * 1.5)
                + cos((nearBedX - uTime * 4.0) * 0.11 + sd * 0.6);
    float caust = step(0.84, cWave) * (1.0 - sd / 14.0);
    sandCol = mix(sandCol, cSurf * 0.78, caust * (0.35 + 0.65 * rayAmt));
    col = sandCol;
  }

  // 灵巧玄龟（斜向大弧度盘游 + 划水发力节奏同步，彻底告别直线匀速！）
  {
    float tPeriod = 22.0;
    float tt = mod(uTime + 3.2, tPeriod) / tPeriod;
    // 下压划水时轻快前冲、抬鳍蓄力时微微悬浮缓速
    float tProg = tt + sin(uTime * 4.8) * 0.0048 + sin(tt * 12.566) * 0.025;
    float tx = mix(-38.0, uLogical.x + 38.0, tProg);
    // 从左下礁石旁斜向上优雅游向中上层水域，再顺流缓降游出画面！
    float ty = baseWaterY + seaH * 0.58
             - sin(tProg * 3.14159) * (seaH * 0.24)
             + sin(tProg * 9.424) * (seaH * 0.07);
    vec4 turPx = sampleTurtleAnim(ip, vec2(tx, ty));
    if (turPx.a > 0.5) {
      vec3 tCol = turPx.rgb * mix(0.68, 1.06, 0.35 + 0.65 * (1.0 - isNight));
      tCol = mix(tCol, waterBg, 0.08);
      tCol += rayCol * rayAmt * 0.30;
      col = tCol;
    }
  }

  // 中近景 18 条高对比三色灵鱼群（游在巨鲲前方，形成绝佳前后遮挡纵深！）
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    bool nearLure = (i == 2 || i == 6 || i == 11 || i == 15);
    float dir = nearLure
      ? (cos(uTime * (0.85 + fi * 0.05) + fi) >= 0.0 ? 1.0 : -1.0)
      : (mod(fi, 3.0) < 1.8 ? -1.0 : 1.0);
    float fx, fy;
    if (nearLure) {
      fx = lurePos.x + sin(uTime * (0.85 + fi * 0.05) + fi * 1.3) * (18.0 + mod(fi, 3.0) * 7.0);
      fy = lurePos.y + cos(uTime * 1.25 + fi * 1.9) * 10.0;
    } else {
      float spd = 8.0 + fract(fi * 0.37) * 8.5;
      float span = uLogical.x + 48.0;
      fx = dir > 0.0
        ? mod(uTime * spd + fi * 27.0, span) - 24.0
        : uLogical.x + 24.0 - mod(uTime * spd + fi * 33.0, span);
      fy = baseWaterY + 22.0 + (fi / 18.0) * max(20.0, seaH - 48.0) + sin(uTime * 1.7 + fi * 2.1) * 5.5;
    }
    vec3 fBody = mod(fi, 3.0) < 1.0 ? vec3(0.96, 0.38, 0.18)
               : mod(fi, 3.0) < 2.0 ? vec3(0.96, 0.78, 0.32)
               :                      vec3(0.56, 0.88, 0.92);
    fBody *= mix(0.76, 1.04, 1.0 - isNight * 0.50);
    vec3 fAcc = vec3(1.0, 0.95, 0.84);
    vec4 fPx = evalPixelFish(ip, vec2(fx, fy), dir, fi * 0.31, fBody, fAcc);
    if (fPx.a > 0.5) col = fPx.rgb;
  }

  // 4 只脉动上浮的像素水母
  for (int j = 0; j < 4; j++) {
    float fj = float(j);
    float jx = uLogical.x * (0.14 + fj * 0.24) + sin(uTime * 0.55 + fj * 2.7) * 9.0;
    float jSpan = max(20.0, seaH - 44.0);
    float jy = baseWaterY + 22.0 + mod(jSpan - uTime * (2.8 + fj * 0.9) + fj * 31.0, jSpan);
    vec4 jPx = evalJellyfish(ip, vec2(jx, jy), fj * 0.37, isNight);
    col = mix(col, jPx.rgb, jPx.a);
  }

  // 垂钓水下银丝鱼线 + 闪烁微光灵饵 + 上升 1px 气泡
  if (ip.y >= waterlineY && ip.y <= lurePos.y + 1.0) {
    float lt = sat((ip.y - baseWaterY) / max(1.0, lurePos.y - baseWaterY));
    float swayX = floor(sin(uTime * 1.8 - lt * 3.2) * 2.0 * lt + 0.5);
    float lx = floor(lurePos.x + swayX);
    if (abs(ip.x - lx) < 0.6) col = mix(col, cSurf * 1.15, 0.58);
  }
  vec2 lureP = floor(lurePos + vec2(sin(uTime * 1.8 - 3.2) * 2.0, 0.0));
  if (length(ip - lureP) <= 1.5) {
    col = mix(vec3(1.0, 0.78, 0.32), vec3(1.25, 1.06, 0.68), step(0.5, fract(uTime * 2.6)));
  }

  for (int b = 0; b < 8; b++) {
    float fb = float(b);
    float bSpan = max(18.0, (uLogical.y - 24.0) - baseWaterY);
    float by = (b < 4 ? lureP.y : (uLogical.y - 22.0)) - mod(uTime * (8.5 + fb * 1.7) + fb * 15.0, bSpan);
    float bx = floor((b < 4 ? lureP.x : uLogical.x * (0.14 + fb * 0.13)) + sin(uTime * 3.0 + by * 0.25 + fb) * 2.0);
    if (by > baseWaterY + 3.0 && ip.x == bx && ip.y == floor(by)) {
      col = mix(col, cSurf * 1.25, 0.80);
    }
  }

  // === 第 5 层：前景暗礁、摇曳长海草与红珊瑚框景（0% 雾化、高对比、视差 0.62x，锚定镜头最前缘！）===
  float fgX = ip.x + uWorldX * 0.62;
  float fgReefL = exp(-pow(ip.x / 24.0, 2.0)) * 15.0;
  float fgReefR = exp(-pow((uLogical.x - ip.x) / 26.0, 2.0)) * 17.0;
  float fgBedY = uLogical.y - 4.0 - floor(max(fgReefL, fgReefR) + sin(fgX * 0.14) * 2.0);
  if (ip.y >= fgBedY) {
    vec3 fgRock = cDeep * 0.54;
    if (ip.y == fgBedY) fgRock = mix(fgRock, cMid * 0.72, 0.65);
    col = fgRock;
  }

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
        col = mix(cDeep * 0.50, vec3(0.08, 0.28, 0.26) * (1.0 - isNight * 0.40), hBed / kh);
      }
    }
  }

  return col;
}
