// 沧溟寻仙 V2 主控：日月自右向左流转、动态风力与阵风、独立四态道士、双闪分形雷霆、竖横屏切换
const $ = (id) => document.getElementById(id)
const stageEl = $('stage')
const BOAT_ASPECT = 31 / 96
const BOAT_ART_W = 96 // 苍劲枯木根雕扁舟原生美术像素宽度（释放天海留白）
const keys = Object.create(null)
const POSE_NAMES = ['迎风立姿', '盘坐吐纳', '拔剑演武', '水上垂钓']
const POSE_MAP = { stand: 0, sit: 1, sword: 2, lie: 2, fish: 3 }
const DAY_KEYS = new Set(['sunrise', 'sun', 'sunset'])

const app = {
  t: 1.8,
  worldX: 0,
  vx: 14,
  facing: -1, // -1: 船首朝右(默认), 1: 船首朝左
  autoCruise: true,
  anchored: false,
  touchSteer: 0,
  landscape: false,
  cinematicTarget: 0,
  cinematic: 0,
  clean: false,
  targetTheme: 'sunrise',
  theme: Themes.clone('sunrise'),
  arcPhase: 0.14, // 0 右侧海面初升 -> 0.5 中天 -> 1.0 左侧海面西沉
  freezeCycle: false,
  pose: 1, // 0迎风立 1盘坐吐纳 2拔剑演武(12帧连招) 3水上垂钓(8帧甩竿提竿)
  dive: 0, // 保持水面实景（不再切去海底剖面）
  freezeFrame: null, // 调试定帧用
  debugTier: null, // 调试品阶视觉联动用 (0..4)
  moonPhase: Math.random(), // 随机月相 (0..1: 峨眉/上弦/盈凸/满月/亏凸/下弦/残月)
  swordClock: 0,
  wind: 0.9,
  flash: 0,
  boltArc: 0,
  boltAge: 99,
  boltX: 0.72,
  boltSeed: 2.3,
  thunderTimer: 4.8,
  pitch: 0,
  bobY: 0,
}

function triggerBolt() {
  app.boltAge = 0
  app.boltX = 0.18 + Math.random() * 0.64
  app.boltSeed = 1.0 + Math.random() * 95.0
}

// 电影级双闪雷电包络：主雷劈落 → 短暂回落 → 二次复闪 → 绵长云海余晖（总照亮时长 ~1.55s）
function evalLightning(age) {
  if (age < 0 || age > 1.65) return { flash: 0, arc: 0 }
  const strike1 = Math.exp(-Math.pow((age - 0.06) / 0.14, 2))
  const strike2 = 0.92 * Math.exp(-Math.pow((age - 0.38) / 0.17, 2))
  const afterglow = 0.62 * Math.exp(-Math.max(0, age - 0.34) * 1.65) * Math.min(1, age / 0.07)
  const flash = Math.min(1, Math.max(strike1, strike2, afterglow))
  const arc = Math.min(1, Math.max(strike1, strike2 * 0.88)) * (age < 0.72 ? 1 : 0)
  return { flash, arc }
}

function syncWeatherButtons(activeKey) {
  document.querySelectorAll('#weatherDock button[data-w]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.w === activeKey)
  })
  const p = Themes.PRESETS[activeKey]
  if (p) {
    stageEl.classList.toggle('day-ui', !!p.dayUI)
    GamePlay.setVertPoem(GameData.pickPoem(activeKey), p.label)
  }
  $('btnBolt').style.display = activeKey === 'storm' ? '' : 'none'
}

function setTheme(key, instant) {
  const p = Themes.PRESETS[key]
  if (!p) return
  if (key === 'night' && app.targetTheme !== 'night' && app.debugMoon === undefined) {
    app.moonPhase = Math.random()
  }
  app.targetTheme = key
  app.arcPhase = p.arcPhase
  if (instant) {
    app.theme = Themes.clone(key)
    const horizonN = app.landscape ? 0.60 : 0.58
    app.theme.sunPos = Themes.sunArcPos(app.arcPhase, horizonN)
  }
  syncWeatherButtons(key)
  if (key !== 'storm' && !app.freezeBolt) {
    app.boltAge = 99
    app.flash = 0
    app.boltArc = 0
  }
}

function setPose(idx) {
  app.pose = ((idx % 4) + 4) % 4
  document.querySelectorAll('#poseDock button[data-p]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.p) === app.pose)
  })
}

