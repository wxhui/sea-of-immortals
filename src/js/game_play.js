// 沧溟寻仙 · 双模式玩法主控（水上修炼顿悟 + 水下 2秒引灵盲盒 / 5秒大货张力 + 6槽人舟卷轴）
const GamePlay = (() => {
  const $ = (id) => document.getElementById(id)
  const P = {
    mode: 'cult', // 'cult' 海面修炼 | 'fish' 海底引灵
    activePanel: null, // null | 'sky' | 'pose' | 'gear'
    castTimer: 0,
    autoTimer: 0,
    qiAccum: 0,
    epiphanyTimer: 9.0,
    epiphanyShown: false,
    tensionActive: false,
    tensionVal: 0.5,
    tensionProg: 0,
    holding: false,
    toastTimer: 0,
    hooks: null,
  }

  function toast(msg, sec = 2.4) {
    const el = $('toastMsg')
    el.textContent = msg
    el.classList.remove('hidden')
    P.toastTimer = sec
  }

  function setVertPoem(text, stamp) {
    if (text) $('vertPoem').textContent = text
    if (stamp) $('seaStamp').textContent = stamp
  }

  function syncTopHud() {
    const s = GameState.S
    const r = GameData.REALMS[s.realm]
    const st = GameState.stats()
    $('realmSeal').textContent = r.seal
    $('realmName').textContent = r.name
    $('powerText').textContent = `战 ${st.power}`
    $('qiFill').style.width = `${Math.min(100, (s.qi / r.needQi) * 100)}%`
    $('baitNum').textContent = `${s.bait}`
    $('stoneNum').textContent = `${s.stone}`
    $('btnAutoFish').classList.toggle('active', s.autoFish)

    if (P.mode === 'fish') {
      $('ctaMainText').textContent = P.tensionActive ? '按住收线' : (P.castTimer > 0 ? '引灵中…' : '起竿引灵')
      $('ctaSubText').textContent = `耗灵饵 1 · 灵竿 ${s.rodLv} 阶`
    } else {
      $('ctaMainText').textContent = '引灵垂钓'
      $('ctaSubText').textContent = '潜海捞珍'
    }
  }

  function renderGearDrawer() {
    const st = GameState.stats()
    $('gearSub').textContent = `攻 ${st.atk} · 血 ${st.hp} · 暴 ${st.crit}% · 闪 ${st.dodge}%`
    const grid = $('gearGrid')
    grid.innerHTML = ''
    for (const slot of GameData.SLOTS) {
      const it = GameState.S.gear[slot.key]
      const tier = GameData.TIERS[it.tier]
      const cell = document.createElement('div')
      cell.className = 'gear-cell'
      cell.style.borderColor = tier.color + '66'
      cell.innerHTML =
        `<div class="gear-cell-slot">${slot.label} · <span style="color:${tier.color}">${tier.name}</span></div>` +
        `<div class="gear-cell-name">${it.name}</div>` +
        `<div class="gear-cell-stat">${GameState.formatStat(it)}</div>`
      grid.appendChild(cell)
    }
    const r = GameData.REALMS[GameState.S.realm]
    $('btnBreak').textContent = GameState.S.qi >= r.needQi ? '渡劫破境' : `修为 ${Math.floor(GameState.S.qi)}/${r.needQi}`
    $('btnRefine').textContent = `祭炼灵竿(${25 * GameState.S.rodLv}石)`
  }

  function showLoot(item) {
    GameState.S.pendingLoot = item
    const tier = GameData.TIERS[item.tier]
    const cur = GameState.S.gear[item.slot]
    const diff = item.power - cur.power
    $('lootTier').textContent = tier.name
    $('lootTier').style.color = tier.color
    $('lootSlot').textContent = item.slotLabel
    $('lootName').textContent = item.name
    $('lootName').style.color = tier.color
    $('lootStat').textContent = GameState.formatStat(item)
    $('lootDiff').textContent = diff > 0 ? `较当前 战力 +${diff}` : (diff < 0 ? `较当前 战力 ${diff}` : '与当前战力相当')
    $('lootDiff').style.color = diff > 0 ? '#78d6a8' : 'rgba(242,232,213,0.62)'
    $('btnMelt').textContent = `化灵 (+${item.qiVal}修)`
    $('lootCard').classList.remove('hidden')
  }

  function hideLoot() {
    $('lootCard').classList.add('hidden')
  }

  function openPanel(name) {
    P.activePanel = P.activePanel === name ? null : name
    $('gearDrawer').classList.toggle('hidden', P.activePanel !== 'gear')
    $('subDrawer').classList.toggle('hidden', P.activePanel !== 'sky' && P.activePanel !== 'pose')
    $('weatherDock').classList.toggle('hidden', P.activePanel !== 'sky')
    $('poseDock').classList.toggle('hidden', P.activePanel !== 'pose')
    if (P.activePanel === 'gear') renderGearDrawer()
  }

  function setMode(mode) {
    P.mode = mode
    document.querySelectorAll('.nav-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === mode)
    })
    if (mode === 'fish') {
      P.epiphanyShown = false
      $('epiphanyOrb').classList.add('hidden')
      if (P.hooks) P.hooks.setPose(3)
      openPanel(null)
    } else {
      P.tensionActive = false
      $('tensionBox').classList.add('hidden')
      hideLoot()
      if (P.hooks) P.hooks.setPose(1) // 海面常态默认盘坐吐纳修炼
    }
    syncTopHud()
  }

  function startCast() {
    if (CombatFX.isActive() || P.tensionActive || P.castTimer > 0) return
    if (GameState.S.pendingLoot) {
      // 自动把未处理旧签化灵，实现极速连点不卡手
      GameState.meltPending()
      hideLoot()
    }
    if (GameState.S.bait <= 0) {
      toast('灵饵已尽，盘坐吐纳或巡海斩妖可复得')
      GameState.S.autoFish = false
      syncTopHud()
      return
    }
    GameState.S.bait -= 1
    GameState.S.totalCatches += 1
    P.castTimer = 1.15 // 1.15 秒疾速起竿节奏，极爽连钓！
    syncTopHud()
  }

  function resolveCast() {
    const roll = Math.random()
    if (roll < 0.06 && GameState.S.totalCatches >= 3) {
      toast('深海异动！鱼妖循灵丝来袭')
      setMode('cult')
      if (P.hooks) P.hooks.setPose(0)
      CombatFX.start('demon', onCombatEnd)
      return
    }
    if (roll < 0.16 && GameState.S.totalCatches >= 2 && !GameState.S.autoFish) {
      // 偶发 5 秒大货拉扯张力博弈
      P.tensionActive = true
      P.tensionVal = 0.5
      P.tensionProg = 0.12
      $('tensionBox').classList.remove('hidden')
      syncTopHud()
      return
    }
    const item = GameData.rollLoot(GameState.S.realm, GameState.S.rodLv, false)
    if (GameState.S.autoFish) {
      const cur = GameState.S.gear[item.slot]
      if (item.power <= cur.power) {
        GameState.S.pendingLoot = item
        GameState.meltPending()
        toast(`托管化灵：${item.name} → 修为 +${item.qiVal}`, 1.4)
        syncTopHud()
        return
      }
      GameState.S.autoFish = false
      toast(`托管钓得极品：${item.name}！`)
    }
    showLoot(item)
    syncTopHud()
  }

  function onCombatEnd(win, enemy) {
    if (P.mode === 'cult' && P.hooks) P.hooks.setPose(1)
    if (win) {
      GameState.S.qi += enemy.qi
      GameState.S.bait = Math.min(GameState.S.maxBait, GameState.S.bait + enemy.bait)
      GameState.S.stone += enemy.stone
      GameState.save()
      toast(`斩杀${enemy.name}！修为+${enemy.qi} · 灵饵+${enemy.bait}`)
    } else {
      toast(`不敌${enemy.name}，借风遁走休整`)
    }
    syncTopHud()
  }

  function claimEpiphany() {
    if (!P.epiphanyShown) return
    P.epiphanyShown = false
    $('epiphanyOrb').classList.add('hidden')
    const wKey = P.hooks ? P.hooks.getWeather() : 'sunrise'
    const poem = GameData.pickPoem(wKey)
    const bonus = Math.round((28 + GameState.S.realm * 32) * (wKey === 'sunrise' || wKey === 'night' ? 1.4 : 1.0))
    GameState.S.qi += bonus
    GameState.S.bait = Math.min(GameState.S.maxBait, GameState.S.bait + 3)
    GameState.save()
    setVertPoem(poem)
    toast(`${poem}（修为 +${bonus}）`, 3.0)
    syncTopHud()
  }

  function bind(hooks) {
    P.hooks = hooks
    GameState.load()
    if (GameState.S.offlineNote) toast(GameState.S.offlineNote, 3.6)

    $('btnMainAction').addEventListener('pointerdown', () => {
      if (P.tensionActive) { P.holding = true; return }
      if (P.mode !== 'fish') { setMode('fish'); startCast() }
      else startCast()
    })
    window.addEventListener('pointerup', () => { P.holding = false })
    window.addEventListener('pointercancel', () => { P.holding = false })

    $('btnEquip').onclick = () => {
      const res = GameState.equipPending()
      hideLoot()
      if (res) toast(`已佩 ${res.equipped.name}（旧物化灵 +${res.bonusQi}）`, 1.8)
      syncTopHud()
      if (P.activePanel === 'gear') renderGearDrawer()
    }
    $('btnMelt').onclick = () => {
      const it = GameState.meltPending()
      hideLoot()
      if (it) toast(`化灵成功：修为 +${it.qiVal} · 灵石 +${it.stoneVal}`, 1.6)
      syncTopHud()
    }
    $('btnAutoFish').onclick = () => {
      GameState.S.autoFish = !GameState.S.autoFish
      if (GameState.S.autoFish && P.mode !== 'fish') setMode('fish')
      toast(GameState.S.autoFish ? '已启《龟息功》托管引灵' : '已停托管引灵', 1.6)
      syncTopHud()
    }
    $('btnBattle').onclick = () => {
      if (P.mode === 'fish') setMode('cult')
      if (P.hooks) P.hooks.setPose(0) // 立姿拔剑迎战
      openPanel(null)
      CombatFX.start(null, onCombatEnd)
    }
    $('parryBtn').onclick = () => CombatFX.triggerParry()
    $('epiphanyOrb').onclick = claimEpiphany
    $('btnCloseGear').onclick = () => openPanel(null)
    $('btnBreak').onclick = () => {
      const r = GameState.tryBreakthrough()
      toast(r.ok ? `天雷淬体！破境踏入【${r.realm.name}】` : r.msg, 2.8)
      if (r.ok && P.hooks) P.hooks.triggerBolt()
      syncTopHud()
      renderGearDrawer()
    }
    $('btnRefine').onclick = () => {
      const r = GameState.tryRefineRod()
      toast(r.ok ? `灵竿升至 ${r.rodLv} 阶，高品爆率提升` : r.msg, 2.2)
      syncTopHud()
      renderGearDrawer()
    }

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.onclick = () => {
        const tab = btn.dataset.tab
        if (tab === 'cult') { setMode('cult'); openPanel('pose') }
        else if (tab === 'fish') { setMode('fish') }
        else if (tab === 'gear') { openPanel('gear') }
        else if (tab === 'sky') { openPanel('sky') }
      }
    })
    syncTopHud()
  }

  function tick(dt, horizonN) {
    CombatFX.step(dt, horizonN)
    if (P.toastTimer > 0) {
      P.toastTimer -= dt
      if (P.toastTimer <= 0) $('toastMsg').classList.add('hidden')
    }
    // 水上修炼态：自然吐纳增进修为 + 偶现日出/星夜顿悟光印
    if (P.mode === 'cult' && !CombatFX.isActive()) {
      P.qiAccum += dt * (2.2 + GameState.S.realm * 2.5)
      if (P.qiAccum >= 1) {
        const add = Math.floor(P.qiAccum)
        P.qiAccum -= add
        GameState.S.qi += add
        syncTopHud()
      }
      if (!P.epiphanyShown) {
        P.epiphanyTimer -= dt
        if (P.epiphanyTimer <= 0) {
          P.epiphanyShown = true
          P.epiphanyTimer = 14 + Math.random() * 8
          const orb = $('epiphanyOrb')
          orb.style.left = `${34 + Math.random() * 34}%`
          orb.style.top = `${30 + Math.random() * 18}%`
          orb.classList.remove('hidden')
        }
      }
    }
    // 水下 1.15 秒疾速起竿计时
    if (P.castTimer > 0) {
      P.castTimer -= dt
      if (P.castTimer <= 0) {
        P.castTimer = 0
        resolveCast()
      }
    }
    // 托管自动连钓
    if (GameState.S.autoFish && P.mode === 'fish' && !P.castTimer && !P.tensionActive && !CombatFX.isActive() && !GameState.S.pendingLoot) {
      P.autoTimer += dt
      if (P.autoTimer >= 0.45) { P.autoTimer = 0; startCast() }
    }
    // 5 秒大货拉扯张力博弈
    if (P.tensionActive) {
      const drift = (Math.sin(performance.now() * 0.005) * 0.28 - 0.34) * dt
      P.tensionVal = Math.max(0.02, Math.min(0.98, P.tensionVal + (P.holding ? 0.62 * dt : 0) + drift))
      const inSafe = P.tensionVal >= 0.28 && P.tensionVal <= 0.72
      P.tensionProg += (inSafe ? 0.26 : -0.10) * dt
      $('tensionNeedle').style.left = `${P.tensionVal * 100}%`
      $('pullFill').style.width = `${Math.max(0, Math.min(100, P.tensionProg * 100))}%`
      if (P.tensionProg >= 1) {
        P.tensionActive = false
        $('tensionBox').classList.add('hidden')
        const loot = GameData.rollLoot(GameState.S.realm, GameState.S.rodLv, true)
        toast('大货出水！得高阶异珍', 2.0)
        showLoot(loot)
        syncTopHud()
      } else if (P.tensionProg <= 0) {
        P.tensionActive = false
        $('tensionBox').classList.add('hidden')
        toast('鱼线松脱，大货潜回深渊', 1.8)
        syncTopHud()
      }
    }
  }

  return { bind, tick, setMode, setVertPoem, syncTopHud }
})()
