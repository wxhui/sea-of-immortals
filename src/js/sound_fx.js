// 沧溟寻仙 · 零依赖 Web Audio 东方五声古风/像素音效合成器
const SoundFX = (() => {
  let ctx = null

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }

  function tone(freq, dur, type, vol, delay = 0, slideTo = 0) {
    const c = ensure()
    if (!c) return
    const t0 = c.currentTime + delay
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(g)
    g.connect(c.destination)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  }

  function noise(dur, vol, delay = 0, bandFreq = 900) {
    const c = ensure()
    if (!c) return
    const t0 = c.currentTime + delay
    const len = Math.max(1, Math.floor(c.sampleRate * dur))
    const buf = c.createBuffer(1, len, c.sampleRate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45))
    const src = c.createBufferSource()
    src.buffer = buf
    const flt = c.createBiquadFilter()
    flt.type = 'bandpass'
    flt.frequency.setValueAtTime(bandFreq, t0)
    const g = c.createGain()
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(flt)
    flt.connect(g)
    g.connect(c.destination)
    src.start(t0)
  }

  return {
    click() { tone(520, 0.05, 'triangle', 0.05, 0, 340) },
    // 抛竿入水：破风 + 噗咚水滴
    cast() {
      noise(0.14, 0.08, 0, 1400)
      tone(340, 0.16, 'sine', 0.09, 0.07, 150)
      tone(587, 0.18, 'triangle', 0.04, 0.12)
    },
    // 普通出货：清脆五声玉磬
    catchNormal() {
      tone(587.3, 0.24, 'triangle', 0.08, 0)
      tone(880.0, 0.32, 'sine', 0.09, 0.07)
    },
    // 大货咬钩大力收竿：破水轰鸣 + 五声古筝急拨上行！
    catchBig() {
      noise(0.42, 0.18, 0, 480)
      tone(110, 0.38, 'triangle', 0.14, 0, 58)
      const notes = [392, 440, 523.3, 587.3, 784, 880]
      notes.forEach((n, idx) => tone(n, 0.34, 'triangle', 0.085, 0.06 + idx * 0.07))
    },
    // 剑鸣与破招重斩
    slash(big) {
      noise(big ? 0.22 : 0.12, big ? 0.14 : 0.08, 0, big ? 2400 : 1900)
      tone(big ? 1180 : 840, big ? 0.26 : 0.14, 'sawtooth', big ? 0.065 : 0.04, 0, big ? 380 : 320)
    },
    parry() {
      noise(0.32, 0.18, 0, 2800)
      tone(1320, 0.36, 'sawtooth', 0.08, 0, 440)
      tone(220, 0.34, 'triangle', 0.13, 0.02, 82)
      tone(880, 0.48, 'sine', 0.09, 0.08)
    },
    // 顿悟/突破空灵禅钟
    epiphany() {
      tone(523.3, 0.9, 'sine', 0.10, 0)
      tone(784.0, 0.85, 'sine', 0.07, 0.08)
      tone(1046.5, 0.95, 'triangle', 0.05, 0.18)
    },
    // 腾蛇异象先兆：极低沉深渊共鸣 + 远空风哮
    omen() {
      noise(1.2, 0.09, 0, 220)
      tone(72, 1.8, 'sine', 0.12, 0, 52)
      tone(108, 1.5, 'triangle', 0.05, 0.15, 86)
    },
    // 巨兽破水滞后传导至孤舟的深沉涌浪声
    waveSurge() {
      noise(0.95, 0.14, 0, 320)
      tone(88, 0.8, 'sine', 0.09, 0.05, 48)
    },
  }
})()