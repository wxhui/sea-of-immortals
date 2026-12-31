// 沧溟寻仙 · 海上实景 10 秒像素点阵斩妖除盗（精雕点阵敌船/妖蛟 + 御剑连招 + 破招震屏 + 灵气吸收）
const CombatFX = (() => {
  const cv = document.getElementById('fxCanvas')
  const ctx = cv.getContext('2d')

  // 26×16 精雕东海海寇黑帆战船像素点阵（1=深黑木, 2=褐木高光, 3=赤红战帆, 4=暗红帆影, 5=破浪白沫, 6=金饰）
  const PIRATE_SPRITE = [
    '............333...........',
    '............34............',
    '...........11.............',
    '........333114............',
    '.......33331144...........',
    '......3334411444..........',
    '.....33344411444..........',
    '.....33444411444..6.......',
    '......4444411....11.......',
    '..6........11...121.......',
    '.1211111111111111211..1...',
    '..1222222222222222211121..',
    '...11112211111221111111...',
    '....111111111111111111....',
    '..55..55555555555555..55..',
    '555555..5555555555..555555',
  ]

  // 26×16 精雕深海鱼妖/玄溟妖蛟像素点阵（1=深玄青鳞, 2=碧蓝脊光, 3=炽金妖瞳/角, 4=深海影, 5=浪沫）
  const DEMON_SPRITE = [
    '..............3...........',
    '.............232..........',
    '......3.....2112..........',
    '.....221...211122.....2...',
    '....21111221111112...212..',
    '...1135111122111112.2112..',
    '..1111111111112211121112..',
    '.1115511114411112211112...',
    '..14411144441111111111....',
    '...4444441111144111112....',
    '....11111111444411122.....',
    '...11221111111111122......',
    '..551111444411111155......',
    '.55551111111111155555.....',
    '55..55555555555555..555...',
    '..555..55555555..5555.....',
  ]

  const PAL_PIRATE = { '1': '#1a1e28', '2': '#5b402c', '3': '#a82c26', '4': '#681a18', '5': '#d6ebf2', '6': '#d4ad42' }
  const PAL_DEMON  = { '1': '#123647', '2': '#2b7082', '3': '#f6d57a', '4': '#0a1f2b', '5': '#dcf3f8' }

  const C = {
    active: false,
    enemy: null,
    playerHp: 100,
    playerMaxHp: 100,
    atkTimer: 0,
    parryWindow: 0,
    parryCooldown: 2.1,
    enterT: 0,
    knockX: 0,
    slashes: [],
    sparks: [],
    orbs: [],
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

  function triggerShake() {
    const st = document.getElementById('stage')
    if (!st) return
    st.classList.remove('shake')
    void st.offsetWidth
    st.classList.add('shake')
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

  function addSlash(fromPlayer, big, giant) {
    C.slashes.push({ fromPlayer, big, giant: !!giant, life: giant ? 0.52 : (big ? 0.40 : 0.28), max: giant ? 0.52 : (big ? 0.40 : 0.28) })
  }

  function burstSparks(x, y, col, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5
      const spd = 34 + Math.random() * 82
      C.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 22, col, life: 0.38 + Math.random() * 0.22 })
    }
  }

  function spawnVictoryOrbs(x, y) {
    for (let i = 0; i < 14; i++) {
      C.orbs.push({
        x: x + (Math.random() - 0.5) * 34,
        y: y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 60,
        vy: -30 - Math.random() * 50,
        life: 0.85 + Math.random() * 0.3,
      })
    }
  }

  function pxRect(x, y, w, h, col) {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.round(w / 2) * 2, Math.round(h / 2) * 2)
  }

  function drawSprite(grid, pal, cx, bottomY, scale, flash) {
    const h = grid.length
    const w = grid[0].length
    const x0 = Math.round(cx - (w * scale) / 2)
    const y0 = Math.round(bottomY - h * scale)
    for (let r = 0; r < h; r++) {
      const row = grid[r]
      for (let c = 0; c < w; c++) {
        const ch = row[c]
        if (ch === '.') continue
        ctx.fillStyle = flash ? (ch === '5' ? '#ffffff' : '#f6ecd6') : pal[ch]
        ctx.fillRect(x0 + c * scale, y0 + r * scale, scale, scale)
      }
    }
  }

  function enemyAnchor(horizonN) {
    const isLand = cv.width > cv.height
    return {
      x: Math.round(cv.width * (isLand ? 0.80 : 0.79)),
      y: Math.round(cv.height * (isLand ? (horizonN + 0.05) : (horizonN + 0.115))),
    }
  }

  function start(kind, onEnd) {
    if (C.active) return
    resize()
    const st = GameState.stats()
    C.active = true
    C.enemy = GameData.pickEnemy(GameState.S.realm, kind)
    C.playerMaxHp = st.hp
    C.playerHp = st.hp
    C.atkTimer = 0.55
    C.parryWindow = 0
    C.parryCooldown = 1.8
    C.enterT = 0.5
    C.knockX = 0
    C.slashes = []
    C.sparks = []
    C.floats = []
    C.hitFlash = 0
    C.t = 0
    C.onEnd = onEnd
    SoundFX.slash(false)
    syncHud()
  }

  function finishCheck(ep) {
    if (!C.active) return
    if (C.enemy.hp <= 0) {
      const reward = C.enemy
      if (ep) spawnVictoryOrbs(ep.x, ep.y - 16)
      C.active = false
      syncHud()
      SoundFX.epiphany()
      if (C.onEnd) C.onEnd(true, reward)
    } else if (C.playerHp <= 0) {
      C.active = false
      syncHud()
      if (C.onEnd) C.onEnd(false, C.enemy)
    } else {
      syncHud()
    }
  }

  function triggerParry() {
    if (!C.active || C.parryWindow <= 0 || !C.enemy) return
    const st = GameState.stats()
    const dmg = Math.round(st.atk * 2.6)
    C.enemy.hp -= dmg
    C.parryWindow = 0
    C.parryCooldown = 2.9
    C.hitFlash = 0.28
    C.knockX = 10
    const ep = enemyAnchor(0.7)
    addSlash(true, true, true)
    burstSparks(ep.x, ep.y - 18, '#f6d57a', 14)
    addFloat(`破招一剑 -${dmg}`, ep.x - 16, ep.y - 48, '#f6d57a', true)
    SoundFX.parry()
    triggerShake()
    finishCheck(ep)
  }

  function step(dt, horizonN) {
    ctx.clearRect(0, 0, cv.width, cv.height)
    FishFX.step(ctx, cv, dt, horizonN)

    const px = Math.round(cv.width * (cv.width > cv.height ? 0.44 : 0.56))
    const py = Math.round(cv.height * horizonN) - 18

    // 斩杀后的灵气光珠飞回孤舟吸收（战斗结束后仍继续完成动画！）
    for (let i = C.orbs.length - 1; i >= 0; i--) {
      const o = C.orbs[i]
      o.life -= dt
      if (o.life <= 0) { C.orbs.splice(i, 1); continue }
      o.vx += (px - o.x) * 7.5 * dt
      o.vy += (py - o.y) * 7.5 * dt
      o.x += o.vx * dt
      o.y += o.vy * dt
      pxRect(o.x - 2, o.y - 2, 4, 4, '#f6d57a')
      pxRect(o.x, o.y, 2, 2, '#ffffff')
    }

    if (!C.active || !C.enemy) return
    C.t += dt
    C.enterT = Math.max(0, C.enterT - dt)
    C.knockX *= Math.exp(-dt * 12)
    C.hitFlash = Math.max(0, C.hitFlash - dt)

    const st = GameState.stats()
    const ep = enemyAnchor(horizonN)
    const ex = ep.x + Math.round(C.enterT * 96 + C.knockX)
    const ey = ep.y + Math.round(Math.sin(C.t * 3.1) * 2)

    C.atkTimer -= dt
    if (C.parryWindow > 0) {
      C.parryWindow = Math.max(0, C.parryWindow - dt)
      if (C.parryWindow === 0) syncHud()
    } else {
      C.parryCooldown -= dt
      if (C.parryCooldown <= 0) {
        C.parryWindow = 2.0
        syncHud()
      }
    }

    if (C.atkTimer <= 0) {
      C.atkTimer = 0.72
      const isCrit = Math.random() * 100 < st.crit
      const dmg = Math.round(st.atk * (isCrit ? 1.75 : 1.0) * (0.9 + Math.random() * 0.2))
      C.enemy.hp -= dmg
      C.hitFlash = 0.18
      C.knockX = isCrit ? 7 : 4
      addSlash(true, isCrit, false)
      burstSparks(ex, ey - 16, isCrit ? '#f6d57a' : '#d8f0ff', isCrit ? 10 : 6)
      SoundFX.slash(isCrit)
      if (isCrit) triggerShake()
      addFloat(isCrit ? `剑芒暴击 -${dmg}` : `-${dmg}`, ex - 8, ey - 38, isCrit ? '#f6d57a' : '#f2e8d5', isCrit)

      if (C.enemy.hp > 0) {
        if (Math.random() * 100 < st.dodge) {
          addFloat('轻功卸力', px - 14, py - 24, '#78d6a8', false)
        } else {
          const eDmg = Math.max(4, Math.round(C.enemy.atk * (0.85 + Math.random() * 0.3)))
          C.playerHp -= eDmg
          addSlash(false, false, false)
          addFloat(`-${eDmg}`, px - 14, py - 18, '#f07167', false)
          if (Math.random() * 100 < st.counter) {
            const cDmg = Math.round(st.atk * 0.8)
            C.enemy.hp -= cDmg
            addSlash(true, false, false)
            addFloat(`龟息反击 -${cDmg}`, ex - 10, ey - 54, '#80c8ff', false)
          }
        }
      }
      finishCheck({ x: ex, y: ey })
      if (!C.active) return
    }

    // 精雕 26×16 像素点阵敌船 / 深海妖蛟（自然坐进海浪，带受击白闪与后仰）
    const sprite = C.enemy.kind === 'pirate' ? PIRATE_SPRITE : DEMON_SPRITE
    const pal = C.enemy.kind === 'pirate' ? PAL_PIRATE : PAL_DEMON
    drawSprite(sprite, pal, ex, ey, 2, C.hitFlash > 0)

    // 多层渐变像素弯月剑气 + 交叉斜斩光痕
    for (let i = C.slashes.length - 1; i >= 0; i--) {
      const s = C.slashes[i]
      s.life -= dt
      if (s.life <= 0) { C.slashes.splice(i, 1); continue }
      const p = 1 - s.life / s.max
      const x0 = s.fromPlayer ? px + 8 : ex - 12
      const x1 = s.fromPlayer ? ex - 4 : px - 8
      const sx = x0 + (x1 - x0) * p
      const sy = (s.fromPlayer ? py : ey - 14) + (s.fromPlayer ? (ey - 14 - py) * p : (py - (ey - 14)) * p) - Math.sin(p * Math.PI) * (s.giant ? 44 : 26)
      const mainCol = s.giant || s.big ? '#f6d57a' : (s.fromPlayer ? '#eaf7ff' : '#e4584b')
      const glowCol = s.giant || s.big ? 'rgba(246,213,122,0.5)' : (s.fromPlayer ? 'rgba(128,200,255,0.45)' : 'rgba(228,88,75,0.45)')
      const dir = s.fromPlayer ? 1 : -1
      const sz = s.giant ? 2 : 1
      pxRect(sx - 8 * dir * sz, sy - 8 * sz, 6 * sz, 2 * sz, glowCol)
      pxRect(sx - 2 * dir * sz, sy - 6 * sz, 8 * sz, 2 * sz, mainCol)
      pxRect(sx + 2 * dir * sz, sy - 4 * sz, 8 * sz, 8 * sz, mainCol)
      pxRect(sx - 2 * dir * sz, sy + 4 * sz, 8 * sz, 2 * sz, mainCol)
      pxRect(sx - 8 * dir * sz, sy + 6 * sz, 6 * sz, 2 * sz, glowCol)
      if (p > 0.68) {
        const cx = s.fromPlayer ? ex : px
        const cy = s.fromPlayer ? ey - 16 : py
        const span = s.giant ? 16 : 9
        for (let k = -span; k <= span; k += 2) {
          pxRect(cx + k, cy + k * 0.7, 2, 2, mainCol)
          if (s.big || s.giant) pxRect(cx + k, cy - k * 0.7, 2, 2, '#ffffff')
        }
      }
    }

    // 火星与水花粒子
    for (let i = C.sparks.length - 1; i >= 0; i--) {
      const k = C.sparks[i]
      k.life -= dt
      if (k.life <= 0) { C.sparks.splice(i, 1); continue }
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.vy += 120 * dt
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
      ctx.font = `${f.big ? '600 15px' : '600 12.5px'} "Songti SC", "STSong", Georgia, serif`
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(7, 14, 24, 0.90)'
      ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y))
      ctx.fillStyle = f.color
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y))
      ctx.restore()
    }
  }

  return { start, triggerParry, step, resize, canvas: () => cv, isActive: () => C.active }
})()