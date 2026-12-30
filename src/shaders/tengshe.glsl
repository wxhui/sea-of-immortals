// === 苍穹云海腾蛇 · 60fps 程序化 28 节骨骼链东方古神巨物（无黑边、自由盘旋、宽大仙羽、穿云融合）===

// 腾蛇高空大弧度遨游轨迹（返回 xy: 屏幕像素坐标, z: 远近深度 0近..1远）
vec3 tengsheSpinePos(float t, float horizonPx) {
  float period = 42.0;
  float cyc = mod(t + 14.5, period) / period;
  float x = mix(uLogical.x + 150.0, -150.0, cyc) + sin(cyc * 12.566) * 16.0;
  float baseY = horizonPx * 0.36;
  float waveBig = sin(cyc * 6.283 + 0.35) * (horizonPx * 0.18);
  float waveMid = sin(t * 1.55) * 7.5;
  float y = baseY + waveBig + waveMid;
  float z = 0.42 + 0.34 * sin(cyc * 6.283 - 0.7);
  return vec3(x, y, z);
}

vec2 distToSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = sat(dot(pa, ba) / max(0.0001, dot(ba, ba)));
  return vec2(length(pa - ba * h), h);
}

vec4 evalProceduralTengshe(vec2 ip, float horizonPx) {
  if (ip.y >= horizonPx - 4.0 || horizonPx < 68.0) return vec4(0.0);

  vec3 headS = tengsheSpinePos(uTime, horizonPx);
  vec3 midS  = tengsheSpinePos(uTime - 5.2, horizonPx);
  vec3 tailS = tengsheSpinePos(uTime - 10.4, horizonPx);
  float minX = min(min(headS.x, midS.x), tailS.x) - 46.0;
  float maxX = max(max(headS.x, midS.x), tailS.x) + 46.0;
  float minY = min(min(headS.y, midS.y), tailS.y) - 46.0;
  float maxY = max(max(headS.y, midS.y), tailS.y) + 46.0;
  if (ip.x < minX || ip.x > maxX || ip.y < minY || ip.y > maxY) return vec4(0.0);

  float minD = 999.0;
  float hitRad = 1.0;
  float hitU = 0.0;
  float hitSide = 0.0;
  float hitDepth = 0.5;
  vec2 shoulderPos = midS.xy;
  vec2 shoulderDir = vec2(-1.0, 0.0);
  vec2 headDir = vec2(-1.0, 0.0);

  const int N = 26;
  float lagStep = 0.40; // 百丈修长蜿蜒长躯，横贯大半天穹！
  vec3 prev = headS;

  for (int i = 1; i <= N; i++) {
    float fi = float(i);
    float u = fi / float(N);
    vec3 cur = tengsheSpinePos(uTime - fi * lagStep, horizonPx);
    if (i == 1) headDir = normalize(prev.xy - cur.xy + vec2(-0.001, 0.0));
    if (i == 5) {
      shoulderPos = prev.xy;
      shoulderDir = normalize(prev.xy - cur.xy + vec2(-0.001, 0.0));
    }

    vec2 seg = distToSeg(ip, prev.xy, cur.xy);
    float segU = mix((fi - 1.0) / float(N), u, seg.y);
    // 颈部劲瘦 → 胸肩威武浑厚(8.2px) → 蜿蜒长躯 → 飘逸细尾
    float rad = segU < 0.08 ? mix(4.8, 4.0, segU / 0.08)
              : segU < 0.25 ? mix(4.0, 8.2, (segU - 0.08) / 0.17)
              :               mix(8.2, 1.0, pow((segU - 0.25) / 0.75, 0.86));
    vec2 segDir = normalize(prev.xy - cur.xy + vec2(-0.001, 0.0));
    vec2 upN = vec2(segDir.y, -segDir.x);
    if (upN.y > 0.0) upN = -upN;
    vec2 closest = mix(prev.xy, cur.xy, seg.y);
    float side = dot(ip - closest, upN);

    float effRad = rad;
    // 沿整条脊背起伏的东方古龙锯齿背鳍
    if (side > 0.0 && segU > 0.06 && segU < 0.92) {
      float finWave = step(0.42, fract(segU * 30.0));
      effRad += finWave * (2.6 * (1.0 - segU * 0.60));
    }

    if (seg.x - effRad < minD - hitRad) {
      minD = seg.x;
      hitRad = effRad;
      hitU = segU;
      hitSide = side / max(1.0, rad);
      hitDepth = mix(prev.z, cur.z, seg.y);
    }
    prev = cur;
  }

  int part = 0; // 1=龙躯, 2=金瞳/分叉金角, 3=龙须/鬃毛, 4=宽大扇形仙羽翼
  if (minD <= hitRad) part = 1;

  // 1. 精雕威严古龙首（修长吻部 + 上下颌微张 + 分叉鹿角状金角 + 颈后飘逸鬃毛 + 双长须）
  vec2 headUp = vec2(headDir.y, -headDir.x);
  if (headUp.y > 0.0) headUp = -headUp;
  vec2 snoutA = headS.xy + headDir * 2.0 + headUp * 0.8;
  vec2 snoutB = headS.xy + headDir * 9.5 + headUp * 0.2;
  vec2 jawB   = headS.xy + headDir * 7.8 - headUp * 2.6;
  if (distToSeg(ip, snoutA, snoutB).x <= 2.3 || distToSeg(ip, headS.xy - headUp * 1.4, jawB).x <= 1.4) {
    part = 1;
    hitSide = dot(ip - headS.xy, headUp) / 3.5;
    hitU = 0.02;
    hitDepth = headS.z;
  }
  // 熠熠淡金竖瞳
  vec2 eyePos = floor(headS.xy + headDir * 2.5 + headUp * 1.6);
  if (length(ip - eyePos) <= 1.15) part = 2;

  // 分叉鹿角状双金角（主干 + 分叉枝）
  vec2 hBase = headS.xy + headUp * 3.2 - headDir * 1.0;
  vec2 hMid  = hBase + headUp * 4.5 - headDir * 5.0;
  vec2 hTip1 = hMid + headUp * 3.5 - headDir * 4.5;
  vec2 hTip2 = hMid + headUp * 4.8 - headDir * 0.5;
  if (distToSeg(ip, hBase, hMid).x <= 0.9 || distToSeg(ip, hMid, hTip1).x <= 0.75 || distToSeg(ip, hMid, hTip2).x <= 0.7) {
    part = 2;
  }
  // 颈后飘逸鬃毛与双缕波浪长龙须
  vec2 wBase = headS.xy + headDir * 7.5 - headUp * 0.6;
  vec2 wMid  = wBase - headDir * 9.0 - headUp * (3.2 + sin(uTime * 4.0) * 2.4);
  vec2 wTip  = wMid  - headDir * 10.0 + headUp * (sin(uTime * 4.0 - 1.5) * 3.5);
  vec2 maneA = headS.xy - headDir * 3.5 + headUp * 2.5;
  vec2 maneB = maneA - headDir * 9.0 + headUp * (3.0 + sin(uTime * 3.5) * 1.8);
  if (part == 0 && (distToSeg(ip, wBase, wMid).x <= 0.75 || distToSeg(ip, wMid, wTip).x <= 0.65 || distToSeg(ip, maneA, maneB).x <= 1.3)) {
    part = 3;
  }

  // 2. 宽大舒展的 4 羽扇形仙翼（60fps 流畅拍云，每根长羽清晰展开！）
  float wingPhase = sin(uTime * 2.35); // -1下拍 .. +1高扬
  vec2 wUp = vec2(shoulderDir.y, -shoulderDir.x);
  if (wUp.y > 0.0) wUp = -wUp;
  for (int f = 0; f < 4; f++) {
    float ff = float(f);
    float len = 34.0 - ff * 4.5;
    float spreadY = wingPhase * (24.0 - ff * 3.5) + (5.0 - ff * 1.8);
    float spreadX = 10.0 + ff * 6.5 + abs(wingPhase) * 4.0;
    vec2 fStart = shoulderPos - shoulderDir * (ff * 2.6);
    vec2 fEnd   = fStart + wUp * spreadY - shoulderDir * spreadX;
    vec2 df = distToSeg(ip, fStart, fEnd);
    float fThick = mix(3.4 - ff * 0.4, 0.9, df.y);
    if (part == 0 && df.x <= fThick) {
      part = 4;
      hitSide = (wingPhase > 0.0 ? 0.45 : -0.25) + (1.0 - df.y) * 0.25;
      hitDepth = midS.z;
    }
  }

  if (part == 0) return vec4(0.0);

  // === 无黑边沉稳深黛青 + 晨金/月银受光脊线 + 空气透视融合 ===
  vec3 skyLocal = mix(uSkyTop, uSkyLow, sat(ip.y / max(1.0, horizonPx)));
  vec3 cBack  = mix(vec3(0.36, 0.56, 0.70), mix(uSunCol * 0.78, vec3(0.88, 0.74, 0.50), 0.45), 0.55 * uSunGlow);
  vec3 cMid   = mix(vec3(0.11, 0.20, 0.34), vec3(0.14, 0.22, 0.33), uSunGlow);
  vec3 cBelly = mix(vec3(0.04, 0.08, 0.18), vec3(0.07, 0.11, 0.20), uSunGlow);

  vec3 col = cMid;
  if (part == 1) {
    float scaleTex = step(0.55, vnoise(vec2(hitU * 42.0, hitSide * 7.0)));
    col = hitSide > 0.30 ? cBack : (hitSide < -0.26 ? cBelly : mix(cMid, cBack * 0.72, scaleTex * 0.32));
    col = mix(col, skyLocal, smoothstep(0.76, 1.0, hitU) * 0.52);
  } else if (part == 2) {
    col = mix(vec3(1.18, 0.92, 0.42), vec3(1.38, 1.12, 0.54), uEnvA.x);
  } else if (part == 3) {
    col = mix(cBack, vec3(0.78, 0.86, 0.90), 0.38);
  } else if (part == 4) {
    col = mix(cMid * 0.88, cBack, 0.42 + 0.28 * hitSide);
  }

  float fogAmt = (part == 2) ? 0.06 : mix(0.28, 0.54, sat(hitDepth));
  col = mix(col, skyLocal * 1.02, fogAmt);
  col += vec3(0.24, 0.34, 0.52) * uFlash;

  float alpha = (part == 2) ? 1.0 : mix(0.94, 0.70, hitU * 0.45 + hitDepth * 0.22);
  return vec4(col, alpha);
}
