// 沧溟寻仙 · 核心数据表（境界、6 槽人舟装备、五阶品级、顿悟诗句、海上敌人）
const GameData = (() => {
  const REALMS = [
    { seal: '武', name: '武道绝巅', needQi: 160, baseAtk: 18, baseHp: 140 },
    { seal: '炼', name: '炼气初期', needQi: 420, baseAtk: 34, baseHp: 240 },
    { seal: '筑', name: '筑基大道', needQi: 980, baseAtk: 64, baseHp: 420 },
    { seal: '金', name: '金丹初成', needQi: 2200, baseAtk: 118, baseHp: 720 },
    { seal: '元', name: '元婴出窍', needQi: 5000, baseAtk: 210, baseHp: 1200 },
    { seal: '仙', name: '沧溟化神', needQi: 12000, baseAtk: 380, baseHp: 2000 },
  ]

  const TIERS = [
    { id: 0, name: '凡品', color: '#dcd4c4', mult: 1.0, qi: 16, stone: 4 },
    { id: 1, name: '灵品', color: '#78d6a8', mult: 1.45, qi: 32, stone: 9 },
    { id: 2, name: '玄品', color: '#6cb8f4', mult: 2.05, qi: 64, stone: 18 },
    { id: 3, name: '仙品', color: '#cc90f6', mult: 2.95, qi: 130, stone: 36 },
    { id: 4, name: '神品', color: '#f5c65b', mult: 4.2, qi: 260, stone: 80 },
  ]

  const SLOTS = [
    { key: 'sword', label: '佩剑', main: 'atk', names: ['百炼铁剑', '寒潭青锋', '惊蛰古剑', '太乙灵剑', '沧溟斩蛟剑'] },
    { key: 'hat', label: '聚灵鱼篓', main: 'dodge', names: ['粗编竹篓', '紫竹符笱', '玄玉水钵', '聚灵玉匣', '纳海仙葫芦'] },
    { key: 'robe', label: '浪客袍', main: 'hp', names: ['风霜布袍', '玄墨剑氅', '踏浪青衫', '太阴法衣', '星河羽袍'] },
    { key: 'art', label: '功法', main: 'counter', names: ['龟息残卷', '长春功残本', '听海吐纳诀', '太乙长春诀', '沧溟问道经'] },
    { key: 'rod', label: '引灵竿', main: 'crit', names: ['老竹钓竿', '青玉引灵竿', '寒铁灵丝竿', '雷击沉木竿', '钓鲲仙竿'] },
    { key: 'lamp', label: '槎首灵灯', main: 'hp', names: ['旧纸渔灯', '碧玉青灯', '冰魄幽蓝灯', '太阴玄紫灯', '鎏金仙火灯'] },
  ]

  const POEMS = {
    sunrise: ['见朝阳破海，龟息初通玄', '一缕紫气东来，剑心自明', '破晓听涛，万念归于一剑'],
    sun: ['碧海无垠，孤舟自载清风', '骄阳照水，内息绵绵如潮'],
    sunset: ['残阳熔金，孤剑独向沧溟', '暮云合璧，收心炼气归元'],
    night: ['星河垂野，孤灯独照长生路', '月落寒渊，龟息吞吐太阴气', '静夜听澜，神识忽觉深渊动'],
    mist: ['烟波锁海，心静则迷雾自开', '细雨敲篷，一念悟得水上剑'],
    storm: ['雷霆破空，以凡躯试天威', '狂风恶浪，唯孤舟与剑不动'],
  }

  const ENEMIES = [
    { name: '东海浪寇', kind: 'pirate', hp: 110, atk: 12, bait: 6, qi: 45, stone: 14 },
    { name: '黑礁海盗', kind: 'pirate', hp: 210, atk: 22, bait: 8, qi: 85, stone: 24 },
    { name: '浅渊鱼妖', kind: 'demon', hp: 360, atk: 34, bait: 10, qi: 150, stone: 40 },
    { name: '玄溟妖蛟', kind: 'demon', hp: 640, atk: 54, bait: 14, qi: 280, stone: 75 },
  ]

  function rand(n) { return Math.floor(Math.random() * n) }

  function rollTier(rodLv, forceHigh) {
    const r = Math.random() + rodLv * 0.045 + (forceHigh ? 0.34 : 0)
    if (r > 1.08) return 4
    if (r > 0.90) return 3
    if (r > 0.66) return 2
    if (r > 0.36) return 1
    return 0
  }

  function rollLoot(realmIdx, rodLv, forceHigh) {
    const slot = SLOTS[rand(SLOTS.length)]
    const tierIdx = rollTier(rodLv, forceHigh)
    const tier = TIERS[tierIdx]
    const scale = (1 + realmIdx * 0.72 + rodLv * 0.16) * tier.mult * (0.9 + Math.random() * 0.24)
    const item = {
      slot: slot.key,
      slotLabel: slot.label,
      tier: tierIdx,
      name: slot.names[Math.min(slot.names.length - 1, tierIdx)],
      atk: 0, hp: 0, crit: 0, dodge: 0, counter: 0,
    }
    if (slot.main === 'atk') { item.atk = Math.round(14 * scale); item.crit = Math.round(3 + tierIdx * 2.5) }
    else if (slot.main === 'hp') { item.hp = Math.round(95 * scale); item.atk = Math.round(4 * scale) }
    else if (slot.main === 'dodge') { item.dodge = Math.round(4 + tierIdx * 3.2); item.hp = Math.round(45 * scale) }
    else if (slot.main === 'crit') { item.crit = Math.round(5 + tierIdx * 3.4); item.atk = Math.round(7 * scale) }
    else { item.counter = Math.round(5 + tierIdx * 3.2); item.hp = Math.round(55 * scale) }
    item.power = item.atk * 4 + Math.round(item.hp * 0.55) + (item.crit + item.dodge + item.counter) * 6
    item.qiVal = Math.round(tier.qi * (1 + realmIdx * 0.45))
    item.stoneVal = Math.round(tier.stone * (1 + realmIdx * 0.35))
    return item
  }

  function pickPoem(weatherKey) {
    const list = POEMS[weatherKey] || POEMS.sunrise
    return list[rand(list.length)]
  }

  function pickEnemy(realmIdx, kind) {
    const maxIdx = Math.min(ENEMIES.length - 1, realmIdx + 1)
    let pool = ENEMIES.slice(0, maxIdx + 1)
    if (kind) pool = pool.filter((e) => e.kind === kind)
    const base = pool[pool.length - 1] || ENEMIES[0]
    const mult = 1 + realmIdx * 0.25
    return {
      name: base.name,
      kind: base.kind,
      maxHp: Math.round(base.hp * mult),
      hp: Math.round(base.hp * mult),
      atk: Math.round(base.atk * mult),
      bait: base.bait,
      qi: Math.round(base.qi * mult),
      stone: Math.round(base.stone * mult),
    }
  }

  return { REALMS, TIERS, SLOTS, rollLoot, pickPoem, pickEnemy }
})()