function applyOrientation(landscape, instant) {
  app.landscape = !!landscape
  if (instant) stageEl.style.transition = 'none'
  stageEl.classList.toggle('landscape', app.landscape)
  $('btnOrient').textContent = app.landscape ? '竖' : '横'
  StormGL.resize()
  CombatFX.resize()
  if (instant) {
    void stageEl.offsetWidth
    stageEl.style.transition = ''
  } else {
    setTimeout(() => {
      StormGL.resize()
      CombatFX.resize()
    }, 380)
  }
}

function toggleCinematic() {
  app.cinematicTarget = app.cinematicTarget > 0.5 ? 0 : 1
  stageEl.classList.toggle('cinematic', app.cinematicTarget > 0.5)
  $('btnView').classList.toggle('active', app.cinematicTarget > 0.5)
}

function bindUI() {
  document.querySelectorAll('#weatherDock button[data-w]').forEach((btn) => {
    btn.onclick = () => setTheme(btn.dataset.w, false)
  })
  document.querySelectorAll('#poseDock button[data-p]').forEach((btn) => {
    btn.onclick = () => {
      const p = Number(btn.dataset.p)
      GamePlay.setMode('cult')
      setPose(p)
    }
  })
  $('btnBolt').onclick = triggerBolt
  $('btnOmen').onclick = () => {
    $('subDrawer').classList.add('hidden')
    OmenFX.trigger(true)
  }
  $('btnView').onclick = toggleCinematic
  $('btnOrient').onclick = () => applyOrientation(!app.landscape, false)

  const toggleClean = () => {
    app.clean = !app.clean
    stageEl.classList.toggle('clean', app.clean)
  }
  $('btnHide').onclick = toggleClean

  const view = $('view')
  let lastTap = 0
  let downMs = 0
  view.addEventListener('pointerdown', (e) => {
    downMs = performance.now()
    if (!GamePlay.isFishing()) {
      const r = view.getBoundingClientRect()
      app.touchSteer = (e.clientX - r.left) / r.width < 0.5 ? -1 : 1
      app.anchored = false
    }
  })
  const stop = () => (app.touchSteer = 0)
  view.addEventListener('pointerup', () => {
    stop()
    const now = performance.now()
    if (now - downMs < 240) GamePlay.onCanvasTap()
    if (!GamePlay.isFishing() && now - lastTap < 300) {
      toggleClean()
      lastTap = 0
    } else lastTap = now
  })
  view.addEventListener('pointercancel', stop)
  view.addEventListener('pointerleave', stop)

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true
    if (e.code === 'KeyH') toggleClean()
    if (e.code === 'KeyR') applyOrientation(!app.landscape, false)
    if (e.code === 'KeyE') toggleCinematic()
    if (e.code === 'KeyT') triggerBolt()
    if (e.code === 'KeyQ') setPose(app.pose + 1)
    if (e.code.startsWith('Digit')) {
      const idx = Number(e.code.slice(5)) - 1
      if (idx >= 0 && idx < Themes.ORDER.length) setTheme(Themes.ORDER[idx], false)
    }
    if (e.code === 'Space') {
      e.preventDefault()
      app.anchored = !app.anchored
    }
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      app.anchored = false
    }
  })
  window.addEventListener('keyup', (e) => (keys[e.code] = false))
}

