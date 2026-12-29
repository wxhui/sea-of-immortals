// 320x580 移动端高细腻度竖屏像素世界引擎：
// 8x8 Bayer 有序抖动高耸天幕、日月光晕与斜贯银河、多层平底蓬松积云、自然国画群峰与密集松林、
// 湖岸飞檐仙亭与炊烟，以及专为竖屏苍穹重排的三大东方奇观（沧溟玄鲲 / 蓬莱浮空仙山 / 雷海浮蛟）
const PixelWorld = (() => {
  const W = 320
  const H = 580
  const HORIZON = 368

  const BAYER8 = [
     0, 32,  8, 40,  2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ].map((v) => v / 64 - 0.5)

  const sceneCv = document.createElement('canvas')
  sceneCv.width = W
  sceneCv.height = H
  const sceneCtx = sceneCv.getContext('2d', { willReadFrequently: true })
  const imgData = sceneCtx.createImageData(W, H)
  const buf = imgData.data

  const glowCv = document.createElement('canvas')
  glowCv.width = W
  glowCv.height = H
  const glowCtx = glowCv.getContext('2d')

  const stars = Array.from({ length: 165 }, (_, i) => ({
    x: (i * 71 + 19) % W,
    y: 12 + ((i * 53 + 17) % (HORIZON - 70)),
    phase: i * 1.41,
    big: i % 12 === 0,
  }))
  const birds = Array.from({ length: 6 }, (_, i) => ({
    x: 35 + i * 54,
    y: 165 + (i % 3) * 26,
    speed: 8 + (i % 3) * 3.0,
    phase: i * 1.6,
  }))

  // 自然雄伟的国画远山（高斯平滑群峰 + 崖壁微褶皱，彻底无锯齿尖刺）
  const PEAKS = Array.from({ length: 16 }, (_, i) => {
    const h = (k) => {
      const s = Math.sin((i * 23.1 + k * 9.7) * 127.1) * 43758.5453
      return s - Math.floor(s)
    }
    return {
      cx: i * 86 + h(1) * 42,
      w: 22 + h(2) * 30,
      h: 28 + h(3) * 68,
      skew: 0.74 + h(4) * 0.52,
      cragFreq: 0.14 + h(5) * 0.12,
      phase: h(6) * 6.28,
    }
  })
  const PEAK_SPAN = 16 * 86

  // 竖屏双海拔蓬松平底层积云（高云 + 中云，营造宏大纵深苍穹）
  const CLOUDS = Array.from({ length: 14 }, (_, i) => {
    const h = (k) => {
      const s = Math.sin((i * 17.3 + k * 6.1) * 127.1) * 43758.5453
      return s - Math.floor(s)
    }
    const highBand = i % 2 === 0
    return {
      x: i * 58 + h(1) * 24,
      y: highBand ? 128 + h(2) * 42 : 216 + h(2) * 44,
      w: 24 + h(3) * 24,
      h: 11 + h(4) * 10,
      speed: highBand ? 1.8 : 2.9,
      seed: h(5) * 20,
    }
  })
  const CLOUD_SPAN = 14 * 58

  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  function noise1(x) {
    const i = Math.floor(x)
    const f = x - i
    const u = f * f * (3 - 2 * f)
    return hash(i) * (1 - u) + hash(i + 1) * u
  }

  function computeMountains(scrollX, outH, outSlope) {
    outH.fill(0)
    for (let x = 0; x < W; x++) {
      const wx = (((x + scrollX) % PEAK_SPAN) + PEAK_SPAN) % PEAK_SPAN
      let best = 0
      for (let i = 0; i < PEAKS.length; i++) {
        const pk = PEAKS[i]
        let dx = wx - pk.cx
        if (dx > PEAK_SPAN * 0.5) dx -= PEAK_SPAN
        if (dx < -PEAK_SPAN * 0.5) dx += PEAK_SPAN
        const effW = dx < 0 ? pk.w * pk.skew : pk.w * (1.85 - pk.skew)
        if (Math.abs(dx) > effW * 2.4) continue
        const t = dx / effW
        const base = Math.exp(-t * t * 1.35) * pk.h
        const crag = (noise1(wx * pk.cragFreq + pk.phase) - 0.5) * 7.0 * Math.exp(-t * t * 1.1)
        const val = Math.max(0, base + crag)
        if (val > best) best = val
      }
      outH[x] = best
    }
    for (let x = 0; x < W; x++) {
      const l = outH[Math.max(0, x - 2)]
      const r = outH[Math.min(W - 1, x + 2)]
      outSlope[x] = Math.max(-1, Math.min(1, (r - l) / 5.5))
    }
  }

  function pineLine(wx) {
    const base = 7 + noise1(wx * 0.016 + 31.4) * 14
    const id = Math.floor(wx / 4.8)
    const loc = wx / 4.8 - id
    const treeH = hash(id * 3.7) * 13 + 3
    const cone = Math.max(0, 1 - Math.abs(loc - 0.5) * 2.15) * treeH
    const island = Math.max(0, Math.sin(wx * 0.0064 + 1.8) * 0.65 + 0.18)
    return (base + cone) * Math.min(1, island * 1.45)
  }

  function setPx(idx, rgb) {
    buf[idx] = rgb[0] | 0
    buf[idx + 1] = rgb[1] | 0
    buf[idx + 2] = rgb[2] | 0
    buf[idx + 3] = 255
  }

  function ditherColor(x, y, val, palC) {
    const b = BAYER8[(x & 7) + ((y & 7) << 3)]
    const idx = Math.max(0, Math.min(5, Math.floor(val + b + 0.5)))
    return palC[idx]
  }

  function drawShorePavilion(ctx, gCtx, worldX, t, pal, nearArr) {
    const period = 420
    const scroll = worldX * 0.18
    const baseIdx = Math.floor(scroll / period)
    for (let k = baseIdx; k <= baseIdx + 2; k++) {
      const px0 = Math.round(k * period + 240 - scroll)
      if (px0 < 22 || px0 > W - 24) continue
      const groundH = nearArr[Math.max(0, Math.min(W - 1, px0))]
      if (groundH < 7) continue
      const yBase = Math.round(HORIZON - Math.min(14, groundH * 0.45))
      const dark = `rgb(${pal.c[0][0] | 0},${pal.c[0][1] | 0},${pal.c[0][2] | 0})`
      const mid = `rgb(${pal.c[1][0] | 0},${pal.c[1][1] | 0},${pal.c[1][2] | 0})`
      const hi = `rgb(${pal.c[4][0] | 0},${pal.c[4][1] | 0},${pal.c[4][2] | 0})`

      ctx.fillStyle = dark
      ctx.fillRect(px0 - 11, yBase - 8, 22, 9)
      ctx.fillRect(px0 - 15, yBase - 9, 30, 2)
      ctx.fillRect(px0 - 17, yBase - 10, 4, 1)
      ctx.fillRect(px0 + 13, yBase - 10, 4, 1)
      ctx.fillRect(px0 - 8, yBase - 15, 16, 6)
      ctx.fillRect(px0 - 11, yBase - 16, 22, 2)
      ctx.fillRect(px0 - 5, yBase - 19, 10, 3)
      ctx.fillRect(px0 - 1, yBase - 22, 2, 3)
      ctx.fillStyle = mid
      ctx.fillRect(px0 - 9, yBase - 7, 18, 6)

      ctx.fillStyle = pal.lantern > 0.35 ? '#fff0bd' : hi
      ctx.fillRect(px0 - 7, yBase - 5, 3, 3)
      ctx.fillRect(px0 - 1, yBase - 5, 3, 3)
      ctx.fillRect(px0 + 5, yBase - 5, 3, 3)
      ctx.fillRect(px0 - 3, yBase - 13, 2, 2)
      ctx.fillRect(px0 + 2, yBase - 13, 2, 2)

      for (let s = 0; s < 5; s++) {
        const phase = (t * 0.85 + s * 0.44) % 2.4
        const sx = Math.round(px0 + 6 + Math.sin(phase * 2.8 + s) * 2.2 + phase * 2.8)
        const sy = Math.round(yBase - 17 - phase * 6.5)
        ctx.fillStyle = `rgba(${pal.c[4][0] | 0},${pal.c[4][1] | 0},${pal.c[4][2] | 0},${(0.45 * (1 - phase / 2.4)).toFixed(2)})`
        ctx.fillRect(sx, sy, 1, 1)
      }
      if (pal.lantern > 0.4) {
        const g = gCtx.createRadialGradient(px0, yBase - 5, 1, px0, yBase - 5, 11)
        g.addColorStop(0, `rgba(255, 218, 136, ${(pal.lantern * 0.4).toFixed(2)})`)
        g.addColorStop(1, 'rgba(255, 180, 80, 0)')
        gCtx.fillStyle = g
        gCtx.fillRect(px0 - 11, yBase - 16, 22, 22)
      }
    }
  }

  // 专为竖屏高耸苍穹重排的三大东方奇观
  function drawWonder(ctx, gCtx, event, t, pal) {
    if (!event || event.alpha <= 0.01) return
    const a = event.alpha
    const col = (idx, alpha = a) =>
      `rgba(${pal.c[idx][0] | 0},${pal.c[idx][1] | 0},${pal.c[idx][2] | 0},${alpha.toFixed(2)})`

    if (event.type === 'kun') {
      // 奇观 1：沧溟玄鲲——右侧深海破浪拱起的庞大巨鲲与高耸弯月尾鳍
      const cx = Math.round(234 - event.progress * 18)
      const rise = Math.sin(Math.min(1, a) * Math.PI * 0.5)
      const waterY = HORIZON
      const archH = Math.round(rise * 52)

      for (let dx = -84; dx <= 76; dx++) {
        const nx = dx / 80
        if (Math.abs(nx) >= 1) continue
        const bump = 1 + 0.08 * Math.sin(dx * 0.1)
        const profile = Math.pow(1 - nx * nx, 0.68) * (1 - 0.24 * nx) * bump
        const topY = Math.round(waterY - profile * archH + Math.sin(dx * 0.1 - t * 1.4) * 0.7)
        for (let y = topY; y < waterY; y++) {
          const depth = (y - topY) / Math.max(1, waterY - topY)
          const b = BAYER8[((cx + dx) & 7) + ((y & 7) << 3)]
          const plate = (dx + y) % 13 === 0 && depth < 0.45 ? 0.45 : 0
          const shade = depth < 0.18 ? 2.4 - depth * 6.5 + b : 0.78 - depth * 0.58 + plate + b
          ctx.fillStyle = col(Math.max(0, Math.min(3, Math.floor(shade + 0.5))))
          ctx.fillRect(cx + dx, y, 1, 1)
        }
        if (dx > -40 && dx < 46 && dx % 10 === 0) {
          ctx.fillStyle = col(2)
          ctx.fillRect(cx + dx, topY - 2, 3, 2)
          ctx.fillStyle = col(0)
          ctx.fillRect(cx + dx + 1, topY - 3, 1, 1)
        }
        if (Math.abs(dx) > 62 && ((dx + Math.floor(t * 9)) & 3) === 0) {
          ctx.fillStyle = col(5, a * 0.82)
          ctx.fillRect(cx + dx, waterY - 1, 2, 1)
        }
      }
      // 弯月巨尾
      const tx = cx + 68
      const ty = waterY - Math.round(rise * 6)
      for (let i = 0; i < 36; i++) {
        const k = i / 35
        const x1 = tx + Math.round(k * 26 - Math.sin(k * Math.PI) * 5)
        const y1 = ty - Math.round(Math.pow(k, 0.82) * 42 * rise)
        const thick = Math.max(1, Math.round((1 - k * 0.72) * 8))
        ctx.fillStyle = col(0)
        ctx.fillRect(x1, y1, thick, Math.max(2, Math.round(thick * 0.7)))
        ctx.fillStyle = col(3, a * 0.85)
        ctx.fillRect(x1, y1, 1, 1)
      }
      // 狭长威严幽青灵目
      const ex = cx - 44
      const ey = waterY - Math.round(archH * 0.52)
      ctx.fillStyle = col(0)
      ctx.fillRect(ex - 2, ey - 1, 8, 4)
      ctx.fillStyle = '#5ee8dc'
      ctx.fillRect(ex - 1, ey, 6, 2)
      ctx.fillStyle = '#e6fffb'
      ctx.fillRect(ex + 1, ey, 2, 1)
      for (let i = 0; i < 8; i++) {
        const pulse = Math.sin(t * 2.4 - i * 0.55)
        if (pulse > 0.25) {
          ctx.fillStyle = `rgba(148, 250, 238, ${(a * pulse * 0.72).toFixed(2)})`
          ctx.fillRect(cx - 28 + i * 10, waterY - Math.round(archH * (0.66 - i * 0.05)), 3, 1)
        }
      }
      const g = gCtx.createRadialGradient(ex + 2, ey + 1, 1, ex + 2, ey + 1, 10)
      g.addColorStop(0, `rgba(140, 255, 240, ${(a * 0.8).toFixed(2)})`)
      g.addColorStop(0.5, `rgba(62, 200, 215, ${(a * 0.34).toFixed(2)})`)
      g.addColorStop(1, 'rgba(40, 180, 210, 0)')
      gCtx.fillStyle = g
      gCtx.fillRect(ex - 9, ey - 10, 22, 22)
    } else if (event.type === 'penglai') {
      // 奇观 2：蓬莱海市——竖屏绝杀！高悬苍穹的三座浮空仙山与百余像素银瀑直落入海
      const hover = Math.round(Math.sin(t * 1.1) * 3.0)
      const cx = 204
      const cy = Math.round(206 + hover - (1 - a) * 20)

      const drawFloatIsland = (ox, oy, rw, topH, botH, baseC) => {
        for (let dx = -rw; dx <= rw; dx++) {
          const nx = dx / rw
          const crag = 0.78 + 0.22 * Math.sin(dx * 0.36 + ox)
          const tH = Math.round((1 - nx * nx) * topH * crag)
          const bH = Math.round(Math.pow(1 - Math.abs(nx), 1.38) * botH * crag)
          for (let y = oy - tH; y <= oy + bH; y++) {
            const b = BAYER8[((ox + dx) & 7) + ((y & 7) << 3)]
            const lit = dx < 0 ? 0.72 : -0.35
            const v = baseC + lit + ((oy - y) / Math.max(1, topH + botH)) * 1.45 + b
            ctx.fillStyle = col(Math.max(0, Math.min(4, Math.floor(v + 0.5))))
            ctx.fillRect(ox + dx, y, 1, 1)
          }
        }
      }
      drawFloatIsland(cx - 56, cy + 20, 21, 13, 28, 1.45)
      drawFloatIsland(cx + 58, cy + 12, 24, 15, 34, 1.45)
      drawFloatIsland(cx, cy, 40, 24, 52, 0.92)

      // 岛顶青松精准贴合实体
      ctx.fillStyle = col(0)
      for (const tx of [-20, -14, 15, 21]) {
        const nx = tx / 40
        const crag = 0.78 + 0.22 * Math.sin(tx * 0.36 + cx)
        const topY = cy - Math.round((1 - nx * nx) * 24 * crag)
        ctx.fillRect(cx + tx, topY - 4, 1, 5)
        ctx.fillRect(cx + tx - 2, topY - 2, 5, 2)
        ctx.fillRect(cx + tx - 1, topY - 4, 3, 2)
      }

      // 悬链云桥连三峰
      ctx.fillStyle = col(0)
      for (let x = cx - 46; x <= cx + 46; x++) {
        const sag = Math.round(Math.sin(((x - (cx - 46)) / 92) * Math.PI) * 7)
        ctx.fillRect(x, cy - 6 + sag, 1, 1)
      }

      // 长达 160px 的垂空银瀑直落沧海！
      for (let y = cy - 2; y < HORIZON - 2; y++) {
        if (((y - Math.floor(t * 26)) & 3) !== 0) {
          ctx.fillStyle = col(5, a * 0.78)
          ctx.fillRect(cx + 12, y, 1, 1)
          if (y < cy + 92) ctx.fillRect(cx - 14, y + 8, 1, 1)
        }
      }

      // 山巅重檐蓬莱仙殿
      const py = cy - 23
      ctx.fillStyle = col(0)
      ctx.fillRect(cx - 15, py - 6, 30, 7)
      ctx.fillRect(cx - 20, py - 7, 40, 2)
      ctx.fillRect(cx - 22, py - 8, 4, 1)
      ctx.fillRect(cx + 18, py - 8, 4, 1)
      ctx.fillRect(cx - 10, py - 14, 20, 7)
      ctx.fillRect(cx - 14, py - 15, 28, 2)
      ctx.fillRect(cx - 16, py - 16, 4, 1)
      ctx.fillRect(cx + 12, py - 16, 4, 1)
      ctx.fillRect(cx - 6, py - 20, 12, 5)
      ctx.fillRect(cx - 1, py - 25, 2, 5)
      ctx.fillStyle = col(1)
      ctx.fillRect(cx - 13, py - 5, 26, 5)
      ctx.fillRect(cx - 8, py - 13, 16, 5)
      ctx.fillStyle = '#fff0bc'
      for (let wx = -10; wx <= 8; wx += 4) ctx.fillRect(cx + wx, py - 4, 2, 2)
      ctx.fillRect(cx - 4, py - 12, 2, 2)
      ctx.fillRect(cx + 2, py - 12, 2, 2)

      const g = gCtx.createRadialGradient(cx, py - 8, 1, cx, py - 8, 14)
      g.addColorStop(0, `rgba(255, 224, 145, ${(a * 0.52).toFixed(2)})`)
      g.addColorStop(1, 'rgba(255, 185, 85, 0)')
      gCtx.fillStyle = g
      gCtx.fillRect(cx - 14, py - 22, 28, 28)
    } else if (event.type === 'dragon') {
      // 奇观 3：雷海浮蛟——高空雷云间盘旋俯冲的像素沧蛟
      const baseX = 186
      const baseY = 198
      for (let i = 0; i <= 115; i++) {
        const k = i / 115
        const sx = Math.round(baseX - 72 + k * 158)
        const sy = Math.round(baseY + Math.sin(k * 8.4 - t * 2.4) * 24 + k * 18)
        const rad = Math.max(1, Math.round((1 - Math.abs(k - 0.3) * 0.92) * 6.2))
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (dx * dx + dy * dy > rad * rad) continue
            ctx.fillStyle = col(dy < -rad * 0.35 ? 2 : 0)
            ctx.fillRect(sx + dx, sy + dy, 1, 1)
          }
        }
        if (i % 5 === 0) {
          ctx.fillStyle = col(3)
          ctx.fillRect(sx, sy - rad - 3, 1, 3)
        }
      }
      const hx = Math.round(baseX - 74)
      const hy = Math.round(baseY + Math.sin(-t * 2.4) * 24)
      ctx.fillStyle = col(0)
      ctx.fillRect(hx - 11, hy - 5, 15, 9)
      ctx.fillRect(hx - 16, hy - 2, 6, 5)
      ctx.fillRect(hx - 4, hy - 12, 2, 7)
      ctx.fillRect(hx + 1, hy - 13, 2, 8)
      ctx.fillStyle = '#ffe27c'
      ctx.fillRect(hx - 6, hy - 2, 3, 2)
      const g = gCtx.createRadialGradient(hx - 5, hy - 1, 0.5, hx - 5, hy - 1, 7)
      g.addColorStop(0, `rgba(255, 224, 118, ${(a * 0.72).toFixed(2)})`)
      g.addColorStop(1, 'rgba(255, 140, 40, 0)')
      gCtx.fillStyle = g
      gCtx.fillRect(hx - 13, hy - 9, 16, 16)
    }
  }

  const farArr = new Float32Array(W)
  const farSlope = new Float32Array(W)
  const nearArr = new Float32Array(W)
  const cloudLum = new Float32Array(W * HORIZON)

  function render(t, pal, worldX, event) {
    const sunX = pal.sunPos[0] * W
    // 竖屏中将天体置于优雅的高空视点（避开顶栏抬头又留足下方云山倒影）
    const sunY = (0.24 + pal.sunPos[1] * 0.56) * HORIZON
    const sunR = pal.sunSize * 1.15
    const flashBoost = Weather.state.flash * 1.65

    computeMountains(worldX * 0.06, farArr, farSlope)
    for (let x = 0; x < W; x++) nearArr[x] = pineLine(x + worldX * 0.18 + 310)

    cloudLum.fill(-9)
    for (const cl of CLOUDS) {
      const cx0 = (((cl.x - worldX * 0.02 - t * cl.speed) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN - 48
      if (cx0 < -58 || cx0 > W + 58) continue
      const x0 = Math.max(0, Math.floor(cx0 - cl.w))
      const x1 = Math.min(W - 1, Math.ceil(cx0 + cl.w))
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx0) / cl.w
        const env = Math.pow(Math.max(0, 1 - nx * nx), 0.72)
        const p1 = Math.max(0, 1 - Math.pow((nx + 0.36) / 0.52, 2))
        const p2 = Math.max(0, 1 - Math.pow((nx - 0.04) / 0.56, 2)) * 1.15
        const p3 = Math.max(0, 1 - Math.pow((nx - 0.42) / 0.48, 2)) * 0.92
        const puff = Math.max(p1, p2, p3) + 0.10 * (noise1(x * 0.16 + cl.seed) - 0.5)
        const topY = Math.max(24, Math.floor(cl.y - env * cl.h * puff * 1.18))
        const botY = Math.min(HORIZON - 36, Math.ceil(cl.y + env * 3.0 + (noise1(x * 0.12 + cl.seed) - 0.5) * 1.6))
        const span = Math.max(3, botY - topY)
        for (let y = topY; y <= botY; y++) {
          const topRatio = (botY - y) / span
          const val = pal.storm > 0.4
            ? 0.92 + topRatio * 1.25
            : 2.75 + Math.pow(topRatio, 0.85) * 2.05
          const pos = y * W + x
          if (val > cloudLum[pos]) cloudLum[pos] = val
        }
      }
    }

    for (let y = 0; y < HORIZON; y++) {
      const yf = y / HORIZON
      const skyGrad = 0.25 + Math.pow(yf, 1.45) * 2.65 - pal.storm * 0.85
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) << 2
        const dx = x - sunX
        const dy = y - sunY
        const dist = Math.hypot(dx, dy)

        let lum = skyGrad + Math.exp(-dist / (sunR * 2.6 + 12)) * (2.45 - pal.storm * 1.1)
        if (pal.stars > 0.4) {
          const mw = Math.abs(x * 0.72 + y * 0.55 - 240 + Math.sin(y * 0.03) * 18)
          if (mw < 34) lum += (1 - mw / 34) * 0.85 * pal.stars
        }
        if (y > HORIZON - 64) {
          lum += ((y - (HORIZON - 64)) / 64) * pal.mist * 1.45
        }

        const cVal = cloudLum[y * W + x]
        if (cVal > -5) lum = Math.max(lum * 0.5 + cVal * 0.5, cVal)

        if (dist < sunR) {
          let body = 5
          if (pal.isMoon > 0.5) {
            const c1 = Math.hypot(dx - 4.0, dy + 2.5) < 3.8
            const c2 = Math.hypot(dx + 4.8, dy - 3.0) < 2.8
            const c3 = Math.hypot(dx - 0.8, dy + 6.0) < 2.1
            const c4 = Math.hypot(dx + 2.2, dy + 4.0) < 1.5
            if (c1 || c2 || c3 || c4) body = 3
          }
          setPx(idx, pal.c[body])
          continue
        }

        const fy = HORIZON - farArr[x]
        if (y >= fy && farArr[x] > 1.2) {
          const dFrac = (y - fy) / Math.max(1, farArr[x])
          // 平滑连续的国画水墨山坡明暗过渡（柔和无硬竖线）
          const sunBias = Math.max(-1, Math.min(1, (sunX - x) / 90))
          const faceLit = (farSlope[x] * sunBias * 0.5 + 0.5) * 0.85
          const mLum = 1.12 - dFrac * 0.72 + faceLit + pal.mist * 0.85 + flashBoost * 0.5
          setPx(idx, ditherColor(x, y, mLum, pal.c))
          continue
        }

        const ny = HORIZON - nearArr[x]
        if (y >= ny && nearArr[x] > 1.0) {
          const nFrac = (y - ny) / Math.max(1, nearArr[x])
          const nLum = 0.82 - nFrac * 0.62 + pal.mist * 0.45 + flashBoost * 0.35
          setPx(idx, ditherColor(x, y, nLum, pal.c))
          continue
        }

        setPx(idx, ditherColor(x, y, lum + flashBoost, pal.c))
      }
    }

    for (let y = HORIZON; y < H; y++) {
      const yf = (y - HORIZON) / (H - HORIZON)
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) << 2
        setPx(idx, ditherColor(x, y, 0.82 - yf * 0.76, pal.c))
      }
    }
    sceneCtx.putImageData(imgData, 0, 0)

    glowCtx.clearRect(0, 0, W, H)
    const sg = glowCtx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.5)
    const sc = pal.c[5]
    sg.addColorStop(0, `rgba(${sc[0] | 0},${sc[1] | 0},${sc[2] | 0},${(0.62 - pal.storm * 0.38).toFixed(2)})`)
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    glowCtx.fillStyle = sg
    glowCtx.fillRect(sunX - sunR * 2.7, sunY - sunR * 2.7, sunR * 5.4, sunR * 5.4)

    if (pal.stars > 0.05) {
      const sCol = pal.c[5]
      for (const st of stars) {
        const tw = 0.45 + 0.55 * Math.sin(t * 2.1 + st.phase)
        if (tw * pal.stars < 0.28) continue
        if (st.y >= HORIZON - farArr[st.x] - 2) continue
        sceneCtx.fillStyle = `rgba(${sCol[0] | 0},${sCol[1] | 0},${sCol[2] | 0},${(tw * pal.stars).toFixed(2)})`
        sceneCtx.fillRect(st.x, st.y, 1, 1)
        if (st.big && tw > 0.7) {
          sceneCtx.fillRect(st.x - 1, st.y, 3, 1)
          sceneCtx.fillRect(st.x, st.y - 1, 1, 3)
        }
      }
    }

    drawShorePavilion(sceneCtx, glowCtx, worldX, t, pal, nearArr)
    drawWonder(sceneCtx, glowCtx, event, t, pal)

    if (pal.storm < 0.35 && pal.stars < 0.65) {
      sceneCtx.fillStyle = `rgb(${pal.c[0][0] | 0},${pal.c[0][1] | 0},${pal.c[0][2] | 0})`
      for (const b of birds) {
        const bx = (((b.x - worldX * 0.12 + t * b.speed) % (W + 40)) + (W + 40)) % (W + 40) - 20
        const by = Math.round(b.y + Math.sin(t * 1.4 + b.phase) * 5)
        const up = Math.sin(t * 7.2 + b.phase) > 0 ? -1 : 1
        sceneCtx.fillRect(bx | 0, by, 1, 1)
        sceneCtx.fillRect((bx - 2) | 0, by + up, 2, 1)
        sceneCtx.fillRect((bx + 1) | 0, by + up, 2, 1)
      }
    }

    Boat.draw(sceneCtx, glowCtx, t, pal, HORIZON)
    Weather.drawSkyEffects(sceneCtx, glowCtx, pal, HORIZON)
  }

  return { W, H, HORIZON, sceneCv, glowCv, render }
})()
