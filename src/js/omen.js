// 沧溟寻仙 · 腾蛇远空漠然路过演出（18 秒：随机从左→右或右→左缓缓振翅掠过万里云海，根本不曾留意孤舟）
const OmenFX = (() => {
  const S = {
    active: false,
    frozen: false,
    t: 0,
    dir: 1, // +1 从左往右飞掠, -1 从右往左飞掠
    cooldown: 55,
    surgePlayed: false,
    poemSwitched: false,
    rewardGiven: false,
    // uOmen: [远空氛围微暗(0..1), 飞掠横向进度(0..1), 侧瞳微光(0..1), 尾风余波微颠(0..1)]
    vec: [0, 0, 0, 0],
    // uOmenEx: [振翅帧号(0..3), 飞行方向(+1/-1), 克制微仰运镜(0..1), 0]
    ex: [0, 1, 0, 0],
  }

  function trigger(manual) {
    if (S.active && !manual) return
    S.active = true
    S.frozen = false
    S.t = 0
    S.dir = Math.random() < 0.5 ? 1 : -1
    S.surgePlayed = false
    S.poemSwitched = false
    S.rewardGiven = false
    S.cooldown = 72 + Math.random() * 28
    SoundFX.omen()
  }

  function freezeAt(mode) {
    S.active = true
    S.frozen = true
    if (mode === 'left' || mode === 'rise') {
      S.dir = 1
      S.vec = [0.55, 0.30, 0.85, 0.2]
      S.ex = [0, 1, 0.85, 0]
    } else if (mode === 'mid' || mode === 'wing' || mode === 'peak') {
      S.dir = 1
      S.vec = [0.60, 0.52, 0.90, 0.45]
      S.ex = [1, 1, 1.0, 0]
    } else if (mode === 'right') {
      S.dir = 1
      S.vec = [0.50, 0.76, 0.80, 0.25]
      S.ex = [2, 1, 0.85, 0]
    } else {
      // 从右往左飞掠（镜像验证）
      S.dir = -1
      S.vec = [0.58, 0.48, 0.90, 0.40]
      S.ex = [3, -1, 1.0, 0]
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
        hooks.onPoem('长风万里云海阔，腾蛇过境不曾留', '异象')
      }
      return S.vec
    }

    if (!S.active) {
      S.vec = [0, 0, 0, 0]
      S.ex = [0, S.dir, 0, 0]
      if (dive < 0.25) {
        S.cooldown -= dt
        if (S.cooldown <= 0) trigger(false)
      }
      return S.vec
    }

    S.t += dt
    const t = S.t
    const DUR = 18.0

    // 克制微暗与柔和微仰（海平线仅轻柔下移少许，绝不夸张抢戏）
    const dark = (t < 13.5 ? smooth(0.0, 3.0, t) : (1.0 - smooth(13.5, DUR, t))) * 0.62
    const tilt = t < 13.2 ? smooth(0.0, 3.2, t) : (1.0 - smooth(13.2, DUR, t))
    // 匀速从容横穿整个天际（1.0s 现身云端 -> 17.0s 彻底隐入另一侧云海）
    const progress = clamp01((t - 1.0) / 16.0)
    const eye = smooth(1.5, 4.0, t) * (1.0 - smooth(14.5, 17.0, t))
    // 2.6 fps 极沉缓巨翼拍打（扇得越慢，体型越显遮天蔽日！）
    const frame = Math.floor(t * 2.6) % 4
    // 掠过中天约 1.5s 后才传来的轻微延迟尾风余波
    const swell = Math.exp(-Math.pow((t - 10.2) / 2.2, 2)) * 0.55

    if (!S.surgePlayed && t >= 8.2) {
      S.surgePlayed = true
      SoundFX.waveSurge()
    }
    if (!S.poemSwitched && t >= 4.2 && hooks && hooks.onPoem) {
      S.poemSwitched = true
      hooks.onPoem('长风万里云海阔，腾蛇过境不曾留', '异象')
    }
    if (!S.rewardGiven && t >= 10.5 && hooks && hooks.onReward) {
      S.rewardGiven = true
      hooks.onReward()
    }

    S.vec[0] = dark
    S.vec[1] = progress
    S.vec[2] = eye
    S.vec[3] = swell
    S.ex[0] = frame
    S.ex[1] = S.dir
    S.ex[2] = tilt
    S.ex[3] = 0

    if (t >= DUR) {
      S.active = false
      S.vec = [0, 0, 0, 0]
      S.ex = [0, S.dir, 0, 0]
      if (hooks && hooks.onEnd) hooks.onEnd()
    }
    return S.vec
  }

  return { trigger, freezeAt, step, vec: () => S.vec, ex: () => S.ex, isActive: () => S.active }
})()