let lastMs = 0
function tick(ms) {
  const dt = Math.min(0.05, (ms - lastMs) * 0.001 || 0.016)
  lastMs = ms
  app.t += dt

  // 航行推进与惯性
  let steer = app.touchSteer
  if (keys.KeyA || keys.ArrowLeft) steer -= 1
  if (keys.KeyD || keys.ArrowRight) steer += 1
  steer = Math.max(-1, Math.min(1, steer))
  if (app.anchored) steer = 0
  else if (steer === 0 && app.autoCruise) steer = -0.46 * app.facing

  const targetVx = app.anchored ? 0 : steer * 34
  app.vx += (targetVx - app.vx) * (1 - Math.exp(-dt * 2.2))
  if (Math.abs(app.vx) > 2.2) app.facing = app.vx < 0 ? 1 : -1
  app.worldX += app.vx * dt

  // 垂钓改水上实景，异兽路过也不调整视角（保持平静克制的自然仰望）
  app.dive = 0
  const omenEx = OmenFX.ex ? OmenFX.ex() : [0, 1, 0, 0]
  const horizonN = app.landscape ? 0.60 : 0.58
  const blendRate = 1 - Math.exp(-dt * 2.4)

  // 太阳 / 明月从右向左缓慢弧线运行（日出 → 烈日 → 日落自然无缝衔接；星夜明月亦自右缓移）
  if (DAY_KEYS.has(app.targetTheme)) {
    if (!app.freezeCycle) {
      app.arcPhase += dt * 0.0085 // 肉眼可见缓缓从右升起、中天高照、向左沉海
      if (app.arcPhase > 0.985) {
        // 日落西沉后自然入夜，点亮船首孤灯！
        setTheme('night', false)
        app.arcPhase = 0.08
      }
    }
    const daySample = Themes.sampleDayCycle(app.arcPhase)
    Themes.blendToObj(app.theme, daySample, blendRate)
    if (daySample.key !== app.targetTheme) {
      app.targetTheme = daySample.key
      syncWeatherButtons(daySample.key)
    }
  } else {
    if (!app.freezeCycle && app.targetTheme === 'night') {
      app.arcPhase += dt * 0.0055
      if (app.arcPhase > 0.96) {
        // 月落东方破晓，自动熄灭船首灯！
        setTheme('sunrise', false)
        app.arcPhase = 0.06
      }
    }
    Themes.blendToObj(app.theme, Themes.PRESETS[app.targetTheme], blendRate)
  }

  // 同步当前天体弧线坐标（从右到左平滑移动）
  const targetSun = Themes.sunArcPos(app.arcPhase, horizonN)
  app.theme.sunPos[0] += (targetSun[0] - app.theme.sunPos[0]) * Math.min(1, dt * 4.5)
  app.theme.sunPos[1] += (targetSun[1] - app.theme.sunPos[1]) * Math.min(1, dt * 4.5)

  // 腾蛇现世四幕演出状态推进（先兆压暗 → 慢速破雾 + 滞后巨浪 → 凝视切诗句 → 沉海退场）
  const omen = OmenFX.step(dt, app.dive, {
    onPoem: (text, stamp) => GamePlay.setVertPoem(text, stamp),
    onReward: () => {
      const gain = 60 + GameState.S.realm * 55
      GameState.S.qi += gain
      GameState.save()
      GamePlay.syncTopHud()
      const tEl = $('toastMsg')
      tEl.textContent = `腾蛇现世，心神震荡得修为 +${gain}`
      tEl.classList.remove('hidden')
      setTimeout(() => tEl.classList.add('hidden'), 2800)
    },
    onEnd: () => {
      const p = Themes.PRESETS[app.targetTheme]
      if (p) GamePlay.setVertPoem(GameData.pickPoem(app.targetTheme), p.label)
    },
  })

  // 实时风力与阵风脉动（异象巨浪传导时风势随之微涨，驱动红旗与灯穗摆动）
  const gust = 0.5 + 0.5 * Math.sin(app.t * 0.72) * Math.sin(app.t * 1.48 + 1.1)
  app.wind = app.theme.wind * (0.78 + 0.44 * gust) + omen[3] * 0.42

  // 沉稳海浪起伏 + 滞后巨浪传导大起伏（严守零连续旋转铁律，整数像素纵荡！）
  const wAmp = app.theme.waveAmp + omen[3] * 1.15
  const swell1 = Math.sin(app.t * 1.35 + app.worldX * 0.012)
  const swell2 = Math.sin(app.t * 2.15 - app.worldX * 0.018 + 1.4)
  app.bobY = (swell1 * 1.35 + swell2 * 0.55) * wAmp
  app.pitch = 0

  // 暴雨双闪雷霆
  if (!app.freezeBolt) {
    app.boltAge += dt
    const l = evalLightning(app.boltAge)
    app.flash = l.flash
    app.boltArc = l.arc
    if (app.targetTheme === 'storm') {
      app.thunderTimer -= dt
      if (app.thunderTimer <= 0) {
        triggerBolt()
        app.thunderTimer = 6.2 + Math.random() * 6.8
      }
    }
  }

  app.cinematic += (app.cinematicTarget - app.cinematic) * (1 - Math.exp(-dt * 1.9))

  // 统一美术像素网格：宽广留白时画布变大，古舟保持原生像素尺寸
  const L = StormGL.layout(app.cinematic)
  const logW = L.artW
  const logH = L.artH
  const horizonPx = Math.round(logH * horizonN)

  // 计算 26 帧浪客动画精确帧号（0-2打坐 3-5迎风 6-13水上垂钓 14-25拔剑跳跃连招）
  let heroFrame = 0
  let landBumpY = 0
  const isSwordActive = app.pose === 2 || CombatFX.isActive()
  if (app.freezeFrame !== null) {
    heroFrame = app.freezeFrame
  } else if (isSwordActive) {
    app.swordClock += dt * 9.2
    const idx = Math.floor(app.swordClock) % 12
    heroFrame = 14 + idx
    if (idx === 9) landBumpY = 1 // 第 23 帧重踏落地，枯木舟联动微沉 1px
  } else if (app.pose === 3) {
    const fState = GamePlay.getFishAnim ? GamePlay.getFishAnim() : { phase: 'wait', t: 0 }
    if (fState.phase === 'cast') {
      heroFrame = 6 + Math.min(3, Math.floor(fState.t * 4))
    } else if (fState.phase === 'pull') {
      heroFrame = fState.t < 0.48 ? 12 : 13
    } else {
      heroFrame = Math.floor(app.t * 2.4) % 2 === 0 ? 10 : 11
    }
  } else if (app.pose === 0 || omenEx[2] > 0.35) {
    const seq = [3, 4, 5, 4]
    heroFrame = seq[Math.floor(app.t * 4.2) % 4]
  } else {
    const seq = [0, 1, 2, 1]
    heroFrame = seq[Math.floor(app.t * 2.6) % 4]
  }

  const boatW = BOAT_ART_W
  const boatH = boatW * BOAT_ASPECT
  const boatX = Math.round(logW * (app.landscape ? (0.40 + app.cinematic * 0.03) : (0.48 - app.cinematic * 0.03)))
  const seaBackDepth = 22
  const boatY = Math.round(horizonPx + seaBackDepth - boatH * 0.5 + 3 + Math.round(app.bobY) + landBumpY)

  const g = GameState.S && GameState.S.gear ? GameState.S.gear : null
  const gearVis = app.debugTier !== null
    ? [app.debugTier, app.debugTier, app.debugTier, app.debugTier]
    : g
      ? [g.sword.tier || 0, g.lamp.tier || 0, g.art.tier || 0, g.hat.tier || 0]
      : [0, 0, 0, 0]

  StormGL.render({
    logW,
    logH,
    boatX,
    boatY,
    boatW,
    boatH,
    boatPitch: app.pitch,
    boatFlip: app.facing,
    horizonPx,
    worldX: app.worldX,
    time: app.t,
    flash: app.flash,
    boltArc: app.boltArc,
    boltX: app.boltX,
    boltSeed: app.boltSeed,
    cinematic: app.cinematic,
    wind: app.wind,
    pose: heroFrame,
    dive: app.dive,
    omen,
    omenEx,
    gearVis,
    moonPhase: app.moonPhase,
    theme: app.theme,
  })

  GamePlay.tick(dt, horizonN)

  const li = (Math.abs(app.worldX) / 42).toFixed(1)
  $('distReadout').textContent = `${li} 里`

  requestAnimationFrame(tick)
}

