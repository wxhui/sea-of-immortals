// 480x270 精细像素级单桅古风小渔舟：
// 修长优雅的翘首木舟、清晰的船首负剑斗笠寻仙人（独立剪影留白呼吸感）、
// 竹编雕窗乌篷、竹肋补丁软帆与悬链索具、船首暖橙长明提灯、船尾朱红灯笼
const Boat = (() => {
  const keys = Object.create(null)
  const splashes = Array.from({ length: 28 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0 }))

  const state = {
    worldX: 0,
    vx: 19,
    facing: 1,
    sailOpen: 0.84,
    anchored: false,
    autoCruise: true,
    screenX: 158,
    waveOffsetY: 0,
    pitch: 0,
    lanternSwing: 0,
    touchSteer: 0, // 移动端按住屏幕左侧(-1)或右侧(+1)驾舟
  }

  function setTouchSteer(dir) {
    state.touchSteer = dir
    if (dir !== 0) {
      state.anchored = false
      state.autoCruise = false
    }
  }

  function setKey(code, down) {
    keys[code] = down
    if (down && (code === 'KeyA' || code === 'KeyD' || code === 'ArrowLeft' || code === 'ArrowRight')) {
      state.anchored = false
      state.autoCruise = false
    }
  }

  function update(dt, t, pal, worldW, boatWaterY, cinematicBlend) {
    let thrust = state.touchSteer
    if (keys.KeyD || keys.ArrowRight) thrust += 1
    if (keys.KeyA || keys.ArrowLeft) thrust -= 1
    thrust = Math.max(-1, Math.min(1, thrust))

    if (state.anchored) thrust = 0
    else if (thrust === 0 && state.autoCruise) thrust = 0.50 * state.facing

    const maxSpd = 36 + pal.storm * 10
    const targetVx = state.anchored ? 0 : thrust * maxSpd
    state.vx += (targetVx - state.vx) * (1 - Math.exp(-dt * 2.3))
    if (Math.abs(state.vx) > 2.0) state.facing = state.vx >= 0 ? 1 : -1
    state.worldX += state.vx * dt

    const targetSail = state.anchored ? 0.16 : Math.min(1, 0.44 + Math.abs(state.vx) / 40)
    state.sailOpen += (targetSail - state.sailOpen) * (1 - Math.exp(-dt * 3.0))

    // 静默近景船居黄金中心(0.49*W)，事件宽广留白退至左下三分位(0.28*W)衬托远海奇观
    const targetX = worldW * (0.49 * (1 - cinematicBlend) + 0.28 * cinematicBlend)
    state.screenX += (targetX - state.screenX) * (1 - Math.exp(-dt * 2.0))

    const bowY = Weather.waveHeight(state.worldX + 30 * state.facing, t, pal.waveAmp)
    const sternY = Weather.waveHeight(state.worldX - 30 * state.facing, t, pal.waveAmp)
    state.waveOffsetY = (bowY + sternY) * 0.5
    const targetPitch = Math.atan2(bowY - sternY, 64) * state.facing
    state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-dt * 6.0))
    state.lanternSwing = Math.sin(t * 2.7 + state.pitch * 4.5) * (0.16 + pal.storm * 0.22)

    const spd = Math.abs(state.vx)
    if (spd > 4 || pal.storm > 0.25) {
      for (const s of splashes) {
        if (s.life <= 0 && Math.random() < 0.24 + spd * 0.01 + pal.storm * 0.18) {
          s.x = state.screenX + state.facing * 40 + (Math.random() - 0.5) * 5
          s.y = boatWaterY + state.waveOffsetY + 2
          s.vx = -state.facing * (12 + Math.random() * 20)
          s.vy = -(9 + Math.random() * 14 + pal.storm * 7)
          s.life = 0.45 + Math.random() * 0.35
          break
        }
      }
    }
    for (const s of splashes) {
      if (s.life > 0) {
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.vy += 40 * dt
        s.life -= dt
      }
    }
  }

  function px(ctx, x, y, w, h, col) {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  function rope(ctx, x0, y0, x1, y1, sag, col) {
    ctx.fillStyle = col
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) | 0
    for (let i = 0; i <= steps; i++) {
      const k = i / steps
      const x = x0 + (x1 - x0) * k
      const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
  }

  function mixCol(base, tint, amt) {
    const r = Math.min(255, Math.max(0, (base[0] * (1 - amt) + tint[0] * amt) | 0))
    const g = Math.min(255, Math.max(0, (base[1] * (1 - amt) + tint[1] * amt) | 0))
    const b = Math.min(255, Math.max(0, (base[2] * (1 - amt) + tint[2] * amt) | 0))
    return `rgb(${r},${g},${b})`
  }

  function draw(ctx, glowCtx, t, pal, boatWaterY) {
    const bx = Math.round(state.screenX)
    const by = Math.round(boatWaterY + state.waveOffsetY)

    const ink = mixCol(pal.c[0], [7, 9, 13], 0.6)
    const woodDark = mixCol(pal.c[1], [44, 28, 20], 0.62)
    const woodMid = mixCol(pal.c[2], [94, 60, 38], 0.56)
    const woodHi = mixCol(pal.c[4], [168, 122, 78], 0.46)
    const hullRed = mixCol(pal.c[2], [118, 44, 36], 0.58)
    const sailDark = mixCol(pal.c[2], [114, 106, 94], 0.50)
    const sailMid = mixCol(pal.c[4], [202, 190, 166], 0.54)
    const sailHi = mixCol(pal.c[5], [246, 238, 212], 0.56)
    const patchCol = mixCol(pal.c[3], [158, 132, 98], 0.52)
    const robeDark = mixCol(pal.c[0], [26, 38, 48], 0.62)
    const robeMid = mixCol(pal.c[1], [54, 80, 96], 0.55)
    const lit = pal.lantern > 0.35

    ctx.save()
    ctx.translate(bx, by)
    ctx.scale(state.facing, 1)
    ctx.rotate(state.pitch)

    // 1. 单竹桅杆与精细悬链缆绳（移至船身略偏后 -4，为船首留出宽敞的负剑修士展示甲板！）
    const mastX = -4
    const mastTopY = -66
    rope(ctx, mastX + 1, mastTopY + 3, 38, -11, 2.0, ink)
    rope(ctx, mastX, mastTopY + 5, -36, -10, 3.0, ink)
    rope(ctx, -35, -24, mastX - 1, -18, 3.6, ink) // 船尾挂灯细索
    px(ctx, mastX - 1, mastTopY, 3, 64, ink)
    px(ctx, mastX, mastTopY + 1, 1, 60, woodMid)
    for (let y = mastTopY + 8; y < -12; y += 10) px(ctx, mastX, y, 2, 1, woodHi)

    // 桅顶招风朱红长飘带
    const w1 = Math.round(Math.sin(t * 5.6) * 1.8)
    const w2 = Math.round(Math.sin(t * 5.6 - 1.3) * 2.5)
    px(ctx, mastX - 1, mastTopY - 2, 2, 3, ink)
    px(ctx, mastX - 6, mastTopY - 1, 5, 1, '#c84238')
    px(ctx, mastX - 11, mastTopY - 1 + w1, 5, 1, '#a9342c')
    px(ctx, mastX - 15, mastTopY - 1 + w2, 4, 1, '#842622')

    // 2. 古风单面竹肋补丁软帆（优美微弧收口，绝不压住船首人物剪影！）
    const billow = Math.round(state.sailOpen * 16 + Math.sin(t * 2.8) * 1.4)
    const sailH = Math.round(18 + state.sailOpen * 29)
    const sailTop = mastTopY + 4
    px(ctx, mastX - 10, sailTop - 1, 20 + Math.round(billow * 0.5), 2, ink)
    px(ctx, mastX - 9, sailTop - 1, 18 + Math.round(billow * 0.5), 1, woodHi)

    for (let row = 0; row < sailH; row++) {
      const f = row / Math.max(1, sailH - 1)
      const belly = Math.sin(f * Math.PI) * billow * 0.58
      const lx = mastX - Math.round(7 + f * 10 - belly * 0.12)
      const rx = mastX + Math.round(7 + billow * 0.42 + belly + f * 2.5)
      const w = Math.max(5, rx - lx)
      const y = sailTop + 1 + row
      px(ctx, lx - 1, y, 1, 1, ink)
      px(ctx, rx, y, 1, 1, ink)
      const isBatten = row > 3 && row % 8 === 0
      px(ctx, lx, y, w, 1, isBatten ? woodDark : sailMid)
      px(ctx, lx, y, Math.max(2, (w * 0.25) | 0), 1, isBatten ? ink : sailDark)
      if (!isBatten) {
        const hiW = Math.max(2, (w * 0.22) | 0)
        px(ctx, rx - hiW, y, hiW, 1, sailHi)
      }
      // 补丁细节与缝线
      if (!isBatten && row >= 10 && row <= 16 && w > 14) px(ctx, lx + 6, y, 6, 1, patchCol)
      if (!isBatten && row >= 25 && row <= 30 && w > 18) px(ctx, rx - 11, y, 5, 1, patchCol)
    }
    const sailBot = sailTop + 1 + sailH
    px(ctx, mastX - 17, sailBot, 27 + Math.round(billow * 0.58), 2, ink)
    rope(ctx, mastX - 16, sailBot + 1, -26, -7, 2.0, ink)
    rope(ctx, mastX + 9 + Math.round(billow * 0.55), sailBot + 1, 16, -7, 1.8, ink)

    // 3. 船尾竹编雕花乌篷船舱（带精致格栅暖窗与屋脊翘角）
    px(ctx, -29, -18, 22, 12, ink)
    px(ctx, -28, -17, 20, 10, woodDark)
    px(ctx, -28, -19, 20, 2, ink)
    px(ctx, -26, -18, 16, 1, woodHi)
    for (let x = -26; x <= -10; x += 4) px(ctx, x, -17, 1, 9, ink)
    // 双格暖窗
    px(ctx, -24, -14, 10, 5, ink)
    px(ctx, -23, -13, 3, 3, lit ? '#ffbe6b' : mixCol(pal.c[3], [140, 162, 168], 0.4))
    px(ctx, -18, -13, 3, 3, lit ? '#ffbe6b' : mixCol(pal.c[3], [140, 162, 168], 0.4))

    // 4. 船首负剑斗笠寻仙修士（立于开阔前甲板 x=+18，轮廓锐利分明，绝不和船帆黏连！）
    const sx = 18
    const fl = Math.round(Math.sin(t * 4.5) * 1.5)
    // 斜背青锋长剑（剑穗微飘）
    px(ctx, sx - 6, -24, 2, 1, '#dffbf0')
    px(ctx, sx - 4, -23, 2, 2, woodHi)
    px(ctx, sx + 4, -13, 3, 4, ink)
    px(ctx, sx - 8 - Math.max(0, fl), -23, 2, 1, '#c8483c') // 剑穗
    // 人物头颈、宽肩与修长道袍（带衣摆向后飘扬）
    px(ctx, sx - 1, -21, 4, 4, ink) // 斗笠下侧脸剪影
    px(ctx, sx + 1, -20, 1, 2, lit ? '#f2ba7a' : woodHi) // 提灯照亮的脸颊微光
    px(ctx, sx - 3, -18, 7, 12, ink)
    px(ctx, sx - 2, -17, 5, 10, robeMid)
    px(ctx, sx + 1, -17, 2, 9, lit ? '#eab068' : robeMid) // 前襟受暖橙提灯照亮！
    px(ctx, sx - 5 - Math.max(0, fl), -13, 3, 5, robeDark) // 迎风翻飞的宽袖与下摆
    px(ctx, sx - 7 - Math.max(0, fl), -10, 3, 3, ink)
    // 宽檐尖顶竹斗笠（一眼认出东方剑修/寻仙人！）
    px(ctx, sx - 6, -22, 14, 2, ink)
    px(ctx, sx - 5, -22, 12, 1, woodHi)
    px(ctx, sx - 3, -24, 8, 2, woodMid)
    px(ctx, sx - 1, -25, 4, 1, woodHi)

    // 5. 修长优雅的古风翘首渔舟船体（82px 长，弧形龙骨、木板铆缝、朱红漆带、船舷护栏、防撞黑胎）
    px(ctx, 11, -11, 20, 1, ink)
    for (let x = 13; x <= 29; x += 5) px(ctx, x, -10, 1, 4, ink)
    for (let row = 0; row < 12; row++) {
      const y = -6 + row
      const insetL = row < 3 ? (2 - row) * 2 : Math.max(0, (row - 5) * 2.5)
      const insetR = row < 3 ? (2 - row) * 2 : Math.max(0, (row - 4) * 3.2)
      const lx = Math.round(-38 + insetL)
      const rx = Math.round(42 - insetR)
      const w = Math.max(8, rx - lx)
      px(ctx, lx - 1, y, w + 2, 1, ink)
      let col = woodMid
      if (row === 0) col = woodHi
      else if (row === 3 || row === 4) col = hullRed
      else if (row >= 8) col = woodDark
      px(ctx, lx, y, w, 1, col)
    }
    for (let x = -30; x <= 30; x += 9) px(ctx, x, -5, 1, 9, ink)
    // 船舷防撞黑橡胶/草绳圈（致敬视频1精致海事质感）
    for (let i = 0; i < 3; i++) {
      px(ctx, 20 + i * 5, -1, 4, 3, ink)
      px(ctx, 21 + i * 5, 0, 2, 1, woodDark)
    }
    // 翘起船首木柱与船尾长舵桨
    px(ctx, 39, -13, 4, 8, ink)
    px(ctx, 40, -12, 2, 6, woodHi)
    px(ctx, -41, -11, 4, 6, ink)
    px(ctx, -40, -10, 2, 4, woodMid)
    px(ctx, -46, -3, 9, 3, ink)
    px(ctx, -45, -2, 7, 1, woodMid)

    // 6. 船首悬臂吊杆 + 暖橙长明提灯（电影暖光核心）
    px(ctx, 29, -23, 2, 17, ink)
    px(ctx, 29, -23, 11, 2, ink)
    px(ctx, 30, -22, 9, 1, woodMid)
    const swingPx = Math.round(state.lanternSwing * 4.5)
    const lx = 39 + swingPx
    const ly = -18
    rope(ctx, 39, -21, lx, ly - 1, 0, ink)
    px(ctx, lx - 2, ly - 1, 5, 6, ink)
    px(ctx, lx - 1, ly, 3, 4, '#ffa23e')
    px(ctx, lx, ly + 1, 1, 2, '#fff9db')
    if (lit) {
      px(ctx, 27, -6, 12, 1, '#f4ae5c')
      px(ctx, 31, -5, 7, 1, '#cf7e36')
    }

    // 7. 船尾朱红纸灯笼 & 缆绳冷白小作业灯
    px(ctx, -36, -26, 2, 18, ink)
    px(ctx, -37, -24, 4, 5, ink)
    px(ctx, -36, -23, 2, 3, '#d6332e')
    px(ctx, -36, -22, 1, 1, '#ff9d88')
    px(ctx, -20, -20, 2, 2, '#eaf8ff')

    ctx.restore()

    // 精细克制的自发光遮罩（紧致不糊船体，柔滑泛出电影级空气光晕）
    const flicker = 0.89 + 0.11 * Math.sin(t * 13.4) + 0.05 * Math.sin(t * 21.7)
    const glowAmt = pal.lantern * flicker
    if (glowAmt > 0.05) {
      const cosP = Math.cos(state.pitch)
      const sinP = Math.sin(state.pitch)
      const toW = (ox, oy) => [
        bx + (ox * cosP - oy * sinP) * state.facing,
        by + (ox * sinP + oy * cosP),
      ]
      const addGlow = (ox, oy, rad, r, g, b, mult) => {
        const [gx, gy] = toW(ox, oy)
        const a = Math.min(1, glowAmt * mult)
        const grad = glowCtx.createRadialGradient(gx, gy, 0.5, gx, gy, rad)
        grad.addColorStop(0, `rgba(${r},${g},${b},${a.toFixed(2)})`)
        grad.addColorStop(0.32, `rgba(${r},${(g * 0.62) | 0},${(b * 0.30) | 0},${(a * 0.52).toFixed(2)})`)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        glowCtx.fillStyle = grad
        glowCtx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2)
      }
      addGlow(39 + swingPx, -16, 17, 255, 226, 152, 0.95) // 船首长明提灯
      addGlow(-35, -22, 13, 255, 74, 66, 0.88) // 船尾猩红灯笼
      addGlow(-20, -12, 8, 255, 196, 112, 0.45) // 船舱暖窗
      addGlow(-19, -19, 9, 210, 244, 255, 0.58) // 绳索冷白灯
    }

    // 船首破浪像素水花与紧贴吃水线的单像素白沫亮边
    const foam = `rgb(${pal.c[5][0] | 0},${pal.c[5][1] | 0},${pal.c[5][2] | 0})`
    for (const s of splashes) {
      if (s.life > 0) px(ctx, s.x, s.y, 1, 1, foam)
    }
    const lineW = Math.round(58 + Math.abs(state.vx) * 0.45)
    px(ctx, bx - lineW * 0.5, by + 5, lineW, 1, foam)
    px(ctx, bx - lineW * 0.34, by + 6, lineW * 0.68, 1, `rgba(${pal.c[4][0] | 0},${pal.c[4][1] | 0},${pal.c[4][2] | 0},0.6)`)
  }

  return { state, setKey, setTouchSteer, update, draw }
})()
