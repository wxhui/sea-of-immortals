// 沧溟寻仙 · 腾蛇现世 15 秒四幕巨物演出状态机（先兆 → 慢速破雾 + 滞后巨浪 → 云中凝视 → 沉海退场）
const OmenFX = (() => {
  const S = {
    active: false,
    frozen: false,
    t: 0,
    cooldown: 55, // 航行中偶发异象倒计时（秒）
    surgePlayed: false,
    poemSwitched: false,
    rewardGiven: false,
    // 传给着色器的 4 维演出参数：[天色压暗与水雾先兆, 缓慢破雾抬升(0..1), 淡金双瞳点亮(0..1), 滞后巨浪颠簸(0..1)]
    vec: [0, 0, 0, 0],
  }

  function trigger(manual) {
    if (S.active && !manual) return
    S.active = true
    S.frozen = false
    S.t = 0
    S.surgePlayed = false
    S.poemSwitched = false
    S.rewardGiven = false
    S.cooldown = 72 + Math.random() * 28
    SoundFX.omen()
  }

  function freezeAt(mode) {
    S.active = true
    S.frozen = true
    if (mode === 'rise') {
      S.t = 4.6
      S.vec = [0.85, 0.56, 0.65, 0.6]
    } else {
      S.t = 8.4
      S.vec = [0.95, 1.0, 1.0, 0.25]
    }
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)) }
  function smooth(a, b, x) {
    const u = clamp01((x - a) / (b - a))
    return u * u * (3 - 2 * u)
  }

  function step(dt, dive, hooks) {
    if (S.frozen) {
      if (!S.poemSwitched && hooks && hooks.onPoem) {
        S.poemSwitched = true
        hooks.onPoem('沧溟云开，腾蛇俯首窥凡舟', '异象')
      }
      return S.vec
    }

    if (!S.active) {
      S.vec[0] = 0; S.vec[1] = 0; S.vec[2] = 0; S.vec[3] = 0
      if (dive < 0.25) {
        S.cooldown -= dt
        if (S.cooldown <= 0) trigger(false)
      }
      return S.vec
    }

    S.t += dt
    const t = S.t

    // 幕 1 (0..2.2s): 先兆压暗与远海起沫；幕 2 (2.2..6.8s): 4.6s 极慢破雾升起；
    // 幕 3 (6.8..11.2s): 云中凝视孤舟；幕 4 (11.2..15.2s): 缓缓沉海退场
    const dark = t < 11.2 ? smooth(0.0, 2.2, t) : (1.0 - smooth(11.6, 15.2, t))
    const rise = t < 11.2 ? smooth(2.2, 6.8, t) : (1.0 - smooth(11.2, 14.8, t))
    const eye = t < 11.2 ? smooth(4.4, 6.6, t) : (1.0 - smooth(11.2, 12.6, t))

    // 滞后反馈：先兆轻颠(1.0s) + 破水后滞后 1.2s 的巨浪传导大起伏(3.4s..6.6s)
    const preBob = Math.exp(-Math.pow((t - 1.1) / 0.65, 2)) * 0.35
    const mainSwell = Math.exp(-Math.pow((t - 4.4) / 1.35, 2)) * 1.0
    const swell = clamp01(preBob + mainSwell)

    if (!S.surgePlayed && t >= 3.35) {
      S.surgePlayed = true
      SoundFX.waveSurge()
    }
    if (!S.poemSwitched && t >= 5.6 && hooks && hooks.onPoem) {
      S.poemSwitched = true
      hooks.onPoem('沧溟云开，腾蛇俯首窥凡舟', '异象')
    }
    if (!S.rewardGiven && t >= 7.6 && hooks && hooks.onReward) {
      S.rewardGiven = true
      hooks.onReward()
    }

    S.vec[0] = dark
    S.vec[1] = rise
    S.vec[2] = eye
    S.vec[3] = swell

    if (t >= 15.2) {
      S.active = false
      S.vec = [0, 0, 0, 0]
      if (hooks && hooks.onEnd) hooks.onEnd()
    }
    return S.vec
  }

  return { trigger, freezeAt, step, vec: () => S.vec, isActive: () => S.active }
})()