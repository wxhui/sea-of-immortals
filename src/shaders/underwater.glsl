// === 沧溟海底剖面世界模块（垂钓态 uDive > 0.05 时平滑展开）===
// 限色深海青蓝 + 非均匀扇形像素光柱 + 有机礁石珊瑚与古沉船 + 异步鱼群/水母/巨鲲

vec4 evalPixelFish(vec2 ip, vec2 pos, float dir, float phase, vec3 bodyCol, vec3 accentCol) {
  vec2 d = ip - floor(pos);
  d.x *= dir;
  if (abs(d.x) > 4.0 || abs(d.y) > 2.0) return vec4(0.0);
  float tailWig = step(0.5, fract(uTime * 3.6 + phase)) * 2.0 - 1.0;
  bool head = (d.x == 2.0 && d.y == 0.0);
  bool body = (d.x >= -1.0 && d.x <= 1.0 && abs(d.y) <= 1.0);
  bool fin  = (d.x == 0.0 && d.y == -2.0);
  bool tail = (d.x == -2.0 && d.y == 0.0)
           || (d.x == -3.0 && (d.y == tailWig || d.y == 0.0));
  if (!(head || body || fin || tail)) return vec4(0.0);
  vec3 c = (d.x == 1.0 && d.y == 0.0) ? accentCol : (tail || fin ? bodyCol * 0.78 : bodyCol);
  return vec4(c, 1.0);
}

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
  vec3 col = bell ? vec3(0.58, 0.90, 0.98) : vec3(0.32, 0.64, 0.82);
  return vec4(col, bell ? 0.85 : 0.52);
}

// 深海远景巨鲲（返回 x: 剪影, y: 背脊星点高光）
vec2 evalGiantWhale(vec2 ip, float seaTop, float seaBot) {
  float cycle = 28.0;
  float t = mod(uTime + 6.0, cycle);
  if (t > 20.0) return vec2(0.0);
  float prog = t / 20.0;
  float cx = mix(uLogical.x + 56.0, -56.0, prog);
  float cy = mix(seaTop, seaBot, 0.42) + sin(prog * 6.283) * 4.5;
  vec2 d = ip - vec2(cx, cy);
  if (abs(d.x) > 48.0 || abs(d.y) > 15.0) return vec2(0.0);
  float u = d.x / 38.0;
  float tailSway = sin(uTime * 1.8 - d.x * 0.08) * max(0.0, u) * 3.5;
  float dy = d.y - tailSway;
  float hit = 0.0;
  float ridge = 0.0;
  if (u >= -1.0 && u <= 0.72) {
    float arch = sqrt(max(0.0, 1.0 - pow((u + 0.14) / 0.88, 2.0)));
    float halfH = arch * 8.4 * mix(1.0, 0.24, sat((u + 0.2) * 1.1));
    if (abs(dy) <= halfH) {
      hit = 1.0;
      if (dy < -halfH + 1.8) ridge = 1.0;
      else if (dy < 0.5 && hash12(floor(vec2(d.x, dy) * 0.5)) > 0.86) ridge = 0.75;
    }
    if (u > -0.10 && u < 0.18 && dy < -halfH + 1.0 && dy > -halfH - 4.2 * (1.0 - abs(u - 0.04) / 0.14)) hit = 1.0;
  } else if (u > 0.72 && u <= 1.08) {
    float ft = (u - 0.72) / 0.36;
    if (abs(dy) < 2.0 + ft * 8.5 && abs(dy) > ft * 2.2) hit = 1.0;
  }
  return vec2(hit, ridge);
}

// 非均匀扇形像素丁达尔水下光柱（告别平行斑马斜条纹！）
float evalWaterRays(vec2 ip, float wd, float dn) {
  float srcX = uSunCfg.x * uLogical.x;
  float depthFade = ditherStep(pow(1.0 - dn, 1.35), 4.0, ip);
  if (depthFade <= 0.01) return 0.0;
  // 从水面光源处向下轻微扇形发散的 4 束不等距光柱
  float acc = 0.0;
  float rayPos[4] = float[4](-0.28, -0.05, 0.14, 0.34);
  float rayW[4]   = float[4](0.048, 0.082, 0.055, 0.036);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float sway = sin(uTime * (0.45 + fi * 0.11) + fi * 1.9) * 5.0;
    float centerX = srcX + rayPos[i] * uLogical.x + sway - wd * (0.28 + rayPos[i] * 0.45);
    float halfW = (rayW[i] * uLogical.x) * (0.65 + dn * 1.15);
    float dist = abs(ip.x - centerX);
    float beam = step(dist, halfW) * (0.55 + 0.45 * step(dist, halfW * 0.55));
    float pulse = 0.70 + 0.30 * sin(uTime * 0.8 + fi * 2.4);
    acc = max(acc, beam * pulse);
  }
  return acc * depthFade;
}

