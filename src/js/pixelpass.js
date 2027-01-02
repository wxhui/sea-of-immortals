// 统一像素网格通道：场景先渲染进低分辨率美术帧缓冲，再整数倍放大到屏幕
function createPixelPass(gl, compile) {
  const pg = gl.createProgram()
  gl.attachShader(
    pg,
    compile(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}'),
  )
  gl.attachShader(pg, compile(gl.FRAGMENT_SHADER, document.getElementById('upscale-frag').textContent.trim()))
  gl.linkProgram(pg)
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pg))
  const U = {}
  for (const n of ['uArt', 'uArtSize', 'uTexSize', 'uOffset', 'uScale', 'uRes', 'uSunHalo', 'uSunHaloCol', 'uFireHalo', 'uFireHaloCol']) {
    U[n] = gl.getUniformLocation(pg, n)
  }

  const UNIT = 7
  const fbo = gl.createFramebuffer()
  const tex = gl.createTexture()
  let texW = 0
  let texH = 0

  function ensure(w, h) {
    if (w <= texW && h <= texH) return
    texW = Math.max(w, texW)
    texH = Math.max(h, texH)
    gl.activeTexture(gl.TEXTURE0 + UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  }

  // 按屏幕短边计算整数放大倍率；横屏放大画幅(240高)缩小船占比，防止垂钓切船并展开宽阔海底
  function layout(physW, physH, cinematic) {
    const landscape = physW > physH
    const shortTarget = landscape ? 240 : 180
    const s0 = Math.max(1, Math.round(Math.min(physW, physH) / shortTarget))
    const s1 = Math.max(1, Math.round(s0 / 1.5))
    const k = Math.min(1, Math.max(0, cinematic))
    const scale = k < 0.002 ? s0 : k > 0.998 ? s1 : s0 + (s1 - s0) * k
    const artW = Math.ceil(physW / scale)
    const artH = Math.ceil(physH / scale)
    const offX = Math.floor((artW * scale - physW) / 2)
    const offY = Math.floor((artH * scale - physH) / 2)
    return { artW, artH, scale, offX, offY }
  }

  function begin(L) {
    ensure(L.artW, L.artH)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.viewport(0, 0, L.artW, L.artH)
  }

  function present(L, physW, physH, halo) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, physW, physH)
    gl.useProgram(pg)
    gl.activeTexture(gl.TEXTURE0 + UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.uniform1i(U.uArt, UNIT)
    gl.uniform2f(U.uArtSize, L.artW, L.artH)
    gl.uniform2f(U.uTexSize, texW, texH)
    gl.uniform2f(U.uOffset, L.offX, L.offY)
    gl.uniform1f(U.uScale, L.scale)
    gl.uniform2f(U.uRes, physW, physH)
    if (halo) {
      gl.uniform4f(U.uSunHalo, halo.sunX, halo.sunY, halo.sunR, halo.sunAmt)
      gl.uniform3f(U.uSunHaloCol, halo.sunCol[0], halo.sunCol[1], halo.sunCol[2])
      gl.uniform4f(U.uFireHalo, halo.fireX, halo.fireY, halo.fireR, halo.fireAmt)
      const fc = halo.fireCol || [1.0, 0.52, 0.16]
      if (U.uFireHaloCol) gl.uniform3f(U.uFireHaloCol, fc[0], fc[1], fc[2])
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return { layout, begin, present }
}
