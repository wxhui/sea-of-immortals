// 主循环、静默近景 ↔ 事件电影宽广留白双态运镜、天象流转与奇观触发控制
const $ = (id) => document.getElementById(id)

const EVENTS = [
  { type: 'kun', title: '沧 溟 现 鲲', sub: '远海暗涌翻腾 · 巨兽灵目缓缓苏醒', dur: 11.5 },
  { type: 'penglai', title: '蓬 莱 海 市', sub: '云霭开处见三峰浮空 · 仙阁明灯遥相呼应', dur: 11.5 },
  { type: 'dragon', title: '雷 海 浮 蛟', sub: '长风裂云 · 沧蛟盘旋于天际雷隙之间', dur: 11.5 },
]

const SEA_ZONES = ['东海 · 沧溟浅域', '蓬莱外海 · 灵雾带', '扶桑远洋 · 归墟边缘', '玄溟深渊 · 暗潮界']

const stageEl = $('stage')

const app = {
  t: 1.5,
  targetWeather: 'sunrise',
  pal: Palettes.cloneState('sunrise'),
  autoCycle: false,
  cycleTimer: 0,
  clean: false,
  // 静默近景 (0: zoom 1.24 精致细颗粒) ↔ 事件电影宽广留白 (1: zoom 1.0 高耸竖屏全景)
  cinematic: 0,
  camX: 0.49,
  camY: 0.56,
  zoom: 1.24,
  event: null,
  eventCursor: 0,
  nextAutoEventDist: 380,
}

function triggerEvent(forceIdx) {
  const idx = typeof forceIdx === 'number' ? forceIdx % EVENTS.length : app.eventCursor++ % EVENTS.length
  const def = EVENTS[idx]
  app.event = {
    type: def.type,
    title: def.title,
    sub: def.sub,
    timer: 0,
    dur: def.dur,
    alpha: 0,
    progress: 0,
  }
  $('eventTitle').textContent = def.title
  $('eventSub').textContent = def.sub
  stageEl.classList.add('cinematic')
  if (def.type === 'dragon' && app.pal.storm > 0.4) Weather.spawnBolt()
}

function endEvent() {
  app.event = null
  stageEl.classList.remove('cinematic')
}

function setWeather(key) {
  if (!Palettes.PRESETS[key]) return
  app.targetWeather = key
  document.querySelectorAll('#weatherBtns button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weather === key)
  })
}

function updateUI() {
  const p = app.pal
  const hi = p.c[5]
  document.documentElement.style.setProperty('--ink', `rgb(${hi[0] | 0},${hi[1] | 0},${hi[2] | 0})`)
  document.documentElement.style.setProperty(
    '--ink-soft',
    `rgba(${hi[0] | 0},${hi[1] | 0},${hi[2] | 0},0.74)`,
  )
  const zoneIdx = Math.abs(Math.floor(Boat.state.worldX / 480)) % SEA_ZONES.length
  $('seaTitle').textContent = SEA_ZONES[zoneIdx]
  $('weatherLine').textContent = `${p.name} · ${p.clock}`
  $('cameraTag').textContent = app.event ? '奇观远景 · 宽广留白' : '静默航行 · 精致近景'

  const knots = (Math.abs(Boat.state.vx) * 0.24).toFixed(1)
  const li = (Math.abs(Boat.state.worldX) / 42).toFixed(1)
  $('knotReadout').textContent = Boat.state.anchored ? '已抛锚' : `${knots} 节`
  $('distReadout').textContent = `航程 ${li} 里`
}

function bindUI() {
  document.querySelectorAll('#weatherBtns button').forEach((btn) => {
    btn.onclick = () => {
      app.autoCycle = false
      $('btnCycle').setAttribute('aria-pressed', 'false')
      setWeather(btn.dataset.weather)
    }
  })

  $('btnAuto').onclick = () => {
    Boat.state.autoCruise = !Boat.state.autoCruise
    if (Boat.state.autoCruise) Boat.state.anchored = false
    $('btnAuto').setAttribute('aria-pressed', String(Boat.state.autoCruise))
  }

  $('btnEvent').onclick = () => {
    if (app.event) endEvent()
    else triggerEvent()
  }

  $('btnCycle').onclick = () => {
    app.autoCycle = !app.autoCycle
    app.cycleTimer = 0
    $('btnCycle').setAttribute('aria-pressed', String(app.autoCycle))
  }

  const toggleClean = () => {
    app.clean = !app.clean
    stageEl.classList.toggle('clean', app.clean)
  }
  $('btnHide').onclick = toggleClean

  // 移动端原生触控：按住画布左侧左航、按住右侧右航；双击切换净屏
  const view = $('view')
  let lastTap = 0
  view.addEventListener('pointerdown', (e) => {
    const rect = view.getBoundingClientRect()
    const relX = (e.clientX - rect.left) / rect.width
    Boat.setTouchSteer(relX < 0.5 ? -1 : 1)
    $('btnAuto').setAttribute('aria-pressed', 'false')
    $('hint').classList.add('fade')
  })
  const stopTouch = () => Boat.setTouchSteer(0)
  view.addEventListener('pointerup', () => {
    stopTouch()
    const now = performance.now()
    if (now - lastTap < 300) {
      toggleClean()
      lastTap = 0
    } else lastTap = now
  })
  view.addEventListener('pointercancel', stopTouch)
  view.addEventListener('pointerleave', stopTouch)

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') toggleClean()
    if (e.code === 'KeyE') {
      if (app.event) endEvent()
      else triggerEvent()
    }
    if (e.code === 'Space') {
      e.preventDefault()
      Boat.state.anchored = !Boat.state.anchored
      if (Boat.state.anchored) {
        Boat.state.autoCruise = false
        $('btnAuto').setAttribute('aria-pressed', 'false')
      }
    }
    Boat.setKey(e.code, true)
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      $('btnAuto').setAttribute('aria-pressed', 'false')
      $('hint').classList.add('fade')
    }
  })
  window.addEventListener('keyup', (e) => Boat.setKey(e.code, false))
}

