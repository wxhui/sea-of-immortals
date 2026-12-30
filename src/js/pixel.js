// 移动端双画幅高密像素世界引擎（竖屏 320x620 / 横屏 580x280）：
// 主题核心「孤独远航 · 海天一色」——
// 绝大部分海域海平线空旷虚无、笔直辽阔；仅每隔极远航程偶尔在天水薄雾中浮现一座极淡低矮孤岛；
// 严格区分：高空穹顶 → 笔直海天雾线与稀疏孤岛 → 远海镜面带 → 中景孤舟航道（移前至地平线下）
const PixelWorld = (() => {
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
  const sceneCtx = sceneCv.getContext('2d', { willReadFrequently: true })
  const glowCv = document.createElement('canvas')
  const glowCtx = glowCv.getContext('2d')

  let W = 320
  let H = 620
  let HORIZON = 436 // 低机位平视：地平线压低至 ~70.3%，上方留出极其辽阔的苍穹！
  let BOAT_WATER_Y = 454 // 中景孤舟航道在地平线前方 18px，立刻拉出“远海 → 航道 → 近景暗浪”纵深！
  let isLandscape = false
  let imgData = null
  let buf = null
  let cloudLum = null
  let islandH = null

  // 疏朗克制的星辰（竖/横自适应归一化坐标）
  const stars = Array.from({ length: 150 }, (_, i) => ({
    u: ((i * 73 + 19) % 1000) / 1000,
    v: 0.03 + (((i * 47 + 13) % 1000) / 1000) * 0.80,
    phase: i * 1.41,
    big: i % 13 === 0,
  }))
  const birds = Array.from({ length: 3 }, (_, i) => ({
    x: 80 + i * 140,
    v: 0.44 + i * 0.07,
    speed: 7.5 + i * 2.2,
    phase: i * 1.8,
  }))

  // 疏朗平底积云（刻意留白大半天空，强调辽阔虚无感）
  const CLOUDS = Array.from({ length: 7 }, (_, i) => {
    const h = (k) => {
      const s = Math.sin((i * 19.3 + k * 7.1) * 127.1) * 43758.5453
      return s - Math.floor(s)
    }
    return {
      x: i * 112 + h(1) * 35,
      v: i % 2 === 0 ? 0.30 + h(2) * 0.14 : 0.56 + h(2) * 0.14,
      w: 24 + h(3) * 24,
      h: 9 + h(4) * 8,
      speed: i % 2 === 0 ? 1.5 : 2.4,
      seed: h(5) * 20,
    }
  })
  const CLOUD_SPAN = 7 * 112

  function setOrientation(landscape) {
    isLandscape = !!landscape
    W = isLandscape ? 580 : 320
    H = isLandscape ? 280 : 620
    HORIZON = Math.round(H * (isLandscape ? 0.70 : 0.703))
    BOAT_WATER_Y = HORIZON + (isLandscape ? 12 : 18)
    sceneCv.width = glowCv.width = W
    sceneCv.height = glowCv.height = H
    imgData = sceneCtx.createImageData(W, H)
    buf = imgData.data
    cloudLum = new Float32Array(W * HORIZON)
    islandH = new Float32Array(W)
  }
  setOrientation(false)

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

  // 极稀疏远方孤岛（每 1180px 航程才偶然出现一座低矮平缓的远岛；初始出生航段完全虚无海天一色！）
  const ISLAND_PERIOD = 1180
  function computeSparseIslands(scrollX) {
    islandH.fill(0)
    const baseCell = Math.floor(scrollX / ISLAND_PERIOD)
    for (let cell = baseCell - 1; cell <= baseCell + 2; cell++) {
      // cell === 0 时刻意留白，确保开屏进入就是纯粹“海天一色、孤舟独航”的辽阔虚无！
      if (cell === 0) continue
      const cxWorld = cell * ISLAND_PERIOD + 520 + (hash(cell * 11.3) - 0.5) * 260
      const cx = cxWorld - scrollX
      const span = 34 + hash(cell * 5.7) * 42
      if (cx + span * 2 < 0 || cx - span * 2 > W) continue
      const maxH = 9 + hash(cell * 9.1) * 18 // 低矮修长的真实远岛轮廓，绝不是高尖三角！
      const x0 = Math.max(0, Math.floor(cx - span * 1.9))
      const x1 = Math.min(W - 1, Math.ceil(cx + span * 1.9))
      for (let x = x0; x <= x1; x++) {
        const t = (x - cx) / span
        // 平缓修长的海岛双丘剪影，两端顺滑落入水平海天线
        const h1 = Math.exp(-t * t * 1.6) * maxH
        const h2 = Math.exp(-Math.pow(t - 0.55, 2) * 3.8) * maxH * 0.52
        const crag = (noise1((x + scrollX) * 0.12 + cell * 4) - 0.5) * 2.2 * Math.exp(-t * t * 1.4)
        const val = Math.max(0, h1 + h2 + crag)
        if (val > islandH[x]) islandH[x] = val
      }
    }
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

  // 三大东方奇观（自适应横竖屏，在宽广海天虚无中出现极具压迫与孤寂仙气！）
  function drawWonder(ctx, gCtx, event, t, pal) {
    if (!event || event.alpha <= 0.01) return
    const a = event.alpha
    const col = (idx, alpha = a) =>
      `rgba(${pal.c[idx][0] | 0},${pal.c[idx][1] | 0},${pal.c[idx][2] | 0},${alpha.toFixed(2)})`

    if (event.type === 'kun') {
      // 沧溟玄鲲：从遥远海天线缓缓浮起的巨型背影（贴合地平线 HORIZON，凸显与前方小船的巨物景深差！）
      const cx = Math.round(W * 0.72 - event.progress * 20)
      const rise = Math.sin(Math.min(1, a) * Math.PI * 0.5)
      const waterY = HORIZON + 2
      const archH = Math.round(rise * (isLandscape ? 42 : 52))
      const rw = isLandscape ? 92 : 82

      for (let dx = -rw; dx <= rw * 0.92; dx++) {
        const nx = dx / rw
        if (Math.abs(nx) >= 1) continue
        const bump = 1 + 0.07 * Math.sin(dx * 0.1)
        const profile = Math.pow(1 - nx * nx, 0.68) * (1 - 0.24 * nx) * bump
        const topY = Math.round(waterY - profile * archH + Math.sin(dx * 0.1 - t * 1.4) * 0.6)
        for (let y = topY; y < waterY; y++) {
          const depth = (y - topY) / Math.max(1, waterY - topY)
          const b = BAYER8[((cx + dx) & 7) + ((y & 7) << 3)]
          const plate = (dx + y) % 13 === 0 && depth < 0.45 ? 0.42 : 0
          const shade = depth < 0.18 ? 2.35 - depth * 6.2 + b : 0.85 - depth * 0.52 + plate + b
          ctx.fillStyle = col(Math.max(0, Math.min(3, Math.floor(shade + 0.5))))
          ctx.fillRect(cx + dx, y, 1, 1)
        }
        if (dx > -40 && dx < 46 && dx % 10 === 0) {
          ctx.fillStyle = col(2)
          ctx.fillRect(cx + dx, topY - 2, 3, 2)
        }
        if (Math.abs(dx) > rw * 0.72 && ((dx + Math.floor(t * 9)) & 3) === 0) {
          ctx.fillStyle = col(5, a * 0.75)
          ctx.fillRect(cx + dx, waterY - 1, 2, 1)
        }
      }
      // 高耸弯月尾鳍
      const tx = cx + Math.round(rw * 0.82)
      const ty = waterY - Math.round(rise * 5)
      for (let i = 0; i < 34; i++) {
        const k = i / 33
        const x1 = tx + Math.round(k * 26 - Math.sin(k * Math.PI) * 5)
        const y1 = ty - Math.round(Math.pow(k, 0.82) * (isLandscape ? 34 : 42) * rise)
        const thick = Math.max(1, Math.round((1 - k * 0.72) * 8))
        ctx.fillStyle = col(0)
        ctx.fillRect(x1, y1, thick, Math.max(2, Math.round(thick * 0.7)))
        ctx.fillStyle = col(3, a * 0.82)
        ctx.fillRect(x1, y1, 1, 1)
      }
      // 狭长幽青灵目
      const ex = cx - Math.round(rw * 0.54)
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
          ctx.fillStyle = `rgba(148, 250, 238, ${(a * pulse * 0.7).toFixed(2)})`
          ctx.fillRect(cx - 28 + i * 10, waterY - Math.round(archH * (0.65 - i * 0.045)), 3, 1)
        }
      }
      const g = gCtx.createRadialGradient(ex + 2, ey + 1, 1, ex + 2, ey + 1, 10)
      g.addColorStop(0, `rgba(140, 255, 240, ${(a * 0.78).toFixed(2)})`)
      g.addColorStop(1, 'rgba(40, 180, 210, 0)')
      gCtx.fillStyle = g
      gCtx.fillRect(ex - 9, ey - 10, 22, 22)
    } else if (event.type === 'penglai') {
      // 蓬莱海市：孤悬虚无苍穹的三座浮空仙山与垂空银瀑
      const hover = Math.round(Math.sin(t * 1.1) * 2.8)
      const cx = Math.round(W * 0.65)
      const cy = Math.round(HORIZON * 0.54 + hover - (1 - a) * 16)

      const drawFloatIsland = (ox, oy, rw, topH, botH, baseC) => {
        for (let dx = -rw; dx <= rw; dx++) {
          const nx = dx / rw
          const crag = 0.78 + 0.22 * Math.sin(dx * 0.36 + ox)
          const tH = Math.round((1 - nx * nx) * topH * crag)
          const bH = Math.round(Math.pow(1 - Math.abs(nx), 1.38) * botH * crag)
          for (let y = oy - tH; y <= oy + bH; y++) {
            const b = BAYER8[((ox + dx) & 7) + ((y & 7) << 3)]
            const lit = dx < 0 ? 0.68 : -0.32
            const v = baseC + lit + ((oy - y) / Math.max(1, topH + botH)) * 1.4 + b
            ctx.fillStyle = col(Math.max(0, Math.min(4, Math.floor(v + 0.5))))
            ctx.fillRect(ox + dx, y, 1, 1)
          }
        }
      }
      drawFloatIsland(cx - 54, cy + 16, 20, 12, 24, 1.55)
      drawFloatIsland(cx + 56, cy + 10, 22, 13, 28, 1.55)
      drawFloatIsland(cx, cy, 38, 22, 46, 1.05)

      ctx.fillStyle = col(0)
      for (const tx of [-19, -13, 14, 20]) {
        const nx = tx / 38
        const crag = 0.78 + 0.22 * Math.sin(tx * 0.36 + cx)
        const topY = cy - Math.round((1 - nx * nx) * 22 * crag)
        ctx.fillRect(cx + tx, topY - 4, 1, 5)
        ctx.fillRect(cx + tx - 2, topY - 2, 5, 2)
        ctx.fillRect(cx + tx - 1, topY - 4, 3, 2)
      }
      for (let x = cx - 44; x <= cx + 44; x++) {
        const sag = Math.round(Math.sin(((x - (cx - 44)) / 88) * Math.PI) * 6)
        ctx.fillRect(x, cy - 5 + sag, 1, 1)
      }
      for (let y = cy - 2; y < HORIZON - 1; y++) {
        if (((y - Math.floor(t * 25)) & 3) !== 0) {
          ctx.fillStyle = col(5, a * 0.72)
          ctx.fillRect(cx + 11, y, 1, 1)
          if (y < cy + 80) ctx.fillRect(cx - 13, y + 7, 1, 1)
        }
      }

      const py = cy - 21
      ctx.fillStyle = col(0)
      ctx.fillRect(cx - 14, py - 6, 28, 7)
      ctx.fillRect(cx - 19, py - 7, 38, 2)
      ctx.fillRect(cx - 21, py - 8, 4, 1)
      ctx.fillRect(cx + 17, py - 8, 4, 1)
      ctx.fillRect(cx - 9, py - 13, 18, 6)
      ctx.fillRect(cx - 13, py - 14, 26, 2)
      ctx.fillRect(cx - 5, py - 18, 10, 4)
      ctx.fillRect(cx - 1, py - 23, 2, 5)
      ctx.fillStyle = col(1)
      ctx.fillRect(cx - 12, py - 5, 24, 5)
      ctx.fillRect(cx - 7, py - 12, 14, 4)
      ctx.fillStyle = '#fff0bc'
      for (let wx = -9; wx <= 7; wx += 4) ctx.fillRect(cx + wx, py - 4, 2, 2)
      ctx.fillRect(cx - 3, py - 11, 2, 2)
      ctx.fillRect(cx + 2, py - 11, 2, 2)

      const g = gCtx.createRadialGradient(cx, py - 8, 1, cx, py - 8, 13)
      g.addColorStop(0, `rgba(255, 224, 145, ${(a * 0.48).toFixed(2)})`)
      g.addColorStop(1, 'rgba(255, 185, 85, 0)')
      gCtx.fillStyle = g
      gCtx.fillRect(cx - 13, py - 21, 26, 26)
    } else if (event.type === 'dragon') {
      // 雷海浮蛟：无垠雷空下盘旋俯冲的巨龙剪影
      const baseX = Math.round(W * 0.62)
      const baseY = Math.round(HORIZON * 0.50)
      const len = isLandscape ? 190 : 152
      for (let i = 0; i <= 115; i++) {
        const k = i / 115
        const sx = Math.round(baseX - len * 0.45 + k * len)
        const sy = Math.round(baseY + Math.sin(k * 8.2 - t * 2.4) * (isLandscape ? 18 : 24) + k * 14)
        const rad = Math.max(1, Math.round((1 - Math.abs(k - 0.3) * 0.92) * 5.8))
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
      const hx = Math.round(baseX - len * 0.45 - 2)
      const hy = Math.round(baseY + Math.sin(-t * 2.4) * (isLandscape ? 18 : 24))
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

  function render(t, pal, worldX, event) {
    const sunX = pal.sunPos[0] * W
    const sunY = (0.24 + pal.sunPos[1] * 0.52) * HORIZON
    const sunR = pal.sunSize * (isLandscape ? 0.95 : 1.12)
    const flashBoost = Weather.state.flash * 1.65

    computeSparseIslands(worldX * 0.14)

    // 疏朗平底积云（留出大片苍穹虚无）
    cloudLum.fill(-9)
    for (const cl of CLOUDS) {
      const cx0 = (((cl.x - worldX * 0.018 - t * cl.speed) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN - 48
      if (cx0 < -56 || cx0 > W + 56) continue
      const cy = Math.round(cl.v * HORIZON)
      const x0 = Math.max(0, Math.floor(cx0 - cl.w))
      const x1 = Math.min(W - 1, Math.ceil(cx0 + cl.w))
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx0) / cl.w
        const env = Math.pow(Math.max(0, 1 - nx * nx), 0.72)
        const p1 = Math.max(0, 1 - Math.pow((nx + 0.36) / 0.52, 2))
        const p2 = Math.max(0, 1 - Math.pow((nx - 0.04) / 0.56, 2)) * 1.15
        const p3 = Math.max(0, 1 - Math.pow((nx - 0.42) / 0.48, 2)) * 0.92
        const puff = Math.max(p1, p2, p3) + 0.09 * (noise1(x * 0.16 + cl.seed) - 0.5)
        const topY = Math.max(12, Math.floor(cy - env * cl.h * puff * 1.12))
        const botY = Math.min(HORIZON - 26, Math.ceil(cy + env * 2.6 + (noise1(x * 0.12 + cl.seed) - 0.5) * 1.4))
        const span = Math.max(3, botY - topY)
        for (let y = topY; y <= botY; y++) {
          const topRatio = (botY - y) / span
          const val = pal.storm > 0.4
            ? 0.88 + topRatio * 1.18
            : 2.65 + Math.pow(topRatio, 0.85) * 1.95
          const pos = y * W + x
          if (val > cloudLum[pos]) cloudLum[pos] = val
        }
      }
    }

    // 1. 辽阔苍穹（8x8 Bayer 抖动）+ 天水交界雾霭 + 极稀疏极淡远岛
    for (let y = 0; y < HORIZON; y++) {
      const yf = y / HORIZON
      // 海天一色渐变：高空深邃孤寂，越近地平线越泛起辽阔水雾霞光
      const skyGrad = 0.18 + Math.pow(yf, 1.75) * 2.95 - pal.storm * 0.88
      const horizonGlow = Math.pow(yf, 5.2) * (1.15 - pal.storm * 0.55 + pal.mist * 0.55)
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) << 2
        const dx = x - sunX
        const dy = y - sunY
        const dist = Math.hypot(dx, dy)

        let lum = skyGrad + horizonGlow + Math.exp(-dist / (sunR * 2.6 + 12)) * (2.35 - pal.storm * 1.05)
        if (pal.stars > 0.4) {
          const mw = Math.abs(x * 0.65 + y * 0.58 - (W * 0.45 + HORIZON * 0.35) + Math.sin(y * 0.03) * 16)
          if (mw < 32) lum += (1 - mw / 32) * 0.78 * pal.stars
        }

        const cVal = cloudLum[y * W + x]
        if (cVal > -5) lum = Math.max(lum * 0.52 + cVal * 0.48, cVal)

        if (dist < sunR) {
          let body = 5
          if (pal.isMoon > 0.5) {
            const c1 = Math.hypot(dx - 3.8, dy + 2.4) < 3.6
            const c2 = Math.hypot(dx + 4.4, dy - 2.8) < 2.6
            const c3 = Math.hypot(dx - 0.6, dy + 5.6) < 1.9
            if (c1 || c2 || c3) body = 3
          }
          setPx(idx, pal.c[body])
          continue
        }

        // 极稀疏、极淡的空气透视远岛（几乎融进天水雾色里，只比海天线略暗 0.8 阶，绝不贴脸！）
        const ih = islandH[x]
        if (ih > 1.2 && y >= HORIZON - ih) {
          const dFrac = (y - (HORIZON - ih)) / Math.max(1, ih)
          const islandLum = Math.max(0.95, lum - 1.15 + dFrac * 0.48)
          setPx(idx, ditherColor(x, y, islandLum + flashBoost * 0.4, pal.c))
          continue
        }

        setPx(idx, ditherColor(x, y, lum + flashBoost, pal.c))
      }
    }

    // 2. 笔直海平线以下设为透明 alpha=0，仅让中景船体下半截与浪花以 alpha=1 精准盖在 WebGL 立体海面之上！
    for (let y = HORIZON; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) << 2
        buf[idx] = 0
        buf[idx + 1] = 0
        buf[idx + 2] = 0
        buf[idx + 3] = 0
      }
    }
    sceneCtx.putImageData(imgData, 0, 0)

    // 3. 自发光层：天体柔和核心
    glowCtx.clearRect(0, 0, W, H)
    const sg = glowCtx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.4)
    const sc = pal.c[5]
    sg.addColorStop(0, `rgba(${sc[0] | 0},${sc[1] | 0},${sc[2] | 0},${(0.58 - pal.storm * 0.34).toFixed(2)})`)
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    glowCtx.fillStyle = sg
    glowCtx.fillRect(sunX - sunR * 2.6, sunY - sunR * 2.6, sunR * 5.2, sunR * 5.2)

    // 4. 闪烁星辰
    if (pal.stars > 0.05) {
      const sCol = pal.c[5]
      for (const st of stars) {
        const tw = 0.45 + 0.55 * Math.sin(t * 2.1 + st.phase)
        if (tw * pal.stars < 0.28) continue
        const sx = (st.u * W) | 0
        const sy = (st.v * HORIZON) | 0
        if (sy >= HORIZON - islandH[sx] - 2) continue
        sceneCtx.fillStyle = `rgba(${sCol[0] | 0},${sCol[1] | 0},${sCol[2] | 0},${(tw * pal.stars).toFixed(2)})`
        sceneCtx.fillRect(sx, sy, 1, 1)
        if (st.big && tw > 0.72) {
          sceneCtx.fillRect(sx - 1, sy, 3, 1)
          sceneCtx.fillRect(sx, sy - 1, 1, 3)
        }
      }
    }

    // 5. 奇观事件（浮现于远海天际）
    drawWonder(sceneCtx, glowCtx, event, t, pal)

    // 6. 极稀疏三两孤雁/海鸥（衬托天地空旷）
    if (pal.storm < 0.35 && pal.stars < 0.65) {
      sceneCtx.fillStyle = `rgb(${pal.c[0][0] | 0},${pal.c[0][1] | 0},${pal.c[0][2] | 0})`
      for (const b of birds) {
        const bx = (((b.x - worldX * 0.10 + t * b.speed) % (W + 60)) + (W + 60)) % (W + 60) - 30
        const by = Math.round(b.v * HORIZON + Math.sin(t * 1.3 + b.phase) * 4)
        const up = Math.sin(t * 7.0 + b.phase) > 0 ? -1 : 1
        sceneCtx.fillRect(bx | 0, by, 1, 1)
        sceneCtx.fillRect((bx - 2) | 0, by + up, 2, 1)
        sceneCtx.fillRect((bx + 1) | 0, by + up, 2, 1)
      }
    }

    // 7. 孤舟主角：绘制在中景航道 BOAT_WATER_Y（位于笔直地平线前方 12~18px，纵深立现！）
    Boat.draw(sceneCtx, glowCtx, t, pal, BOAT_WATER_Y)

    // 8. 闪电、斜雨与透视雨滴涟漪
    Weather.drawSkyEffects(sceneCtx, glowCtx, pal, W, H, HORIZON)
  }

  return {
    get W() { return W },
    get H() { return H },
    get HORIZON() { return HORIZON },
    get BOAT_WATER_Y() { return BOAT_WATER_Y },
    get isLandscape() { return isLandscape },
    sceneCv,
    glowCv,
    setOrientation,
    render,
  }
})()
