// 沧溟寻仙 · 纯点按实景垂钓与「大货大力收竿」像素爆浪动画层
const FishFX = (() => {
  const S = {
    phase: 'idle', // 'idle' | 'cast' | 'big' | 'pop'
    t: 0,
    dur: 0,
    drops: [],
    ripples: [],
  }

  function triggerShake() {
    const st = document.getElementById('stage')
    if (!st) return
    st.classList.remove('shake')
    void st.offsetWidth
    st.classList.add('shake')
  }

  function splash(x, y, count, gold) {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.70)
      const spd = (gold ? 85 : 48) + Math.random() * (gold ? 95 : 50)
      S.drops.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        col: gold && i % 2 === 0 ? '#f6d57a' : '#e6f5fb',
        size: gold && i % 3 === 0 ? 4 : 2,
        life: 0.45 + Math.random() * 0.25,
      })
    }
    S.ripples.push({ x, y, r: 4, maxR: gold ? 38 : 22, col: gold ? '#f6d57a' : '#dff2f8', life: 0.55 })
  }

  function startCast(cv, horizonN) {
    S.phase = 'cast'
    S.t = 0
    S.dur = 0.95
    const sx = cv.width * (cv.width > cv.height ? 0.54 : 0.74)
    const sy = cv.height * horizonN + 6
    splash(sx, sy, 6, false)
  }

  function startBigPull(cv, horizonN) {
    S.phase = 'big'
    S.t = 0
    S.dur = 1.38
    const sx = cv.width * (cv.width > cv.height ? 0.54 : 0.74)
    const sy = cv.height * horizonN + 6
    splash(sx, sy, 14, true)
    triggerShake()
  }

  function startPop(cv, horizonN, isBig) {
    S.phase = 'pop'
    S.t = 0
    S.dur = 0.55
    const sx = cv.width * (cv.width > cv.height ? 0.54 : 0.74)
    const sy = cv.height * horizonN + 6
    splash(sx, sy, isBig ? 16 : 8, isBig)
  }

  function pxRect(ctx, x, y, w, h, col) {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.round(w / 2) * 2, Math.round(h / 2) * 2)
  }

  function step(ctx, cv, dt, horizonN) {
    if (S.phase === 'idle' && S.drops.length === 0 && S.ripples.length === 0) return
    const isLand = cv.width > cv.height
    const rodX = cv.width * (isLand ? 0.49 : 0.67)
    const rodY = cv.height * horizonN - 22
    const waterX = cv.width * (isLand ? 0.55 : 0.78)
    const waterY = cv.height * horizonN + 6

    if (S.phase !== 'idle') {
      S.t += dt
      if (S.phase === 'big') {
        const prog = Math.min(1, S.t / S.dur)
        // 每 0.32s 再炸一波白浪与轻微震感，表现「大力拉扯收竿」
        if (Math.floor((S.t - dt) / 0.32) < Math.floor(S.t / 0.32)) {
          splash(waterX, waterY, 9, true)
          triggerShake()
        }
        // 绘制剧烈绷紧抖动的鎏金像素灵丝弧线
        const jit = Math.sin(S.t * 48) * (4 - prog * 2)
        const hookY = waterY + (1 - prog) * (cv.height * 0.24)
        const hookX = waterX + jit
        for (let i = 0; i <= 16; i++) {
          const u = i / 16
          const lx = rodX + (hookX - rodX) * u + Math.sin(u * Math.PI) * (10 + jit * 0.8)
          const ly = rodY + (hookY - rodY) * u - Math.sin(u * Math.PI) * 14
          pxRect(ctx, lx, ly, 2, 2, u > 0.7 ? '#f6d57a' : '#fff4d2')
        }
        // 鱼钩处璀璨金光闪烁核
        pxRect(ctx, hookX - 4, hookY - 4, 8, 8, '#f6d57a')
        pxRect(ctx, hookX - 2, hookY - 2, 4, 4, '#ffffff')
        // 海面上方醒目像素风提示「大力收竿！」
        ctx.save()
        ctx.textAlign = 'center'
        ctx.font = '600 13px "Songti SC", "STSong", serif'
        ctx.lineWidth = 3
        ctx.strokeStyle = 'rgba(6, 12, 22, 0.9)'
        const ty = Math.round(waterY - 28 + Math.sin(S.t * 20) * 2)
        ctx.strokeText('大货上钩 · 大力收竿！', Math.round(cv.width * 0.52), ty)
        ctx.fillStyle = '#f6d57a'
        ctx.fillText('大货上钩 · 大力收竿！', Math.round(cv.width * 0.52), ty)
        ctx.restore()
      } else if (S.phase === 'pop') {
        // 起竿瞬间一道宝光弧线从水下跃入孤舟怀中
        const p = Math.min(1, S.t / S.dur)
        const ox = waterX + (rodX - 18 - waterX) * p
        const oy = waterY - Math.sin(p * Math.PI) * 56
        pxRect(ctx, ox - 4, oy - 4, 8, 8, '#f6d57a')
        pxRect(ctx, ox - 2, oy - 2, 4, 4, '#ffffff')
      }
      if (S.t >= S.dur) S.phase = 'idle'
    }

    // 像素涟漪圈
    for (let i = S.ripples.length - 1; i >= 0; i--) {
      const rp = S.ripples[i]
      rp.life -= dt
      if (rp.life <= 0) { S.ripples.splice(i, 1); continue }
      const p = 1 - rp.life / 0.55
      const rad = rp.r + (rp.maxR - rp.r) * p
      ctx.save()
      ctx.globalAlpha = 1 - p
      pxRect(ctx, rp.x - rad, rp.y, rad * 2, 2, rp.col)
      pxRect(ctx, rp.x - rad * 0.6, rp.y + 4, rad * 1.2, 2, rp.col)
      ctx.restore()
    }

    // 飞溅像素水珠
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const d = S.drops[i]
      d.life -= dt
      if (d.life <= 0) { S.drops.splice(i, 1); continue }
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.vy += 260 * dt
      pxRect(ctx, d.x, d.y, d.size, d.size, d.col)
    }
  }

  return { startCast, startBigPull, startPop, step, isBusy: () => S.phase === 'big' }
})()