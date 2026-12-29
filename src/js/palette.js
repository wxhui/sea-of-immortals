// 6 套东方海外寻仙限色盘（融合视频2的 5~6 阶克制版画色带 + 视频1的电影级局部发光色）
// 每个天象定义：6 级从暗到亮的主色阶 c[0..5]、天体位置、体积光色/强度、雨雾雷暴强度与浪高
const Palettes = (() => {
  const PRESETS = {
    sunrise: {
      name: '沧海日出',
      clock: '05:45',
      // 墨青 → 黛蓝 → 青碧 → 霞杏 → 晨金 → 奶白
      c: [
        [15, 23, 38],
        [34, 54, 74],
        [72, 114, 122],
        [182, 140, 118],
        [240, 193, 134],
        [254, 243, 214],
      ],
      sunPos: [0.68, 0.42],
      sunSize: 13,
      isMoon: false,
      stars: 0.18,
      rays: 0.85,
      rayColor: [1.0, 0.82, 0.56],
      bloom: 0.9,
      lantern: 0.88,
      rain: 0.0,
      mist: 0.34,
      storm: 0.0,
      waveAmp: 2.0,
      waterTint: [0.16, 0.30, 0.38],
    },
    sun: {
      name: '碧海烈日',
      clock: '11:20',
      // 致敬视频2晴午青绿版画色盘：深松青 → 孔雀青 → 湖青 → 浅薄荷 → 晴白 → 耀日奶白
      c: [
        [13, 44, 52],
        [24, 92, 102],
        [48, 138, 146],
        [114, 188, 184],
        [200, 234, 218],
        [252, 249, 230],
      ],
      sunPos: [0.36, 0.27],
      sunSize: 15,
      isMoon: false,
      stars: 0.0,
      rays: 0.72,
      rayColor: [0.95, 1.0, 0.88],
      bloom: 0.72,
      lantern: 0.25,
      rain: 0.0,
      mist: 0.12,
      storm: 0.0,
      waveAmp: 1.7,
      waterTint: [0.12, 0.42, 0.46],
    },
    sunset: {
      name: '鎏金日落',
      clock: '17:50',
      // 致敬视频2日落赤金版画色盘：深紫褐 → 砖红陶土 → 焦糖橘 → 杏桃金 → 暖黄 → 奶油白
      c: [
        [34, 18, 28],
        [102, 38, 34],
        [164, 62, 42],
        [222, 114, 58],
        [246, 178, 92],
        [255, 238, 184],
      ],
      sunPos: [0.62, 0.48],
      sunSize: 17,
      isMoon: false,
      stars: 0.1,
      rays: 0.92,
      rayColor: [1.0, 0.68, 0.38],
      bloom: 1.05,
      lantern: 0.95,
      rain: 0.0,
      mist: 0.22,
      storm: 0.0,
      waveAmp: 2.2,
      waterTint: [0.38, 0.16, 0.16],
    },
    night: {
      name: '玄夜星溟',
      clock: '23:15',
      // 致敬视频2晴夜 + 视频1暗夜电影氛围：墨黑蓝 → 午夜藏青 → 沉海蓝 → 雾月蓝 → 浅星蓝 → 奶油月白
      c: [
        [9, 15, 28],
        [18, 31, 56],
        [32, 54, 88],
        [62, 94, 134],
        [136, 170, 198],
        [248, 240, 206],
      ],
      sunPos: [0.56, 0.26],
      sunSize: 14,
      isMoon: true,
      stars: 1.0,
      rays: 0.48,
      rayColor: [0.64, 0.80, 1.0],
      bloom: 1.15,
      lantern: 1.25,
      rain: 0.0,
      mist: 0.24,
      storm: 0.0,
      waveAmp: 1.9,
      waterTint: [0.07, 0.13, 0.24],
    },
    mist: {
      name: '烟波雨雾',
      clock: '08:30',
      // 东方水墨青灰烟雨：墨青灰 → 烟岚青 → 雾青 → 浅银青 → 苍白雾 → 柔白
      c: [
        [22, 31, 38],
        [44, 62, 70],
        [78, 102, 110],
        [124, 148, 152],
        [176, 194, 192],
        [226, 234, 228],
      ],
      sunPos: [0.48, 0.33],
      sunSize: 12,
      isMoon: false,
      stars: 0.0,
      rays: 0.62,
      rayColor: [0.80, 0.90, 0.92],
      bloom: 0.95,
      lantern: 1.15,
      rain: 0.48,
      mist: 0.82,
      storm: 0.0,
      waveAmp: 2.5,
      waterTint: [0.18, 0.26, 0.30],
    },
    storm: {
      name: '暴雨雷霆',
      clock: '01:40',
      // 致敬视频1极地暗夜风暴：漆黑渊蓝 → 铅灰风暴 → 铁青云底 → 冷灰蓝 → 雷隙苍青 → 闪电耀白
      c: [
        [7, 10, 18],
        [17, 23, 36],
        [34, 44, 62],
        [62, 76, 98],
        [118, 138, 162],
        [224, 238, 250],
      ],
      sunPos: [0.72, 0.22],
      sunSize: 10,
      isMoon: true,
      stars: 0.06,
      rays: 1.05,
      rayColor: [0.72, 0.84, 0.98],
      bloom: 1.35,
      lantern: 1.45,
      rain: 1.0,
      mist: 0.56,
      storm: 1.0,
      waveAmp: 5.2,
      waterTint: [0.05, 0.09, 0.16],
    },
  }

  const ORDER = ['sunrise', 'sun', 'sunset', 'night', 'mist', 'storm']

  function cloneState(key) {
    const p = PRESETS[key]
    return {
      key,
      name: p.name,
      clock: p.clock,
      c: p.c.map((rgb) => rgb.slice()),
      sunPos: p.sunPos.slice(),
      sunSize: p.sunSize,
      isMoon: p.isMoon ? 1 : 0,
      stars: p.stars,
      rays: p.rays,
      rayColor: p.rayColor.slice(),
      bloom: p.bloom,
      lantern: p.lantern,
      rain: p.rain,
      mist: p.mist,
      storm: p.storm,
      waveAmp: p.waveAmp,
      waterTint: p.waterTint.slice(),
    }
  }

  function lerp(a, b, k) {
    return a + (b - a) * k
  }

  function blendTowards(cur, targetKey, rate) {
    const p = PRESETS[targetKey]
    cur.key = targetKey
    cur.name = p.name
    cur.clock = p.clock
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        cur.c[i][j] = lerp(cur.c[i][j], p.c[i][j], rate)
      }
    }
    cur.sunPos[0] = lerp(cur.sunPos[0], p.sunPos[0], rate)
    cur.sunPos[1] = lerp(cur.sunPos[1], p.sunPos[1], rate)
    cur.sunSize = lerp(cur.sunSize, p.sunSize, rate)
    cur.isMoon = lerp(cur.isMoon, p.isMoon ? 1 : 0, rate)
    cur.stars = lerp(cur.stars, p.stars, rate)
    cur.rays = lerp(cur.rays, p.rays, rate)
    for (let j = 0; j < 3; j++) {
      cur.rayColor[j] = lerp(cur.rayColor[j], p.rayColor[j], rate)
      cur.waterTint[j] = lerp(cur.waterTint[j], p.waterTint[j], rate)
    }
    cur.bloom = lerp(cur.bloom, p.bloom, rate)
    cur.lantern = lerp(cur.lantern, p.lantern, rate)
    cur.rain = lerp(cur.rain, p.rain, rate)
    cur.mist = lerp(cur.mist, p.mist, rate)
    cur.storm = lerp(cur.storm, p.storm, rate)
    cur.waveAmp = lerp(cur.waveAmp, p.waveAmp, rate)
  }

  return { PRESETS, ORDER, cloneState, blendTowards }
})()
