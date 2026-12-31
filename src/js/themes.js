// 六大东方海外寻仙天象光色与日月轨迹配置
// 铁律：仅夜晚（星夜、暴雨）点亮船首孤灯；太阳从右向左缓缓升起→中天→西沉
const Themes = (() => {
  const ORDER = ['sunrise', 'sun', 'sunset', 'night', 'mist', 'storm']

  const PRESETS = {
    sunrise: {
      label: '日出',
      title: '沧溟 · 破晓日出',
      // 丝滑晨曦过渡：深靛天顶 → 暖紫青中天 → 温润杏金晨霞 → 吸纳晨光的淡青远海
      skyTop: [0.055, 0.115, 0.235],
      skyMid: [0.245, 0.305, 0.405],
      skyLow: [0.84, 0.58, 0.38],
      cloudHi: [0.76, 0.48, 0.28],
      cloudLo: [0.085, 0.115, 0.175],
      mistCol: [0.80, 0.58, 0.42],
      waterFar: [0.34, 0.36, 0.42],
      waterNear: [0.025, 0.068, 0.118],
      crestCol: [1.05, 0.76, 0.42],
      ambCol: [0.14, 0.20, 0.28],
      rimCol: [1.15, 0.72, 0.34],
      sunCol: [1.55, 0.96, 0.44],
      arcPhase: 0.14, // 偏右刚跃出海面，继续向左缓缓升起
      sunSize: 0.029,
      sunGlow: 0.92,
      isMoon: 0,
      lamp: 0.0, // 白昼/日出不亮灯
      farDark: 0.08,
      rain: 0.0,
      mist: 0.46,
      stars: 0.05,
      storm: 0.0,
      wind: 0.48,
      waveAmp: 0.58,
      vig: 0.26,
      dayUI: 0,
    },
    sun: {
      label: '烈日',
      title: '碧海 · 沧溟晴昼',
      // 丝滑晴空碧海：深天青 → 朗晴蔚蓝 → 清浅水天白青 → 通透碧蓝远海
      skyTop: [0.085, 0.285, 0.435],
      skyMid: [0.265, 0.535, 0.655],
      skyLow: [0.64, 0.80, 0.82],
      cloudHi: [0.66, 0.72, 0.70],
      cloudLo: [0.085, 0.175, 0.225],
      mistCol: [0.62, 0.78, 0.80],
      waterFar: [0.24, 0.52, 0.60],
      waterNear: [0.022, 0.135, 0.215],
      crestCol: [0.88, 0.98, 0.94],
      ambCol: [0.22, 0.34, 0.40],
      rimCol: [1.28, 1.22, 0.96],
      sunCol: [1.72, 1.62, 1.28],
      arcPhase: 0.48, // 中天高悬，继续缓缓向西偏移
      sunSize: 0.024,
      sunGlow: 1.0,
      isMoon: 0,
      lamp: 0.0,
      farDark: 0.0,
      rain: 0.0,
      mist: 0.28,
      stars: 0.0,
      storm: 0.0,
      wind: 0.44,
      waveAmp: 0.52,
      vig: 0.18,
      dayUI: 1,
    },
    sunset: {
      label: '日落',
      title: '赤溟 · 鎏金日落',
      // 太阳移至左侧低海平线缓缓西沉：浓醇赤金霞光 + 船身强烈暮色逆光金边
      skyTop: [0.105, 0.058, 0.135],
      skyMid: [0.46, 0.155, 0.135],
      skyLow: [0.96, 0.44, 0.16],
      cloudHi: [0.76, 0.28, 0.11],
      cloudLo: [0.09, 0.035, 0.06],
      mistCol: [0.76, 0.34, 0.16],
      waterFar: [0.36, 0.15, 0.12],
      waterNear: [0.055, 0.024, 0.048],
      crestCol: [1.18, 0.66, 0.26],
      ambCol: [0.14, 0.09, 0.13],
      rimCol: [1.32, 0.58, 0.22],
      sunCol: [1.62, 0.68, 0.22],
      arcPhase: 0.86, // 偏左低垂西沉
      sunSize: 0.031,
      sunGlow: 0.96,
      isMoon: 0,
      lamp: 0.0, // 日落余晖犹存，未入夜不亮灯
      farDark: 0.16,
      rain: 0.0,
      mist: 0.42,
      stars: 0.06,
      storm: 0.0,
      wind: 0.56,
      waveAmp: 0.64,
      vig: 0.34,
      dayUI: 0,
    },
    night: {
      label: '星夜',
      title: '星溟 · 玄夜浮槎',
      skyTop: [0.008, 0.017, 0.048],
      skyMid: [0.022, 0.046, 0.104],
      skyLow: [0.056, 0.102, 0.180],
      cloudHi: [0.044, 0.074, 0.124],
      cloudLo: [0.010, 0.018, 0.034],
      mistCol: [0.076, 0.126, 0.210],
      waterFar: [0.048, 0.088, 0.158],
      waterNear: [0.009, 0.019, 0.046],
      crestCol: [0.58, 0.78, 1.02],
      ambCol: [0.082, 0.122, 0.198],
      rimCol: [0.28, 0.40, 0.60],
      sunCol: [0.54, 0.70, 0.96],
      arcPhase: 0.32, // 皎月自右向中天缓移
      sunSize: 0.027,
      sunGlow: 0.35,
      isMoon: 1,
      lamp: 1.0, // 夜晚亮船首孤灯！
      farDark: 0.24,
      rain: 0.0,
      mist: 0.38,
      stars: 1.0,
      storm: 0.0,
      wind: 0.32,
      waveAmp: 0.50,
      vig: 0.42,
      dayUI: 0,
    },
    mist: {
      label: '雨雾',
      title: '烟溟 · 烟波雨雾',
      skyTop: [0.125, 0.175, 0.205],
      skyMid: [0.225, 0.295, 0.315],
      skyLow: [0.44, 0.51, 0.51],
      cloudHi: [0.17, 0.21, 0.21],
      cloudLo: [0.04, 0.06, 0.07],
      mistCol: [0.46, 0.53, 0.53],
      waterFar: [0.28, 0.35, 0.37],
      waterNear: [0.062, 0.102, 0.125],
      crestCol: [0.68, 0.78, 0.80],
      ambCol: [0.24, 0.31, 0.34],
      rimCol: [0.48, 0.58, 0.60],
      sunCol: [0.56, 0.62, 0.60],
      arcPhase: 0.42,
      sunSize: 0.024,
      sunGlow: 0.25,
      isMoon: 0,
      lamp: 0.0, // 白昼烟雨不亮灯
      farDark: 0.06,
      rain: 0.58,
      mist: 0.96,
      stars: 0.0,
      storm: 0.0,
      wind: 0.46,
      waveAmp: 0.60,
      vig: 0.28,
      dayUI: 1,
    },
    storm: {
      label: '暴雨',
      title: '玄溟 · 暴雨夜航',
      skyTop: [0.015, 0.023, 0.043],
      skyMid: [0.030, 0.046, 0.075],
      skyLow: [0.050, 0.072, 0.106],
      cloudHi: [0.056, 0.084, 0.122],
      cloudLo: [0.018, 0.024, 0.034],
      mistCol: [0.068, 0.096, 0.136],
      waterFar: [0.052, 0.076, 0.112],
      waterNear: [0.010, 0.016, 0.030],
      crestCol: [0.46, 0.62, 0.82],
      ambCol: [0.064, 0.088, 0.132],
      rimCol: [0.10, 0.14, 0.20],
      sunCol: [0.0, 0.0, 0.0],
      arcPhase: 0.30,
      sunSize: 0.0,
      sunGlow: 0.0,
      isMoon: 0,
      lamp: 1.0, // 暴雨暗夜点亮船首孤灯！
      farDark: 0.34,
      rain: 1.0,
      mist: 0.72,
      stars: 0.0,
      storm: 1.0,
      wind: 1.0,
      waveAmp: 1.0,
      vig: 0.50,
      dayUI: 0,
    },
  }

  const VEC3_KEYS = [
    'skyTop', 'skyMid', 'skyLow', 'cloudHi', 'cloudLo', 'mistCol',
    'waterFar', 'waterNear', 'crestCol', 'ambCol', 'rimCol', 'sunCol',
  ]
  const NUM_KEYS = [
    'sunSize', 'sunGlow', 'isMoon', 'lamp', 'farDark',
    'rain', 'mist', 'stars', 'storm', 'wind', 'waveAmp', 'vig',
  ]

  // 天体从右到左的真实弧线轨迹：phase=0 右侧海面升起 → 0.5 中天最高 → 1.0 左侧海面降落
  function sunArcPos(phase, horizonN) {
    const p = Math.max(0.0, Math.min(1.0, phase))
    const x = 0.88 - p * 0.76
    const elev = Math.sin(p * Math.PI) // 0..1..0
    const y = (horizonN - 0.035) - Math.pow(elev, 0.82) * (horizonN - 0.22)
    return [x, y]
  }

  // 根据昼间 phase (0..1) 在 日出 -> 烈日 -> 日落 之间平滑合成连续天色
  function sampleDayCycle(phase) {
    const p = Math.max(0, Math.min(1, phase))
    let a, b, t
    if (p < 0.5) {
      a = PRESETS.sunrise
      b = PRESETS.sun
      t = Math.max(0, Math.min(1, (p - 0.14) / 0.34))
    } else {
      a = PRESETS.sun
      b = PRESETS.sunset
      t = Math.max(0, Math.min(1, (p - 0.50) / 0.36))
    }
    const s = t * t * (3 - 2 * t)
    const out = {
      key: p < 0.28 ? 'sunrise' : p < 0.72 ? 'sun' : 'sunset',
      dayUI: s > 0.45 && p < 0.68 ? 1 : 0,
    }
    out.title = PRESETS[out.key].title
    for (const k of VEC3_KEYS) {
      out[k] = [
        a[k][0] + (b[k][0] - a[k][0]) * s,
        a[k][1] + (b[k][1] - a[k][1]) * s,
        a[k][2] + (b[k][2] - a[k][2]) * s,
      ]
    }
    for (const k of NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * s
    return out
  }

  function clone(key) {
    const p = PRESETS[key] || PRESETS.storm
    const out = {
      key: PRESETS[key] ? key : 'storm',
      label: p.label,
      title: p.title,
      dayUI: p.dayUI,
      sunPos: sunArcPos(p.arcPhase, 0.795),
    }
    for (const k of VEC3_KEYS) out[k] = p[k].slice()
    for (const k of NUM_KEYS) out[k] = p[k]
    return out
  }

  function blendToObj(cur, target, rate) {
    cur.key = target.key || cur.key
    cur.title = target.title || cur.title
    cur.dayUI = target.dayUI
    for (const k of VEC3_KEYS) {
      for (let i = 0; i < 3; i++) cur[k][i] += (target[k][i] - cur[k][i]) * rate
    }
    for (const k of NUM_KEYS) cur[k] += (target[k] - cur[k]) * rate
  }

  return { ORDER, PRESETS, sunArcPos, sampleDayCycle, clone, blendToObj }
})()
