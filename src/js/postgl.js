// WebGL 2 电影后处理与双纹理上传管线（sceneTex: NEAREST 硬朗像素 | glowTex: LINEAR 柔滑泛光）
const PostGL = (() => {
  const cv = document.getElementById('view')
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  const U = {}
  let sceneTex = null
  let glowTex = null

  function compile(type, src) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s))
    }
    return s
  }

  function makeTex(unit, filter) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    return tex
  }

  function init() {
    if (!gl) throw new Error('浏览器不支持 WebGL 2')
    const pg = gl.createProgram()
    gl.attachShader(
      pg,
      compile(
        gl.VERTEX_SHADER,
        '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}',
      ),
    )
    gl.attachShader(pg, compile(gl.FRAGMENT_SHADER, document.getElementById('post-frag').textContent.trim()))
    gl.linkProgram(pg)
    if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(pg))
    }
    gl.useProgram(pg)

    const n = gl.getProgramParameter(pg, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(pg, i).name
      U[name] = gl.getUniformLocation(pg, name)
    }

    sceneTex = makeTex(0, gl.NEAREST)
    glowTex = makeTex(1, gl.LINEAR)
    gl.uniform1i(U.uScene, 0)
    gl.uniform1i(U.uGlow, 1)
  }

  function resize() {
    const stage = document.getElementById('stage')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.width = Math.max(2, Math.round(stage.clientWidth * dpr))
    cv.height = Math.max(2, Math.round(stage.clientHeight * dpr))
    gl.viewport(0, 0, cv.width, cv.height)
  }

  function render(p) {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, sceneTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.sceneCv)

    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, glowTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.glowCv)

    gl.uniform2f(U.uRes, cv.width, cv.height)
    gl.uniform2f(U.uWorldSize, p.w, p.h)
    gl.uniform3f(U.uCam, p.camX, p.camY, p.zoom)
    gl.uniform2f(U.uSunPos, p.sunX, p.sunY)
    gl.uniform3fv(U.uRayColor, p.rayColor)
    gl.uniform3fv(U.uWaterTint, p.waterTint)
    gl.uniform3fv(U.uHighlightCol, p.highlightCol)
    gl.uniform1f(U.uTime, p.time)
    gl.uniform1f(U.uWorldX, p.worldX)
    gl.uniform1f(U.uHorizon, p.horizon)
    gl.uniform1f(U.uBoatLine, p.boatLine)
    gl.uniform1f(U.uWaveAmp, p.waveAmp)
    gl.uniform1f(U.uRays, p.rays)
    gl.uniform1f(U.uBloom, p.bloom)
    gl.uniform1f(U.uMist, p.mist)
    gl.uniform1f(U.uStorm, p.storm)
    gl.uniform1f(U.uFlash, p.flash)
    gl.uniform1f(U.uCinematic, p.cinematic)

    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return { init, resize, render }
})()
