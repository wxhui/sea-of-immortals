// WebGL 2 电影引擎渲染器：加载古舟 3 通道 + 独立四态道士 2 通道贴图并驱动统一着色器
const StormGL = (() => {
  const cv = document.getElementById('view')
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  const U = {}
  let prog = null
  let pass = null
  let L = null

  function compile(type, src) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }

  function loadImg(uri) {
    return new Promise((resolve, reject) => {
      const im = new Image()
      im.onload = () => resolve(im)
      im.onerror = reject
      im.src = uri
    })
  }

  function bindTex(unit, img, filter) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    return tex
  }

  async function init() {
    if (!gl) throw new Error('浏览器不支持 WebGL 2')
    const pg = gl.createProgram()
    gl.attachShader(
      pg,
      compile(
        gl.VERTEX_SHADER,
        '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}',
      ),
    )
    gl.attachShader(pg, compile(gl.FRAGMENT_SHADER, document.getElementById('storm-frag').textContent.trim()))
    gl.linkProgram(pg)
    if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pg))
    gl.useProgram(pg)
    prog = pg

    const n = gl.getProgramParameter(pg, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(pg, i).name
      U[name] = gl.getUniformLocation(pg, name)
    }

    const [albedo, normal, emissive, tAlb, tNrm, kunAnim, tengshe] = await Promise.all([
      loadImg('__BOAT_ALBEDO_URI__'),
      loadImg('__BOAT_NORMAL_URI__'),
      loadImg('__BOAT_EMISSIVE_URI__'),
      loadImg('__TAOIST_ALBEDO_URI__'),
      loadImg('__TAOIST_NORMAL_URI__'),
      loadImg('__KUN_ANIM_URI__'),
      loadImg('__TENGSHE_URI__'),
    ])
    bindTex(0, albedo, gl.NEAREST)
    bindTex(1, normal, gl.NEAREST)
    bindTex(2, emissive, gl.NEAREST)
    bindTex(3, tAlb, gl.NEAREST)
    bindTex(4, tNrm, gl.NEAREST)
    bindTex(5, kunAnim, gl.NEAREST)
    bindTex(6, tengshe, gl.NEAREST)
    gl.uniform1i(U.uAlbedo, 0)
    gl.uniform1i(U.uNormal, 1)
    gl.uniform1i(U.uEmissive, 2)
    gl.uniform1i(U.uTaoistAlb, 3)
    gl.uniform1i(U.uTaoistNrm, 4)
    gl.uniform1i(U.uKunAnim, 5)
    if (U.uTengshe) gl.uniform1i(U.uTengshe, 6)
    pass = createPixelPass(gl, compile)
    L = pass.layout(cv.width, cv.height, 0)
  }

  function resize() {
    const stage = document.getElementById('stage')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(2, Math.round(stage.clientWidth * dpr))
    const h = Math.max(2, Math.round(stage.clientHeight * dpr))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
  }

  // 计算本帧统一美术像素网格（逻辑坐标 = 美术像素）
  function layout(cinematic) {
    L = pass.layout(cv.width, cv.height, cinematic)
    return L
  }

  function v3(name, arr) {
    if (U[name]) gl.uniform3f(U[name], arr[0], arr[1], arr[2])
  }

  function render(p) {
    pass.begin(L)
    gl.useProgram(prog)
    gl.uniform2f(U.uRes, L.artW, L.artH)
    gl.uniform2f(U.uLogical, p.logW, p.logH)
    gl.uniform4f(U.uBoatRect, p.boatX, p.boatY, p.boatW, p.boatH)
    gl.uniform1f(U.uBoatPitch, p.boatPitch)
    gl.uniform1f(U.uBoatFlip, p.boatFlip)
    gl.uniform1f(U.uHorizonPx, p.horizonPx)
    gl.uniform1f(U.uWorldX, p.worldX)
    gl.uniform1f(U.uTime, p.time)
    gl.uniform1f(U.uFlash, p.flash)
    gl.uniform1f(U.uBoltArc, p.boltArc || 0)
    gl.uniform1f(U.uBoltX, p.boltX)
    gl.uniform1f(U.uBoltSeed, p.boltSeed || 1.7)
    gl.uniform1f(U.uCinematic, p.cinematic)
    gl.uniform1f(U.uWind, p.wind)
    gl.uniform1f(U.uPose, p.pose)
    gl.uniform1f(U.uDive, p.dive || 0)
    const om = p.omen || [0, 0, 0, 0]
    if (U.uOmen) gl.uniform4f(U.uOmen, om[0], om[1], om[2], om[3])
    const oe = p.omenEx || [0, 0, 0, 0]
    if (U.uOmenEx) gl.uniform4f(U.uOmenEx, oe[0], oe[1], oe[2], oe[3])
    const gv = p.gearVis || [0, 0, 0, 0]
    if (U.uGearVis) gl.uniform4f(U.uGearVis, gv[0], gv[1], gv[2], gv[3])
    if (U.uMoonPhase) gl.uniform1f(U.uMoonPhase, p.moonPhase !== undefined ? p.moonPhase : 0.25)

    const th = p.theme
    v3('uSkyTop', th.skyTop)
    v3('uSkyMid', th.skyMid)
    v3('uSkyLow', th.skyLow)
    v3('uCloudHi', th.cloudHi)
    v3('uCloudLo', th.cloudLo)
    v3('uMistCol', th.mistCol)
    v3('uWaterFar', th.waterFar)
    v3('uWaterNear', th.waterNear)
    v3('uCrestCol', th.crestCol)
    v3('uAmbCol', th.ambCol)
    v3('uRimCol', th.rimCol)
    v3('uSunCol', th.sunCol)
    gl.uniform4f(U.uSunCfg, th.sunPos[0], th.sunPos[1], th.sunSize, th.isMoon)
    gl.uniform4f(U.uEnvA, th.lamp, th.farDark, th.rain, th.mist)
    gl.uniform4f(U.uEnvB, th.stars, th.storm, th.waveAmp, th.vig)
    gl.uniform1f(U.uSunGlow, th.sunGlow || 0)

    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // 计算高清光晕层的日月与槎首纸灯屏幕坐标（无环带、无棋盘噪点）
    const fireX = (p.boatX + (0.0408 - 0.5) * p.boatW * p.boatFlip) / p.logW
    const fireY = (p.boatY + (0.2645 - 0.5) * p.boatH) / p.logH
    const flicker = 0.90 + 0.10 * Math.sin(p.time * 12.0)
    const sunHaloCol = th.isMoon > 0.5 ? [0.46, 0.68, 0.96] : th.sunCol
    const sunHaloAmt = th.sunSize > 0.002 ? (th.isMoon > 0.5 ? 0.55 : 0.42 * (0.4 + 0.6 * (th.sunGlow || 0))) : 0
    const lampTier = Math.round(gv[1] || 0)
    const FIRE_COLS = [
      [1.0, 0.52, 0.16],
      [0.46, 0.94, 0.66],
      [0.36, 0.74, 1.0],
      [0.84, 0.44, 1.0],
      [1.0, 0.84, 0.34],
    ]
    const fireCol = FIRE_COLS[Math.max(0, Math.min(4, lampTier))]
    pass.present(L, cv.width, cv.height, {
      sunX: th.sunPos[0],
      sunY: th.sunPos[1],
      sunR: th.sunSize * 1.15,
      sunAmt: sunHaloAmt,
      sunCol: sunHaloCol,
      fireX,
      fireY,
      fireR: 0.045 + lampTier * 0.008,
      fireAmt: th.lamp * flicker * (0.72 + lampTier * 0.06),
      fireCol,
    })
  }

  return { init, resize, render, layout }
})()
