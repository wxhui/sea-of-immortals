// 沧溟寻仙 · 修行状态、6 槽人舟装备、化灵突破与离线存档
const GameState = (() => {
  const SAVE_KEY = 'soi_xianxia_save_v1'

  function defaultGear() {
    const g = {}
    for (const s of GameData.SLOTS) {
      g[s.key] = {
        slot: s.key, slotLabel: s.label, tier: 0, name: s.names[0],
        atk: s.key === 'sword' ? 10 : 2,
        hp: s.key === 'robe' || s.key === 'lamp' ? 60 : 20,
        crit: s.key === 'rod' ? 4 : 1,
        dodge: s.key === 'hat' ? 4 : 0,
        counter: s.key === 'art' ? 5 : 0,
        power: 36, qiVal: 16, stoneVal: 4,
      }
    }
    return g
  }

  const S = {
    realm: 0,
    qi: 24,
    bait: 48,
    maxBait: 60,
    stone: 12,
    rodLv: 1,
    totalCatches: 0,
    autoFish: false,
    gear: defaultGear(),
    pendingLoot: null,
    lastSaveTs: Date.now(),
    offlineNote: '',
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY)
      if (!raw) return
      const d = JSON.parse(raw)
      if (typeof d.realm === 'number') S.realm = Math.min(GameData.REALMS.length - 1, Math.max(0, d.realm))
      if (typeof d.qi === 'number') S.qi = Math.max(0, d.qi)
      if (typeof d.bait === 'number') S.bait = Math.max(0, d.bait)
      if (typeof d.stone === 'number') S.stone = Math.max(0, d.stone)
      if (typeof d.rodLv === 'number') S.rodLv = Math.max(1, d.rodLv)
      if (typeof d.totalCatches === 'number') S.totalCatches = d.totalCatches
      if (d.gear) S.gear = Object.assign(defaultGear(), d.gear)
      S.maxBait = 50 + S.rodLv * 10
      // 结算离线挂机修为与灵饵恢复（最多按 8 小时计）
      const mins = Math.min(480, Math.floor((Date.now() - (d.lastSaveTs || Date.now())) / 60000))
      if (mins >= 2) {
        const gainQi = Math.round(mins * (3 + S.realm * 4))
        const gainBait = Math.min(S.maxBait - S.bait, Math.floor(mins / 2))
        S.qi += gainQi
        S.bait += Math.max(0, gainBait)
        S.offlineNote = `离舟 ${mins} 分，龟息吐纳得修为 +${gainQi}` + (gainBait > 0 ? ` · 灵饵 +${gainBait}` : '')
      }
    } catch (_) {}
  }

  function save() {
    S.lastSaveTs = Date.now()
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        realm: S.realm, qi: S.qi, bait: S.bait, stone: S.stone,
        rodLv: S.rodLv, totalCatches: S.totalCatches, gear: S.gear, lastSaveTs: S.lastSaveTs,
      }))
    } catch (_) {}
  }

  function stats() {
    const r = GameData.REALMS[S.realm]
    let atk = r.baseAtk, hp = r.baseHp, crit = 6, dodge = 5, counter = 5
    for (const k in S.gear) {
      const it = S.gear[k]
      atk += it.atk || 0
      hp += it.hp || 0
      crit += it.crit || 0
      dodge += it.dodge || 0
      counter += it.counter || 0
    }
    const power = atk * 4 + Math.round(hp * 0.55) + (crit + dodge + counter) * 6
    return { atk, hp, crit: Math.min(65, crit), dodge: Math.min(55, dodge), counter: Math.min(55, counter), power }
  }

  function equipPending() {
    if (!S.pendingLoot) return null
    const next = S.pendingLoot
    const prev = S.gear[next.slot]
    S.gear[next.slot] = next
    S.pendingLoot = null
    // 换下的旧物自动微化灵，绝不浪费
    const bonusQi = Math.round((prev.qiVal || 10) * 0.6)
    S.qi += bonusQi
    save()
    return { equipped: next, bonusQi }
  }

  function meltPending() {
    if (!S.pendingLoot) return null
    const it = S.pendingLoot
    S.pendingLoot = null
    S.qi += it.qiVal
    S.stone += it.stoneVal
    save()
    return it
  }

  function tryBreakthrough() {
    const cur = GameData.REALMS[S.realm]
    if (S.realm >= GameData.REALMS.length - 1) return { ok: false, msg: '已臻沧溟化神之境' }
    if (S.qi < cur.needQi) return { ok: false, msg: `修为尚缺 ${Math.ceil(cur.needQi - S.qi)}` }
    S.qi -= cur.needQi
    S.realm += 1
    S.bait = Math.min(S.maxBait, S.bait + 16)
    save()
    return { ok: true, realm: GameData.REALMS[S.realm] }
  }

  function tryRefineRod() {
    const cost = 25 * S.rodLv
    if (S.stone < cost) return { ok: false, msg: `祭炼灵竿需灵石 ${cost}` }
    S.stone -= cost
    S.rodLv += 1
    S.maxBait = 50 + S.rodLv * 10
    S.bait = Math.min(S.maxBait, S.bait + 10)
    save()
    return { ok: true, rodLv: S.rodLv, cost }
  }

  function formatStat(it) {
    const parts = []
    if (it.atk) parts.push(`攻+${it.atk}`)
    if (it.hp) parts.push(`血+${it.hp}`)
    if (it.crit) parts.push(`暴+${it.crit}%`)
    if (it.dodge) parts.push(`闪+${it.dodge}%`)
    if (it.counter) parts.push(`反+${it.counter}%`)
    return parts.join(' · ')
  }

  return { S, load, save, stats, equipPending, meltPending, tryBreakthrough, tryRefineRod, formatStat }
})()