let lastMs = 0
function tick(ms) {
  const dt = Math.min(0.05, (ms - lastMs) * 0.001 || 0.016)
  lastMs = ms
  app.t += dt

  // 天象自动流转（可选）
  if (app.autoCycle) {
    app.cycleTimer += dt
    if (app.cycleTimer > 9.5) {
      app.cycleTimer = 0
      const idx = (Palettes.ORDER.indexOf(app.targetWeather) + 1) % Palettes.ORDER.length
      setWeather(Palettes.ORDER[idx])
    }
  }
  Palettes.blendTowards(app.pal, app.targetWeather, 1 - Math.exp(-dt * 1.45))

  // 航行达到一定航程自动触发一次海上奇观事件（无缝推拉电影镜头）
  if (!app.event && Math.abs(Boat.state.worldX) > app.nextAutoEventDist) {
    app.nextAutoEventDist += 420
    triggerEvent()
  }

  // 更新奇观事件进度与淡入淡出
  if (app.event) {
    app.event.timer += dt
    app.event.progress = Math.min(1, app.event.timer / app.event.dur)
    const fadeIn = Math.min(1, app.event.timer / 2.2)
    const fadeOut = Math.min(1, (app.event.dur - app.event.timer) / 2.0)
    app.event.alpha = Math.max(0, Math.min(fadeIn, fadeOut))
    if (app.event.timer >= app.event.dur) endEvent()
  }

  // 移动端竖屏双态运镜：静默近景 (zoom 1.24 像素极细又看清船与修士) ↔ 事件宽广留白 (zoom 1.0 全景大苍穹)
  const targetCine = app.event ? 1 : 0
  app.cinematic += (targetCine - app.cinematic) * (1 - Math.exp(-dt * 1.65))
  const tZoom = 1.24 * (1 - app.cinematic) + 1.0 * app.cinematic
  const tCamX = (Boat.state.screenX / PixelWorld.W) * (1 - app.cinematic) + 0.5 * app.cinematic
  const tCamY = 0.56 * (1 - app.cinematic) + 0.5 * app.cinematic
  const kCam = 1 - Math.exp(-dt * 2.1)
  app.zoom += (tZoom - app.zoom) * kCam
  app.camX += (tCamX - app.camX) * kCam
  app.camY += (tCamY - app.camY) * kCam

  // 更新天气、单桅渔舟、像素世界与电影后处理
  Weather.update(dt, app.t, app.pal, Boat.state.vx)
  Boat.update(dt, app.t, app.pal, PixelWorld.HORIZON, app.cinematic)
  PixelWorld.render(app.t, app.pal, Boat.state.worldX, app.event)

  const hi = app.pal.c[5]
  PostGL.render({
    sceneCv: PixelWorld.sceneCv,
    glowCv: PixelWorld.glowCv,
    w: PixelWorld.W,
    h: PixelWorld.H,
    camX: app.camX,
    camY: app.camY,
    zoom: app.zoom,
    sunX: app.pal.sunPos[0],
    sunY: app.pal.sunPos[1],
    rayColor: app.pal.rayColor,
    waterTint: app.pal.waterTint,
    highlightCol: [hi[0] / 255, hi[1] / 255, hi[2] / 255],
    time: app.t,
    worldX: Boat.state.worldX,
    horizon: PixelWorld.HORIZON / PixelWorld.H,
    waveAmp: app.pal.waveAmp,
    rays: app.pal.rays,
    bloom: app.pal.bloom,
    mist: app.pal.mist,
    storm: app.pal.storm,
    flash: Weather.state.flash,
    cinematic: app.cinematic,
  })

  updateUI()
  requestAnimationFrame(tick)
}

function boot() {
  PostGL.init()
  PostGL.resize()
  window.addEventListener('resize', PostGL.resize)
  bindUI()
  const qs = new URLSearchParams(location.search)
  const initW = qs.get('w')
  if (initW && Palettes.PRESETS[initW]) {
    app.targetWeather = initW
    app.pal = Palettes.cloneState(initW)
    setWeather(initW)
  } else {
    setWeather('sunrise')
  }
  const initEv = qs.get('ev')
  if (initEv !== null && initEv !== '') {
    triggerEvent(Number(initEv) || 0)
    app.cinematic = 1
    app.zoom = 1.0
    app.camX = 0.5
    app.camY = 0.5
    if (app.event) {
      app.event.timer = 3.5
      app.event.alpha = 1
      app.event.progress = 0.3
    }
    Boat.state.screenX = 92
    if (initW === 'storm') Weather.spawnBolt()
  }
  setTimeout(() => $('hint').classList.add('fade'), 6200)
  window.ready = true
  requestAnimationFrame(tick)
}

boot()
