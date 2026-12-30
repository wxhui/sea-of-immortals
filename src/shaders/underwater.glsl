// === 沧溟海底剖面世界（对标深海像素参考视频：水底折射顶盖 + 船底遮光 + 破碎光柱 + 精雕沉船/巨鲲/玄龟 + 涌出鱼群）===

// 像素小灵鱼（4-5px 清晰像素鱼，带尾鳍摆动）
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
  float sway = floor(sin(uTime * 3.0 + d.y * 0.9 + phase * 6.0) + 0.5);
  bool tent = (d.y >= 1.0 && d.y <= 4.0) && (abs(d.x - sway) == 1.0 || (d.x == 0.0 && d.y <= 3.0));
  if (!bell && !tent) return vec4(0.0);
  vec3 col = bell ? vec3(0.58, 0.92, 0.98) : vec3(0.28, 0.62, 0.80);
  return vec4(col, bell ? 0.85 : 0.48);
}

// 采样 144x104 海底生物精灵表（idx=0 巨鲲朝左, idx=1 玄龟朝右），带轻柔像素摆尾微动
vec4 sampleCreature(vec2 ip, vec2 centerPos, int idx, float swayAmt) {
  vec2 d = ip - floor(centerPos);
  if (abs(d.x) > 72.0 || abs(d.y) > 26.0) return vec4(0.0);
  vec2 local = d + vec2(72.0, 26.0);
  // 巨鲲尾半段(右侧)轻微 1-2px 离散波浪摆尾，头部 100% 稳定
  float tailMask = (idx == 0) ? sat((local.x - 76.0) / 64.0) : sat((66.0 - local.x) / 52.0);
  float wag = floor(sin(uTime * (idx == 0 ? 2.2 : 2.6) - local.x * 0.08) * swayAmt * tailMask + 0.5);
  local.y += wag;
  if (local.y < 0.0 || local.y >= 52.0) return vec4(0.0);
  vec2 uv = vec2((floor(local.x) + 0.5) / 144.0, (float(idx) * 52.0 + floor(local.y) + 0.5) / 104.0);
  return texture(uUwCreatures, uv);
}

// 复刻参考视频：多层级破碎像素丁达尔水下光柱（中心亮核 + 阶梯锯齿碎边 + 船底遮光）
float evalBrokenWaterRays(vec2 ip, float wd, float dn, float boatShadow) {
  float depthFade = pow(1.0 - dn, 1.15);
  if (depthFade <= 0.02) return 0.0;
  // 从顶部波面亮斑处微斜射下（约 18° 倾角），由 2 组非共频噪声切出丰富粗细不均的光柱群
  float sx = ip.x + wd * 0.34;
  float nWide = vnoise(vec2(sx * 0.038 + uTime * 0.14, 1.7));
  float nFine = vnoise(vec2(sx * 0.095 - uTime * 0.22 + 5.3, wd * 0.008));
  float nShim = vnoise(vec2(sx * 0.18 + uTime * 0.45, wd * 0.025));
  float raw = nWide * 0.55 + nFine * 0.32 + nShim * 0.13;
  // 中心强光束 + 次级柔光束（离散 3 档像素光柱）
  float beam = step(0.54, raw) * 0.42 + step(0.65, raw) * 0.40 + step(0.75, raw) * 0.38;
  // 太阳/月亮正下方光柱更充沛
  float sunFocus = 0.62 + 0.55 * exp(-pow((ip.x - uSunCfg.x * uLogical.x) / (uLogical.x * 0.42), 2.0));
  float dithered = ditherStep(sat(beam * sunFocus * depthFade * (1.0 - boatShadow * 0.68)), 3.0, ip);
  return dithered;
}

