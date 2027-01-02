// 沧溟寻仙 · 腾蛇现世 15.5 秒动态演出（仰拍压低海平线 → 巨翼振翅盘旋 → 张口蓄焰俯身吐息照亮海面 → 沉云退场）
const OmenFX = (() => {
  const S = {
    active: false,
    frozen: false,
    t: 0,
    cooldown: 55,
    surgePlayed: false,
    poemSwitched: false,
    rewardGiven: false,
    // uOmen: [先兆压暗, 破雾抬升(0..1), 金瞳点亮(0..1), 滞后巨浪(0..1)]
    vec: [0, 0, 0, 0],
    // uOmenEx: [帧号(0..7), 吐息全海面照亮(0..1), 仰拍运镜进度(0..1), 0]
    ex: [0, 0, 0, 0],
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
    if (mode === 'rise' || mode === 'wing') {
      S.t = 5.0
      S.vec = [0.88, 0.92, 0.85, 0.55]
      S.ex = [1, 0.0, 0.95, 0]
    } else if (mode === 'charge') {
      S.t = 7.6
      S.vec = [0.95, 1.0, 1.0, 0.35]
      S.ex = [5, 0.52, 1.0, 0]
    } else if (mode === 'breath' || mode === 'peak') {
      S.t = 8.8
      S.vec = [0.96, 1.0, 1.0, 0.65]
      S.ex = [6, 1.0, 1.0, 0]
    } else {
      S.t = 10.2
      S.vec = [0.92, 1.0, 1.0, 0.2]
      S.ex = [7, 0.25, 1.0, 0]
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
        hooks.onPoem('沧溟云开，腾蛇吐息照孤舟', '异象')
      }
      return S.vec
    }

    if (!S.active) {
      S.vec = [0, 0, 0, 0]
      S.ex = [0, 0, 0, 0]
      if (dive < 0.25) {
        S.cooldown -= dt
        if (S.cooldown <= 0) trigger(false)
      }
      return S.vec
    }

    S.t += dt
    const t = S.t

    // 仰拍运镜：先兆即平滑压低海平线，展开 75% 巨幅天穹；退场时再缓缓摇回
    const tilt = t < 11.4 ? smooth(0.0, 2.6, t) : (1.0 - smooth(11.6, 15.5, t))
    const dark = t < 11.4 ? smooth(0.0, 2.2, t) : (1.0 - smooth(11.8, 15.5, t))
    const rise = t < 11.4 ? smooth(1.6, 5.4, t) : (1.0 - smooth(11.4, 15.0, t))
    const eye = t < 11.4 ? smooth(3.4, 5.4, t) : (1.0 - smooth(11.4, 13.0, t))

    // 8 帧逐帧振翅 + 吐息编排
    let frame = Math.floor(t * 4.6) % 4
    let breath = 0
    if (t >= 6.2 && t < 7.2) {
      frame = 4
      breath = smooth(6.2, 7.2, t) * 0.28
    } else if (t >= 7.2 && t < 8.1) {
      frame = 5
      breath = 0.28 + smooth(7.2, 8.1, t) * 0.34
    } else if (t >= 8.1 && t < 9.8) {
      frame = 6
      breath = 0.85 + 0.15 * Math.sin((t - 8.1) * 18.0)
    } else if (t >= 9.8 && t < 11.2) {
      frame = 7
      breath = (1.0 - smooth(9.8, 11.0, t)) * 0.45
    }

    // 滞后巨浪反馈（破云压浪 + 吐息震浪）
    const preBob = Math.exp(-Math.pow((t - 1.1) / 0.65, 2)) * 0.35
    const mainSwell = Math.exp(-Math.pow((t - 4.2) / 1.35, 2)) * 0.95
    const breathWave = Math.exp(-Math.pow((t - 8.7) / 0.95, 2)) * 0.85
    const swell = clamp01(preBob + mainSwell + breathWave)

    if (!S.surgePlayed && t >= 3.1) {
      S.surgePlayed = true
      SoundFX.waveSurge()
    }
    if (!S.poemSwitched && t >= 5.2 && hooks && hooks.onPoem) {
      S.poemSwitched = true
      hooks.onPoem('沧溟云开，腾蛇吐息照孤舟', '异象')
    }
    if (!S.rewardGiven && t >= 8.2 && hooks && hooks.onReward) {
      S.rewardGiven = true
      hooks.onReward()
    }

    S.vec[0] = dark
    S.vec[1] = rise
    S.vec[2] = eye
    S.vec[3] = swell
    S.ex[0] = frame
    S.ex[1] = breath
    S.ex[2] = tilt
    S.ex[3] = 0

    if (t >= 15.5) {
      S.active = false
      S.vec = [0, 0, 0, 0]
      S.ex = [0, 0, 0, 0]
      if (hooks && hooks.onEnd) hooks.onEnd()
    }
    return S.vec
  }

  return { trigger, freezeAt, step, vec: () => S.vec, ex: () => S.ex, isActive: () => S.active }
})()
