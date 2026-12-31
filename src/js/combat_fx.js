// 沧溟寻仙 · 海上实景 10 秒极爽剑意斩妖除盗（远海雾影 + 弧形像素剑芒 + 锐利描边跳字）
const CombatFX = (() => {
  const cv = document.getElementById('fxCanvas')
  const ctx = cv.getContext('2d')
  const C = {
    active: false,
    enemy: null,
    playerHp: 100,
    playerMaxHp: 100,
    atkTimer: 0,
    parryWindow: 0,
    parryCooldown: 2.3,
    slashes: [],
    sparks: [],
    floats: [],
    hitFlash: 0,
    t: 0,
    onEnd: null,
  }

  function resize() {
    const stage = document.getElementById('stage')
    const w = Math.max(300, Math.round(stage.clientWidth))
    const h = Math.max(320, Math.round(stage.clientHeight))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
  }

  function syncHud() {
    const stage = document.getElementById('stage')
    const hud = document.getElementById('combatHud')
    const pBtn = document.getElementById('parryBtn')
    stage.classList.toggle('in-combat', C.active)
    if (!C.active || !C.enemy) {
      hud.classList.add('hidden')
      pBtn.classList.add('hidden')
      return
    }
    hud.classList.remove('hidden')
    document.getElementById('enemyName').textContent = C.enemy.name
    document.getElementById('playerHpFill').style.width = `${Math.max(0, (C.playerHp / C.playerMaxHp) * 100)}%`
    document.getElementById('enemyHpFill').style.width = `${Math.max(0, (C.enemy.hp / C.enemy.maxHp) * 100)}%`
    pBtn.classList.toggle('hidden', C.parryWindow <= 0)
  }

  function addFloat(text, x, y, color, big) {
    C.floats.push({ text, x, y, color, big: !!big, life: 0.95 })
  }

  function addSlash(fromPlayer, big) {
    C.slashes.push({ fromPlayer, big, life: big ? 0.44 : 0.28, max: big ? 0.44 : 0.28 })
  }

  function burstSparks(x, y, col, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5
      const spd = 28 + Math.random() * 68
      C.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 14, col, life: 0.36 + Math.random() * 0.16 })
    }
  }

  function pxRect(x, y, w, h, col) {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.round(w / 2) * 2, Math.round(h / 2) * 2)
  }

  function start(kind, onEnd) {
    if (C.active) return
    resize()
    const st = GameState.stats()
    C.active = true
    C.enemy = GameData.pickEnemy(GameState.S.realm, kind)
    C.playerMaxHp = st.hp
    C.playerHp = st.hp
    C.atkTimer = 0.42
    C.parryWindow = 0
    C.parryCooldown = 1.9
    C.slashes = []
    C.sparks = []
    C.floats = []
    C.hitFlash = 0
    C.t = 0
    C.onEnd = onEnd
    syncHud()
  }

  function finishCheck() {
    if (!C.active) return
    if (C.enemy.hp <= 0) {
      const reward = C.enemy
      C.active = false
      syncHud()
      if (C.onEnd) C.onEnd(true, reward)
    } else if (C.playerHp <= 0) {
      C.active = false
      syncHud()
      if (C.onEnd) C.onEnd(false, C.enemy)
    } else {
      syncHud()
    }
  }

  function enemyAnchor(horizonN) {
    // 横屏落于右前方海平线；竖屏落于右下方近海波涛中，绝不悬空、绝不与船首灯笼重叠
    const isLand = cv.width > cv.height
    return {
      x: Math.round(cv.width * (isLand ? 0.80 : 0.82)),
      y: Math.round(cv.height * (isLand ? (horizonN + 0.02) : (horizonN + 0.095))),
    }
  }

  function triggerParry() {
    if (!C.active || C.parryWindow <= 0 || !C.enemy) return
    const st = GameState.stats()
    const dmg = Math.round(st.atk * 2.5)
    C.enemy.hp -= dmg
    C.parryWindow = 0
    C.parryCooldown = 3.0
    C.hitFlash = 0.24
    const ep = enemyAnchor(0.7)
    addSlash(true, true)
    burstSparks(ep.x, ep.y - 16, '#f6d57a', 10)
    addFloat(`破招一剑 -${dmg}`, ep.x - 16, ep.y - 42, '#f6d57a', true)
    finishCheck()
  }

  // 远海细像素剪影（融入海雾色，不盖主角船）
  function drawDistantEnemy(ex, ey) {
    const bob = Math.round(Math.sin(C.t * 2.6) * 2)
    const y = ey + bob
    ctx.save()
    ctx.globalAlpha = C.hitFlash > 0 ? 0.92 : 0.72
    const body = C.hitFlash > 0 ? '#f6ecd6' : (C.enemy.kind === 'pirate' ? '#1c2838' : '#11303f')
    const accent = C.hitFlash > 0 ? '#ffffff' : (C.enemy.kind === 'pirate' ? '#9e332b' : '#d6a448')
    if (C.enemy.kind === 'pirate') {
      // 远景尖翘黑舟剪影（阶梯弧形船身 + 斜帆 + 细桅）
      pxRect(ex - 20, y - 4, 40, 4, body)
      pxRect(ex - 24, y - 6, 8, 2, body)
      pxRect(ex + 16, y - 8, 8, 4, body)
      pxRect(ex - 2, y - 28, 2, 24, body)
      pxRect(ex - 14, y - 24, 12, 14, accent)
      pxRect(ex - 12, y - 26, 8, 2, accent)
      pxRect(ex + 2, y - 20, 8, 10, '#2a384a')
      pxRect(ex - 26, y, 52, 2, 'rgba(242,232,213,0.32)')
    } else {
      // 远景破浪鱼妖：曲背脊鳍 + 灵眼微光 + 激浪白沫
      pxRect(ex - 16, y - 10, 30, 10, body)
      pxRect(ex - 10, y - 16, 18, 6, body)
      pxRect(ex - 4, y - 22, 6, 6, body)
      pxRect(ex + 12, y - 18, 6, 14, body)
      pxRect(ex - 10, y - 12, 4, 2, accent)
      pxRect(ex - 24, y, 48, 2, 'rgba(220,240,245,0.42)')
    }
    ctx.restore()
  }

  function step(dt, horizonN) {
    ctx.clearRect(0, 0, cv.width, cv.height)
    if (!C.active || !C.enemy) return
    C.t += dt
    const st = GameState.stats()
    const ep = enemyAnchor(horizonN)
    const px = Math.round(cv.width * (cv.width > cv.height ? 0.44 : 0.56))
    const py = Math.round(cv.height * horizonN) - 18

    C.atkTimer -= dt
    C.hitFlash = Math.max(0, C.hitFlash - dt)
    if (C.parryWindow > 0) {
      C.parryWindow = Math.max(0, C.parryWindow - dt)
      if (C.parryWindow === 0) syncHud()
    } else {
      C.parryCooldown -= dt
      if (C.parryCooldown <= 0) {
        C.parryWindow = 1.9
        syncHud()
      }
    }

    if (C.atkTimer <= 0) {
      C.atkTimer = 0.72
      const isCrit = Math.random() * 100 < st.crit
      const dmg = Math.round(st.atk * (isCrit ? 1.75 : 1.0) * (0.9 + Math.random() * 0.2))
      C.enemy.hp -= dmg
      C.hitFlash = 0.16
      addSlash(true, isCrit)
      burstSparks(ep.x, ep.y - 14, isCrit ? '#f6d57a' : '#d8f0ff', isCrit ? 8 : 5)
      addFloat(isCrit ? `剑芒暴击 -${dmg}` : `-${dmg}`, ep.x - 10, ep.y - 34, isCrit ? '#f6d57a' : '#f2e8d5', isCrit)

      if (C.enemy.hp > 0) {
        if (Math.random() * 100 < st.dodge) {
          addFloat('轻功卸力', px - 16, py - 24, '#78d6a8', false)
        } else {
          const eDmg = Math.max(4, Math.round(C.enemy.atk * (0.85 + Math.random() * 0.3)))
          C.playerHp -= eDmg
          addSlash(false, false)
          addFloat(`-${eDmg}`, px - 14, py - 18, '#f07167', false)
          if (Math.random() * 100 < st.counter) {
            const cDmg = Math.round(st.atk * 0.8)
            C.enemy.hp -= cDmg
            addSlash(true, false)
            addFloat(`龟息反击 -${cDmg}`, ep.x - 12, ep.y - 52, '#80c8ff', false)
          }
        }
      }
      finishCheck()
      if (!C.active) return
    }

    drawDistantEnemy(ep.x, ep.y)

    // 东方像素弯月剑气 + 十字斩痕
    for (let i = C.slashes.length - 1; i >= 0; i--) {
      const s = C.slashes[i]
      s.life -= dt
      if (s.life <= 0) { C.slashes.splice(i, 1); continue }
      const p = 1 - s.life / s.max
      const x0 = s.fromPlayer ? px + 6 : ep.x - 8
      const x1 = s.fromPlayer ? ep.x - 4 : px - 8
      const sx = x0 + (x1 - x0) * p
      const sy = (s.fromPlayer ? py : ep.y - 10) - Math.sin(p * Math.PI) * 30
      const mainCol = s.big ? '#f6d57a' : (s.fromPlayer ? '#e8f6ff' : '#e05347')
      const glowCol = s.big ? 'rgba(246,213,122,0.45)' : (s.fromPlayer ? 'rgba(128,200,255,0.4)' : 'rgba(224,83,71,0.4)')
      const dir = s.fromPlayer ? 1 : -1
      // 弯月像素剑弧（5 段阶梯，绝非僵硬直棒）
      pxRect(sx - 6 * dir, sy - 6, 4, 2, glowCol)
      pxRect(sx - 2 * dir, sy - 4, 6, 2, mainCol)
      pxRect(sx + 2 * dir, sy - 2, 6, 4, mainCol)
      pxRect(sx - 2 * dir, sy + 2, 6, 2, mainCol)
      pxRect(sx - 6 * dir, sy + 4, 4, 2, glowCol)
      if (p > 0.72) {
        // 命中瞬间十字剑光斩痕
        const cx = s.fromPlayer ? ep.x : px
        const cy = s.fromPlayer ? ep.y - 14 : py
        pxRect(cx - 12, cy - 1, 24, 2, mainCol)
        pxRect(cx - 1, cy - 10, 2, 20, mainCol)
      }
    }

    // 受击星芒粒子
    for (let i = C.sparks.length - 1; i >= 0; i--) {
      const k = C.sparks[i]
      k.life -= dt
      if (k.life <= 0) { C.sparks.splice(i, 1); continue }
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.vy += 90 * dt
      pxRect(k.x, k.y, 2, 2, k.col)
    }

    // 高清深墨描边衬线跳字
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    for (let i = C.floats.length - 1; i >= 0; i--) {
      const f = C.floats[i]
      f.life -= dt
      f.y -= dt * 28
      if (f.life <= 0) { C.floats.splice(i, 1); continue }
      ctx.save()
      ctx.globalAlpha = Math.min(1, f.life * 2.2)
      ctx.font = `${f.big ? '600 15px' : '600 13px'} "Songti SC", "STSong", Georgia, serif`
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(7, 14, 24, 0.88)'
      ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y))
      ctx.fillStyle = f.color
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y))
      ctx.restore()
    }
  }

  return { start, triggerParry, step, resize, isActive: () => C.active }
})()