vec3 renderUnderwater(vec2 pix, float waterlineY, vec2 lurePos, float diveAmt) {
  vec2 ip = floor(pix);
  float seaH = max(24.0, uLogical.y - waterlineY);
  float wd = max(0.0, ip.y - waterlineY);
  float dn = sat(wd / seaH);
  float isNight = uSunCfg.w;

  // 1. 6 阶深海青蓝基底
  vec3 cTop  = mix(vec3(0.14, 0.42, 0.48), vec3(0.06, 0.16, 0.28), isNight);
  vec3 cMid  = mix(vec3(0.05, 0.20, 0.31), vec3(0.025, 0.085, 0.175), isNight);
  vec3 cDeep = mix(vec3(0.015, 0.055, 0.115), vec3(0.008, 0.025, 0.070), isNight);
  float b1 = ditherStep(smoothstep(0.0, 0.46, dn), 4.0, ip);
  float b2 = ditherStep(smoothstep(0.40, 1.0, dn), 4.0, ip);
  vec3 col = mix(mix(cTop, cMid, b1), cDeep, b2);

  // 2. 非均匀扇形像素丁达尔光柱
  float rayMask = evalWaterRays(ip, wd, dn);
  vec3 rayTint = mix(vec3(0.15, 0.34, 0.32), vec3(0.08, 0.18, 0.30), isNight);
  col += rayTint * rayMask * (0.75 + 0.20 * uSunGlow);

  // 顶部水面折射亮边
  if (wd < 5.0) {
    float topWave = step(0.45, hash12(vec2(floor((ip.x + uTime * 9.0) / 3.0), wd)));
    col = mix(col, mix(uCrestCol, vec3(0.45, 0.86, 0.88), 0.5), topWave * (1.0 - wd / 5.0) * 0.65);
  }

  // 3. 远景结伴游弋的深青剪影小鱼群（与前景鱼反向错身，拉开纵深）
  float scBaseX = mod(uTime * 6.5 + 30.0, uLogical.x + 60.0) - 30.0;
  float scBaseY = waterlineY + seaH * 0.30;
  for (int s = 0; s < 5; s++) {
    float fs = float(s);
    vec2 sp = vec2(scBaseX + fs * 8.0 + sin(fs * 2.1) * 3.0, scBaseY + sin(fs * 1.7 + uTime * 1.2) * 5.0);
    vec2 d = ip - floor(sp);
    if (abs(d.x) <= 2.0 && abs(d.y) <= 1.0 && (d.y == 0.0 || d.x == 0.0 || d.x == -2.0)) {
      col = mix(col, cMid * 0.58, 0.72);
    }
  }

  // 4. 远景深海巨鲲剪影 + 鲸背星点微光
  vec2 whale = evalGiantWhale(ip, waterlineY + 14.0, uLogical.y - 26.0);
  if (whale.x > 0.5) {
    vec3 wCol = mix(cMid * 0.56, cDeep * 1.12, dn);
    if (whale.y > 0.5) wCol += rayTint * (0.55 + 0.35 * rayMask);
    col = mix(col, wCol, 0.84);
  }

  // 5. 不对称海底沙床 + 古沉船剪影 + 左侧有机礁石珊瑚 + 右侧摇曳海草
  float floorY = uLogical.y - 12.0 - floor(sin((ip.x + uWorldX * 0.12) * 0.042) * 4.5 + cos(ip.x * 0.095) * 2.5);
  // 左侧隆起礁石台
  float leftReef = exp(-pow(ip.x / 26.0, 2.0)) * 9.0;
  floorY -= floor(leftReef);

  // 右下远景倾斜古沉船与断桅剪影
  float ruinX = mod(ip.x + uWorldX * 0.10 + 40.0, 220.0) - 155.0;
  if (abs(ruinX) < 38.0 && ip.y < floorY + 2.0 && ip.y > floorY - 40.0) {
    float ry = floorY - ip.y;
    bool hull = (ry < 15.0 + ruinX * 0.16) && (abs(ruinX) < 28.0 - ry * 0.22);
    bool mast = (abs(ruinX - 5.0) <= 1.0 && ry < 35.0) || (abs(ruinX + 11.0) <= 1.0 && ry < 26.0);
    bool yard = (abs(ry - 22.0 - ruinX * 0.12) <= 0.8 && ruinX > -4.0 && ruinX < 15.0);
    if (hull || mast || yard) {
      vec3 ruinCol = mix(cMid * 0.54, cDeep * 1.25, 0.55);
      if (ry > 13.0 + ruinX * 0.16 && hull) ruinCol += rayTint * 0.55;
      col = ruinCol;
    }
  }

  // 海底沙床与水光焦散
  if (ip.y >= floorY) {
    float sd = ip.y - floorY;
    vec3 sandCol = mix(cMid * 0.72, cDeep * 0.85, ditherStep(sat(sd / 12.0), 3.0, ip));
    if (sd < 5.0) {
      float caust = step(0.66, sin((ip.x + uTime * 5.0) * 0.22 + sd * 1.1) * 0.5 + 0.5) * max(0.35, rayMask);
      sandCol += rayTint * caust * 0.90;
    }
    col = sandCol;
  }

  // 左侧有机分枝珊瑚丛（3 簇高低错落圆形像素枝干，告别对称三角形！）
  vec3 cDark = mix(vec3(0.56, 0.16, 0.16), vec3(0.32, 0.11, 0.16), isNight * 0.65);
  vec3 cHi   = mix(vec3(0.92, 0.34, 0.24), vec3(0.58, 0.20, 0.24), isNight * 0.65);
  for (int c = 0; c < 3; c++) {
    float fc = float(c);
    vec2 cc = vec2(7.0 + fc * 7.5, floorY - 3.0 - mod(fc, 2.0) * 3.5);
    float rad = 5.5 - fc * 0.8;
    vec2 d = ip - floor(cc);
    if (length(d) <= rad) {
      float n = vnoise(ip * 0.45 + vec2(fc * 5.1, 2.3));
      if (n > 0.38 || length(d) < rad * 0.55) {
        col = d.y < -1.0 ? cHi : cDark;
      }
    }
  }

  // 右侧 4 缕随洋流轻摆的深青像素长海草
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float kx = uLogical.x - 9.0 - fk * 6.5;
    float kh = 14.0 + mod(fk * 5.0, 11.0);
    float hBed = floorY - ip.y;
    if (hBed >= 0.0 && hBed <= kh) {
      float sway = floor(sin(uTime * 1.7 + fk * 1.8 - hBed * 0.22) * (hBed / kh) * 2.6 + 0.5);
      if (abs(ip.x - (kx + sway)) <= (hBed < kh * 0.45 ? 1.0 : 0.4)) {
        col = mix(vec3(0.06, 0.26, 0.24), vec3(0.14, 0.42, 0.36), hBed / kh) * (1.0 - isNight * 0.35);
      }
    }
  }

  // 6. 中景朱红灵鱼群 + 星夜发光水母
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float spd = 7.5 + fract(fi * 0.37) * 7.0;
    float span = uLogical.x + 36.0;
    float fx = dir > 0.0
      ? mod(uTime * spd + fi * 43.0, span) - 18.0
      : uLogical.x + 18.0 - mod(uTime * spd + fi * 57.0, span);
    float fy = waterlineY + 18.0 + (fi / 6.0) * (seaH - 42.0) + sin(uTime * 1.7 + fi * 2.1) * 4.5;
    if (i == 1 || i == 3) fy = mix(fy, lurePos.y + (fi - 2.0) * 5.0, 0.55);
    vec3 fBody = (i < 4) ? vec3(0.92, 0.36, 0.18) : vec3(0.86, 0.72, 0.32);
    vec3 fAcc  = vec3(1.0, 0.92, 0.74);
    vec4 fPx = evalPixelFish(ip, vec2(fx, fy), dir, fi * 0.29, fBody, fAcc);
    if (fPx.a > 0.5) col = fPx.rgb;
  }

  if (isNight > 0.3) {
    for (int j = 0; j < 2; j++) {
      float fj = float(j);
      float jx = uLogical.x * (0.24 + fj * 0.54) + sin(uTime * 0.6 + fj * 3.1) * 10.0;
      float jy = waterlineY + 26.0 + mod(seaH - 46.0 - uTime * (3.5 + fj * 1.5) + fj * 40.0, max(16.0, seaH - 46.0));
      vec4 jPx = evalJellyfish(ip, vec2(jx, jy), fj * 0.45);
      col = mix(col, jPx.rgb, jPx.a);
    }
  }

  // 7. 垂钓水下鱼线 + 微光灵饵 + 上升 1px 气泡
  if (ip.y >= waterlineY && ip.y <= lurePos.y + 1.0) {
    float lt = sat((ip.y - waterlineY) / max(1.0, lurePos.y - waterlineY));
    float swayX = floor(sin(uTime * 1.8 - lt * 3.2) * 2.5 * lt + 0.5);
    float lx = floor(lurePos.x + swayX);
    if (abs(ip.x - lx) < 0.6) col = mix(col, vec3(0.76, 0.90, 0.96), 0.55);
  }
  vec2 lureP = floor(lurePos + vec2(sin(uTime * 1.8 - 3.2) * 2.5, 0.0));
  if (length(ip - lureP) <= 1.5) {
    col = mix(vec3(1.0, 0.78, 0.32), vec3(1.25, 1.05, 0.62), step(0.5, fract(uTime * 2.4)));
  }

  for (int b = 0; b < 5; b++) {
    float fb = float(b);
    float bSpan = max(16.0, lureP.y - waterlineY);
    float by = lureP.y - mod(uTime * (8.0 + fb * 2.1) + fb * 17.0, bSpan);
    float bx = floor((b < 3 ? lureP.x : uLogical.x * (0.22 + fb * 0.14)) + sin(uTime * 3.0 + by * 0.25 + fb) * 2.0);
    if (ip.x == bx && ip.y == floor(by)) col = mix(col, vec3(0.84, 0.96, 1.0), 0.75);
  }

  return col;
}