async function boot() {
  await StormGL.init()
  bindUI()
  GamePlay.bind({
    setPose,
    getWeather: () => app.targetTheme,
    triggerBolt,
  })
  const qs = new URLSearchParams(location.search)
  applyOrientation(qs.get('orient') === 'landscape', true)
  setTheme(qs.get('weather') || 'sunrise', true)
  if (qs.get('phase')) {
    app.arcPhase = parseFloat(qs.get('phase'))
    app.theme.sunPos = Themes.sunArcPos(app.arcPhase, app.landscape ? 0.60 : 0.58)
  }
  if (qs.get('freeze') === '1') app.freezeCycle = true
  if (qs.get('frame') !== null) {
    app.freezeFrame = Math.max(0, Math.min(25, parseInt(qs.get('frame'), 10) || 0))
  }
  if (qs.get('tier') !== null) {
    app.debugTier = Math.max(0, Math.min(4, parseInt(qs.get('tier'), 10) || 0))
  }
  if (qs.get('moon') !== null) {
    app.debugMoon = parseFloat(qs.get('moon'))
    app.moonPhase = app.debugMoon
  }
  if (qs.get('pose') && qs.get('pose') in POSE_MAP) {
    const p = POSE_MAP[qs.get('pose')]
    if (p === 3) {
      GamePlay.setMode('fish')
    } else if (p === 2) {
      GamePlay.setMode('sword')
    } else {
      GamePlay.setMode('cult')
      setPose(p)
    }
  } else {
    setPose(1)
  }
  if (qs.get('view') === 'wide') {
    toggleCinematic()
    app.cinematic = 1
  }
  if (qs.get('bolt') === '1' || qs.get('bolt') === 'peak') {
    app.freezeBolt = true
    const l = evalLightning(0.06)
    app.flash = l.flash
    app.boltArc = l.arc
    app.boltX = 0.74
    app.boltSeed = 4.2
  }
  if (['peak', 'rise', 'wing', 'left', 'mid', 'right', 'rev'].includes(qs.get('omen'))) {
    OmenFX.freezeAt(qs.get('omen'))
  }
  if (qs.get('clean') === '1') {
    app.clean = true
    stageEl.classList.add('clean')
  }
  window.addEventListener('resize', () => {
    StormGL.resize()
    CombatFX.resize()
  })
  window.ready = true
  requestAnimationFrame(tick)
}

boot()