vec3 renderUnderwater(vec2 pix, float waterlineY, vec2 lurePos, float diveAmt) {
  vec2 ip = floor(pix);
  float seaH = max(24.0, uLogical.y - waterlineY);
  float wd = max(0.0, ip.y - waterlineY);
  float dn = sat(wd / seaH);
  float isNight = uSunCfg.w;

  // 计算古舟正下方的“船体水下遮光区”（让船真正压在水面上，自然融合水上与水下！）
  float hullMinX = min(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float hullMaxX = max(boatUVToWorld(vec2(0.08, 0.92)).x, boatUVToWorld(vec2(0.92, 0.92)).x);
  float underHull = smoothstep(hullMinX - 8.0, hullMinX + 6.0, ip.x) * smoothstep(hullMaxX + 8.0, hullMaxX - 6.0, ip.x);
  float boatShadow = underHull * exp(-wd / 28.0);

  // 1. 精确复刻参考视频的深海墨青绿色板（高对比通透 Teal-Navy，绝不发灰！）
  vec3 cIce  = mix(vec3(0.56, 0.90, 0.86), vec3(0.32, 0.64, 0.76), isNight);
  vec3 cTop  = mix(vec3(0.11, 0.36, 0.44), vec3(0.05, 0.16, 0.27), isNight);
  vec3 cMid  = mix(vec3(0.042, 0.155, 0.245), vec3(0.018, 0.072, 0.145), isNight);
  vec3 cDeep = mix(vec3(0.015, 0.052, 0.105), vec3(0.006, 0.022, 0.058), isNight);

  float b1 = ditherStep(smoothstep(0.0, 0.44, dn), 4.0, ip);
  float b2 = ditherStep(smoothstep(0.38, 1.0, dn), 4.0, ip);
  vec3 col = mix(mix(cTop, cMid, b1), cDeep, b2);

  // 2. 水底波面折射顶盖（0..16px：3 层起伏亮冰青/暗青波腹，无缝焊接水上与水下！）
  if (wd < 18.0) {
    float ceilFade = 1.0 - wd / 18.0;
    float wA = sin((ip.x + uWorldX * 0.45) * 0.14 + uTime * 2.4 + wd * 0.45);
    float wB = sin((ip.x - uWorldX * 0.22) * 0.27 - uTime * 3.1 - wd * 0.75);
    float rip = wA * 0.55 + wB * 0.45;
    // 亮冰青折射波带 + 暗青波腹交替（类似参考视频最顶部的波光穹顶）
    float brightRibbon = step(0.18 + (1.0 - ceilFade) * 0.52, rip) * (1.0 - boatShadow * 0.75);
    float darkTrough   = step(rip, -0.25) * ceilFade;
    col = mix(col, cDeep * 0.85, darkTrough * 0.55);
    col = mix(col, mix(cTop * 1.4, cIce, step(0.55, ceilFade)), brightRibbon * ceilFade * 0.85);
    // 紧贴船底正下方的暗青吃水阴影（把船壳稳稳压进水里）
    col *= (1.0 - boatShadow * 0.45);
  }

  // 3. 多层级破碎像素丁达尔光柱
  float rayAmt = evalBrokenWaterRays(ip, wd, dn, boatShadow);
  vec3 rayCol = mix(vec3(0.18, 0.46, 0.48), vec3(0.09, 0.24, 0.36), isNight);
  col += rayCol * rayAmt * 0.92;

  // 4. 远景深青剪影小鱼群（10 条结伴斜游，拉开中远景纵深）
  float scBaseX = mod(uTime * 5.8 + 40.0, uLogical.x + 80.0) - 40.0;
  float scBaseY = waterlineY + seaH * 0.26;
  for (int s = 0; s < 10; s++) {
    float fs = float(s);
    vec2 sp = vec2(
      scBaseX + mod(fs, 5.0) * 9.0 + floor(fs / 5.0) * 5.0 + sin(fs * 2.3) * 3.0,
      scBaseY + floor(fs / 5.0) * 9.0 + sin(fs * 1.7 + uTime * 1.4) * 4.5
    );
    vec2 d = ip - floor(sp);
    if (abs(d.x) <= 2.0 && abs(d.y) <= 1.0 && (d.y == 0.0 || d.x == 0.0 || d.x == -2.0)) {
      col = mix(col, cDeep * 1.15, 0.65);
    }
  }

  // 5. 海底沙床 + 起伏水光焦散波纹
  float floorY = uLogical.y - 14.0 - floor(sin((ip.x + uWorldX * 0.08) * 0.04) * 3.0);
  if (ip.y >= floorY) {
    float sd = ip.y - floorY;
    vec3 sandCol = mix(cMid * 0.82, cDeep * 0.78, ditherStep(sat(sd / 14.0), 3.0, ip));
    // 复刻参考视频底部的晃动亮青焦散条纹
    float cWave = sin((ip.x + uTime * 6.0) * 0.19 + sin(sd * 0.9) * 1.5)
                + cos((ip.x - uTime * 4.0) * 0.11 + sd * 0.6);
    float caust = step(0.85, cWave) * (1.0 - sd / 16.0);
    sandCol = mix(sandCol, cIce * 0.72, caust * (0.45 + 0.55 * rayAmt));
    col = sandCol;
  }

  // 6. 精雕古沉船 + 底部礁石与亮橙红珊瑚精灵（1:1 采样 172x111，稳坐海底沙床！）
  {
    float wreckX = floor((uLogical.x - 172.0) * 0.5 + 8.0);
    float wreckY = floor(uLogical.y - 113.0);
    vec2 wLocal = ip - vec2(wreckX, wreckY);
    if (wLocal.x >= 0.0 && wLocal.x < 172.0 && wLocal.y >= 0.0 && wLocal.y < 111.0) {
      vec4 wPx = texture(uUwWreck, (wLocal + 0.5) / vec2(172.0, 111.0));
      if (wPx.a > 0.5) {
        // 识别亮橙红珊瑚点睛（保持炽烈暖色，不被深海蓝压暗）
        bool isCoral = (wPx.r > 0.42 && wPx.r > wPx.b + 0.12);
        vec3 wCol = wPx.rgb;
        if (!isCoral) {
          // 沉船与礁石融入当前天象深海色阶，并随水下光柱实时提亮迎光面！
          float nightDim = mix(1.0, 0.62, isNight);
          wCol = wCol * nightDim + rayCol * rayAmt * 0.34;
          // 远端顶部略带深海空气透视
          wCol = mix(wCol, cMid, 0.16 * (1.0 - wLocal.y / 111.0));
        } else {
          wCol *= mix(1.08, 0.78, isNight);
        }
        col = wCol;
      }
    }
  }

  // 7. 头顶巡游的星点巨鲲（自右向左缓滑，背脊掠过光柱时冰青星点发亮！）
  {
    float kCycle = 24.0;
    float kt = mod(uTime + 8.0, kCycle) / kCycle;
    float kx = mix(uLogical.x + 82.0, -82.0, kt);
    float ky = waterlineY + seaH * 0.25 + sin(kt * 6.283) * 4.0;
    vec4 kunPx = sampleCreature(ip, vec2(kx, ky), 0, 2.2);
    if (kunPx.a > 0.5) {
      vec3 kCol = kunPx.rgb * mix(1.02, 0.68, isNight);
      kCol += rayCol * rayAmt * 0.38;
      col = kCol;
    }
  }

  // 8. 底层悠然划水的深海玄龟（自左向右，与头顶巨鲲错身而过！）
  {
    float tCycle = 26.0;
    float tt = mod(uTime + 3.0, tCycle) / tCycle;
    float tx = mix(-48.0, uLogical.x + 48.0, tt);
    float ty = uLogical.y - 34.0 + sin(tt * 6.283 + 1.2) * 3.0;
    vec4 turPx = sampleCreature(ip, vec2(tx, ty), 1, 1.4);
    if (turPx.a > 0.5) {
      vec3 tCol = turPx.rgb * mix(1.0, 0.66, isNight);
      tCol += rayCol * rayAmt * 0.32;
      col = tCol;
    }
  }

  // 9. 复刻参考视频高光动态：从古沉船破舱中源源不断涌出的 16 条亮橙/金白流线小鱼群！
  vec2 cabinHole = vec2(uLogical.x * 0.50, uLogical.y - 54.0);
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float cycle = 14.0;
    float age = mod(uTime * 1.15 + fi * 0.85, cycle);
    float prog = age / cycle; // 0 = 刚从船舱游出 -> 1 = 斜向左上方游出画面
    if (prog > 0.04 && prog < 0.96) {
      // 从船舱洞口呈优雅 S 形流线斜向左上方游出
      float fx = mix(cabinHole.x + 8.0, -16.0, prog) + sin(fi * 3.7) * 7.0;
      float fy = mix(cabinHole.y, waterlineY + 28.0, pow(prog, 0.85))
               + sin(prog * 9.0 + fi * 1.9) * 6.0 + (mod(fi, 3.0) - 1.0) * 5.5;
      // 其中 3 条偏右徘徊在垂钓发光鱼饵附近试探！
      if (i == 2 || i == 7 || i == 12) {
        fx = lurePos.x + sin(uTime * (0.9 + fi * 0.08) + fi) * 26.0;
        fy = lurePos.y + cos(uTime * 1.3 + fi * 2.0) * 9.0;
      }
      float dir = (i == 2 || i == 7 || i == 12)
        ? (cos(uTime * (0.9 + fi * 0.08) + fi) >= 0.0 ? 1.0 : -1.0)
        : -1.0;
      // 炽亮橙红 + 亮金白条纹点睛（完美呼应参考视频里的小鱼群！）
      vec3 fBody = mod(fi, 3.0) < 1.5 ? vec3(0.96, 0.38, 0.20) : vec3(0.96, 0.78, 0.34);
      vec3 fAcc  = vec3(1.0, 0.95, 0.82);
      vec4 fPx = evalPixelFish(ip, vec2(fx, fy), dir, fi * 0.31, fBody, fAcc);
      if (fPx.a > 0.5) col = fPx.rgb;
    }
  }

  // 星夜点缀 2 只微光星辉水母
  if (isNight > 0.3) {
    for (int j = 0; j < 2; j++) {
      float fj = float(j);
      float jx = uLogical.x * (0.18 + fj * 0.64) + sin(uTime * 0.6 + fj * 3.1) * 8.0;
      float jy = waterlineY + 28.0 + mod(seaH - 54.0 - uTime * (3.2 + fj * 1.4) + fj * 38.0, max(16.0, seaH - 54.0));
      vec4 jPx = evalJellyfish(ip, vec2(jx, jy), fj * 0.45);
      col = mix(col, jPx.rgb, jPx.a);
    }
  }

  // 10. 垂钓水下银丝鱼线 + 闪烁微光灵饵 + 上升 1px 气泡
  if (ip.y >= waterlineY && ip.y <= lurePos.y + 1.0) {
    float lt = sat((ip.y - waterlineY) / max(1.0, lurePos.y - waterlineY));
    float swayX = floor(sin(uTime * 1.8 - lt * 3.2) * 2.2 * lt + 0.5);
    float lx = floor(lurePos.x + swayX);
    if (abs(ip.x - lx) < 0.6) col = mix(col, cIce, 0.58);
  }
  vec2 lureP = floor(lurePos + vec2(sin(uTime * 1.8 - 3.2) * 2.2, 0.0));
  if (length(ip - lureP) <= 1.5) {
    col = mix(vec3(1.0, 0.78, 0.32), vec3(1.25, 1.06, 0.68), step(0.5, fract(uTime * 2.6)));
  }

  for (int b = 0; b < 8; b++) {
    float fb = float(b);
    float bSpan = max(18.0, (uLogical.y - 30.0) - waterlineY);
    float by = (b < 4 ? lureP.y : (uLogical.y - 34.0)) - mod(uTime * (9.0 + fb * 1.8) + fb * 15.0, bSpan);
    float bx = floor((b < 4 ? lureP.x : (cabinHole.x - 10.0 + fb * 6.0)) + sin(uTime * 3.2 + by * 0.25 + fb) * 2.0);
    if (by > waterlineY + 3.0 && ip.x == bx && ip.y == floor(by)) {
      col = mix(col, cIce * 1.15, 0.80);
    }
  }

  return col;
}
