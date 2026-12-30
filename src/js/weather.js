// 自适应竖屏(320x620)与横屏(580x280)的实时天气物理：中景托船波浪、高空分叉闪电、斜向雨丝与雨滴水面涟漪
const Weather = (() => {
  const RAIN_COUNT = 180
  const RIPPLE_COUNT = 22

  const drops = Array.from({ length: RAIN_COUNT }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 0.36 + Math.random() * 0.24,
    len: 5 + Math.random() * 7,
  }))

  const ripples = Array.from({ length: RIPPLE_COUNT }, () => ({
    x: Math.random(),
    y: Math.random(),
    age: Math.random() * 2,
    maxAge: 0.72 + Math.random() * 0.65,
  }))

  const bolts = []
  const state = { flash: 0, thunderCooldown: 2.0, gust: 0 }

  // 中景船身所在海浪层的波高（仅用于船体起伏与中景实体浪线；远处海天交界线保持笔直水平！）
  function waveHeight(worldX, t, amp) {
    const w1 = Math.sin(worldX * 0.032 - t * 2.0) * 0.56
    const w2 = Math.sin(worldX * 0.068 - t * 3.1 + 1.4) * 0.28
    const w3 = Math.sin(worldX * 0.145 + t * 2.4 + 0.6) * 0.16
    return (w1 + w2 + w3) * amp
  }

  function spawnBolt(w = 320, horizonY = 440) {
    const startX = w * (0.22 + Math.random() * 0.58)
    const segs = []
    let x = startX
    let y = 0
    while (y < horizonY - 2) {
      const nx = x + (Math.random() - 0.52) * 18
      const ny = Math.min(horizonY, y + 12 + Math.random() * 16)
      segs.push([x, y, nx, ny, 1])
      if (Math.random() < 0.36 && y > horizonY * 0.12 && y < horizonY * 0.82) {
        let bx = nx
        let by = ny
        const dir = Math.random() < 0.5 ? -1 : 1
        for (let k = 0; k < 3; k++) {
          const nbx = bx + dir * (6 + Math.random() * 10)
          const nby = by + 9 + Math.random() * 12
          segs.push([bx, by, nbx, nby, 0.5])
          bx = nbx
          by = nby
        }
      }
      x = nx
      y = ny
    }
    bolts.push({ segs, life: 0.28, maxLife: 0.28 })
    state.flash = 1.0
  }

  function update(dt, t, pal, shipVel, w, horizonY) {
    state.gust = 0.5 + 0.5 * Math.sin(t * 0.65) + 0.25 * Math.sin(t * 1.9)
    state.flash = Math.max(0, state.flash - dt * 4.0)

    if (pal.storm > 0.45) {
      state.thunderCooldown -= dt
      if (state.thunderCooldown <= 0) {
        spawnBolt(w, horizonY)
        state.thunderCooldown = 2.4 + Math.random() * 3.4
      }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].life -= dt
      if (bolts[i].life <= 0) bolts.splice(i, 1)
    }

    if (pal.rain > 0.04) {
      const windNorm = -(0.14 + pal.storm * 0.22 + shipVel * 0.0014)
      for (const d of drops) {
        d.x += windNorm * dt
        d.y += d.speed * (0.8 + pal.storm * 0.55) * dt
        if (d.y > 1.05 || d.x < -0.1) {
          d.x = Math.random() * 1.2 - 0.05
          d.y = -Math.random() * 0.12
        }
      }
      for (const r of ripples) {
        r.age += dt
        r.x -= shipVel * 0.0009 * dt
        if (r.age >= r.maxAge || r.x < 0 || r.x > 1) {
          r.x = Math.random()
          r.y = Math.random()
          r.age = 0
          r.maxAge = 0.65 + Math.random() * 0.55
        }
      }
    }
  }

  function drawSkyEffects(ctx, glowCtx, pal, w, h, horizonY) {
    for (const b of bolts) {
      const alpha = Math.min(1, (b.life / b.maxLife) * 1.45)
      for (const [x1, y1, x2, y2, lw] of b.segs) {
        ctx.strokeStyle = `rgba(242, 250, 255, ${(alpha * lw).toFixed(2)})`
        ctx.lineWidth = lw > 0.8 ? 1.5 : 1
        ctx.beginPath()
        ctx.moveTo(Math.round(x1), Math.round(y1))
        ctx.lineTo(Math.round(x2), Math.round(y2))
        ctx.stroke()

        glowCtx.strokeStyle = `rgba(170, 215, 255, ${(alpha * lw * 0.78).toFixed(2)})`
        glowCtx.lineWidth = lw > 0.8 ? 3.2 : 1.4
        glowCtx.beginPath()
        glowCtx.moveTo(x1, y1)
        glowCtx.lineTo(x2, y2)
        glowCtx.stroke()
      }
    }

    if (pal.rain > 0.06) {
      const cHi = pal.c[5]
      const count = Math.floor(RAIN_COUNT * pal.rain)
      ctx.strokeStyle = `rgba(${cHi[0] | 0},${cHi[1] | 0},${cHi[2] | 0},${(0.22 + pal.storm * 0.28).toFixed(2)})`
      ctx.lineWidth = 1
      ctx.beginPath()
      const tilt = 0.26 + pal.storm * 0.28
      for (let i = 0; i < count; i++) {
        const d = drops[i]
        const x0 = (d.x * w) | 0
        const y0 = (d.y * (horizonY + 26)) | 0
        ctx.moveTo(x0, y0)
        ctx.lineTo((x0 - d.len * tilt) | 0, (y0 + d.len) | 0)
      }
      ctx.stroke()

      const rCount = Math.floor(RIPPLE_COUNT * pal.rain)
      const seaH = Math.max(20, h - horizonY - 22)
      for (let i = 0; i < rCount; i++) {
        const r = ripples[i]
        const k = r.age / r.maxAge
        const persp = 0.35 + r.y * 0.85
        const rx = Math.round((2 + k * 8) * persp)
        const ry = Math.max(1, Math.round(rx * 0.24))
        ctx.strokeStyle = `rgba(${cHi[0] | 0},${cHi[1] | 0},${cHi[2] | 0},${((1 - k) * 0.42).toFixed(2)})`
        ctx.beginPath()
        ctx.ellipse((r.x * w) | 0, Math.round(horizonY + 6 + r.y * seaH), rx, ry, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }

  return { state, waveHeight, update, drawSkyEffects, spawnBolt }
})()
