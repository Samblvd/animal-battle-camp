// =========================================================================
// 3. DETERMINISTIC MULTI-SCENARIO SIMULATION ENGINE (30 LEVELS + FREE ROYALE)
// =========================================================================
const state = {
  // Campaign progression (persisted in localStorage)
  currentLevelId: 1,
  completedLevels: [], // array of level IDs [1, 2, ...]
  seenChapterLessons: [], // array of chapter IDs [1..6] whose 30s intro was shown
  seenLabGuides: [],      // array of unlocked lab keys ["workshop", "lab", "evo"] whose 30s tutorial was dismissed
  completedChallenges: [], // array of post-L30 research challenge badge IDs
  activeSyncMatchMeta: null,
  view: "level",       // "level" | "arena" | "workshop" | "award"
  mode: "level_battle",// "level_battle" | "warmup" | "royale"
  activeLevelBattle: null,

  // Simulation runtime
  headless: false,
  running: false,
  paused: false,
  speedMul: 1,
  royaleRound: 0,
  seed: 2026,
  lastWarmupSeed: 202608,
  rng: createRNG(2026),
  biomeIdx: 0,
  time: 0,
  maxMatchTime: 999,
  accum: 0,
  shake: 0,
  zone: { x: WORLD_W / 2, y: WORLD_H / 2, radius: 760, minRadius: 60 },
  warriors: [],
  orbs: [],
  powerups: [],
  powerupTimer: 4,
  bullets: [],
  particles: [],
  floatTexts: [],
  skillWaves: [],
  decos: [],
  feed: [],
  inspectedId: null,
  bannerTimer: null,
  matchOver: false,
  suddenDeathBerserk: false,
  victoryPendingTimer: 0,
  eliminationsOrder: [],
  previewBounce: 0,

  // Player profile & strategy
  playerName: "干饭大橘",
  selectedAnimalId: "cat",
  playerStats: { ...ANIMALS[0].stats },
  playerStrategyText: "",
  playerSkillTrigger: "hp_65",
  playerSkillRange: null,
  playerRulesSource: "local",
  playerRules: [],
  blockDraftRules: [],
  playerGuesses: [],
  progressRev: 0,
  bestRank: null,
  bestSurv: 0,
  lastWarmupSurv: null,
  levelFails: {},
  stageQuizScores: {},
  studentNote: "",

  // Transient per-level interactive state
  levelDraftRules: [],
  levelDraftSkill: "spam",
  levelDraftEditVals: {},
  levelDraftGuess: null
};

function currentBiome() { return BIOMES[state.biomeIdx]; }
function rand(a, b) { return a + state.rng() * (b - a); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function getTier(xp) {
  let t = EVO_TIERS[0];
  for (const x of EVO_TIERS) if (xp >= x.xp) t = x;
  const top = EVO_TIERS[EVO_TIERS.length - 1];
  if (xp > top.xp) {
    const extra = Math.floor((xp - top.xp) / 220);
    if (extra > 0) {
      return {
        lv: top.lv + extra,
        xp: top.xp + extra * 220,
        name: `超神巨兽+${extra}`,
        radius: Math.min(48, top.radius + extra * 1.5),
        dmgMul: Number((top.dmgMul + extra * 0.14).toFixed(2)),
        hpBonus: top.hpBonus + extra * 120
      };
    }
  }
  return t;
}
function formatTime(sec) { const s = Math.max(0, Math.floor(sec)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }
function warriorPower(w) { return (w.hp / w.maxHp) * (w.stats.atk * 1.4 + w.stats.def * 1.1) * (1 + (w.level - 1) * 0.35); }

function computeMatchRanking(warriors = state.warriors, eliminationsOrder = state.eliminationsOrder) {
  const alive = warriors.filter(w => w.alive).sort((a, b) =>
    (b.kills * 150 + b.xp * 2.2 + (b.hp / Math.max(1, b.maxHp)) * 100) -
    (a.kills * 150 + a.xp * 2.2 + (a.hp / Math.max(1, a.maxHp)) * 100)
  );
  return [...alive, ...[...eliminationsOrder].reverse()];
}

function withSavedSimulationState(fn) {
  const saved = {
    headless: state.headless,
    mode: state.mode,
    activeLevelBattle: state.activeLevelBattle,
    biomeIdx: state.biomeIdx,
    running: state.running,
    paused: state.paused,
    matchOver: state.matchOver,
    suddenDeathBerserk: state.suddenDeathBerserk,
    victoryPendingTimer: state.victoryPendingTimer,
    warriors: state.warriors,
    orbs: state.orbs,
    powerups: state.powerups,
    powerupTimer: state.powerupTimer,
    bullets: state.bullets,
    eliminationsOrder: state.eliminationsOrder,
    time: state.time,
    maxMatchTime: state.maxMatchTime,
    zone: state.zone,
    seed: state.seed,
    rng: state.rng
  };
  try {
    return fn();
  } finally {
    Object.assign(state, saved);
  }
}

const RANDOM_POWERUPS = [
  { id: "speed",   icon: "⚡", name: "闪电鞋",   color: "#f59e0b", desc: "极速狂飙 5 秒" },
  { id: "shield",  icon: "🛡️", name: "金钟罩",   color: "#0ea5e9", desc: "护盾减伤 + 回血 25%" },
  { id: "rage",    icon: "🌶️", name: "超级辣椒", color: "#ef4444", desc: "喷火暴走 5.5 秒" },
  { id: "magnet",  icon: "🧲", name: "吸星大法", color: "#8b5cf6", desc: "吸光周围全部零食" },
  { id: "bomb",    icon: "💣", name: "烟花炸弹", color: "#ec4899", desc: "炸飞重伤周围敌人" },
  { id: "stealth", icon: "👻", name: "隐身斗篷", color: "#6366f1", desc: "隐身 4.5 秒偷袭" },
  { id: "mega_xp", icon: "🍄", name: "超级蘑菇", color: "#f97316", desc: "暴涨 +120 经验直冲巨兽" },
  { id: "freeze",  icon: "❄️", name: "寒冰风暴", color: "#06b6d4", desc: "冰冻周围 380px 对手 3 秒" },
  { id: "blink",   icon: "🌀", name: "救命传送", color: "#10b981", desc: "瞬移安全圈中心 + 回血 30%" },
  { id: "nova",    icon: "🌟", name: "星弹烟花", color: "#eab308", desc: "16 方向彩虹星弹齐发" }
];

function spawnRandomPowerup() {
  const b = currentBiome();
  const pick = RANDOM_POWERUPS[Math.floor(state.rng() * RANDOM_POWERUPS.length)];
  const a = rand(0, Math.PI * 2);
  const maxR = Math.min(b.noStorm ? 560 : Math.max(80, state.zone.radius * 0.8), 560);
  const r = Math.sqrt(state.rng()) * maxR;
  state.powerups.push({
    ...pick,
    x: clamp(state.zone.x + Math.cos(a) * r, 70, WORLD_W - 70),
    y: clamp(state.zone.y + Math.sin(a) * r, 70, WORLD_H - 70),
    radius: 17,
    pulse: rand(0, Math.PI * 2),
    life: 24
  });
}

function applyRandomPowerup(w, pu, alive) {
  const b = currentBiome(), tier = getTier(w.xp);
  if (pu.id === "speed") {
    w.speedBoostT = Math.max(w.speedBoostT, 5.0);
    addSkillWave(w.x, w.y, 95, pu.color);
  } else if (pu.id === "shield") {
    w.shieldT = Math.max(w.shieldT, 5.0);
    w.hp = Math.min(w.maxHp, w.hp + Math.round(w.maxHp * 0.25));
    addSkillWave(w.x, w.y, 100, pu.color);
  } else if (pu.id === "rage") {
    w.rageT = Math.max(w.rageT, 5.5);
    w.speedBoostT = Math.max(w.speedBoostT, 3.0);
    addSkillWave(w.x, w.y, 115, pu.color);
  } else if (pu.id === "magnet") {
    addSkillWave(w.x, w.y, 280, pu.color);
    for (const orb of state.orbs) {
      if (dist(w, orb) < 460) {
        orb.x = w.x + (orb.x - w.x) * 0.08;
        orb.y = w.y + (orb.y - w.y) * 0.08;
      }
    }
  } else if (pu.id === "bomb") {
    const boomDmg = (45 + w.stats.atk * 4.2) * tier.dmgMul * b.dmgMul * (state.suddenDeathBerserk ? 4 : 1);
    addSkillWave(w.x, w.y, 250, pu.color);
    if (!state.headless) state.shake = Math.max(state.shake, 11);
    for (const o of alive) {
      if (o.id === w.id || !o.alive) continue;
      if (dist(w, o) < 250) {
        const ang = Math.atan2(o.y - w.y, o.x - w.x);
        o.vx += Math.cos(ang) * 500; o.vy += Math.sin(ang) * 500;
        o.hp -= boomDmg; o.hitFlash = 1; o.lastHitTime = state.time; w.damageDealt += boomDmg;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
  } else if (pu.id === "stealth") {
    w.stealthT = Math.max(w.stealthT, 4.5);
    w.speedBoostT = Math.max(w.speedBoostT, 2.5);
    addSkillWave(w.x, w.y, 105, pu.color);
  } else if (pu.id === "mega_xp") {
    grantXp(w, 120, Math.round(w.maxHp * 0.15));
    addSkillWave(w.x, w.y, 130, pu.color);
  } else if (pu.id === "freeze") {
    addSkillWave(w.x, w.y, 380, pu.color);
    const iceDmg = (14 + w.stats.atk * 1.5) * tier.dmgMul * b.dmgMul * (state.suddenDeathBerserk ? 3 : 1);
    for (const o of alive) {
      if (o.id === w.id || !o.alive) continue;
      if (dist(w, o) < 380) {
        o.slowT = Math.max(o.slowT, 3.2);
        o.hp -= iceDmg; o.hitFlash = 1; o.lastHitTime = state.time; w.damageDealt += iceDmg;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
  } else if (pu.id === "blink") {
    const a = rand(0, Math.PI * 2), rr = rand(20, Math.min(130, Math.max(40, state.zone.radius * 0.45)));
    w.x = clamp(state.zone.x + Math.cos(a) * rr, 50, WORLD_W - 50);
    w.y = clamp(state.zone.y + Math.sin(a) * rr, 50, WORLD_H - 50);
    w.hp = Math.min(w.maxHp, w.hp + Math.round(w.maxHp * 0.30));
    w.shieldT = Math.max(w.shieldT, 2.2);
    addSkillWave(w.x, w.y, 120, pu.color);
  } else if (pu.id === "nova") {
    const starDmg = (20 + w.stats.atk * 2.2) * tier.dmgMul * b.dmgMul * (state.suddenDeathBerserk ? 4 : 1);
    const colors = ["#f59e0b", "#ec4899", "#38bdf8", "#a855f7", "#22c55e"];
    addSkillWave(w.x, w.y, 140, pu.color);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + w.angle;
      state.bullets.push({
        ownerId: w.id, color: colors[k % colors.length], isPlayer: w.isPlayer,
        x: w.x + Math.cos(a) * (w.radius + 7), y: w.y + Math.sin(a) * (w.radius + 7),
        vx: Math.cos(a) * 440, vy: Math.sin(a) * 440,
        dmg: starDmg, life: 0.95, radius: 7.5
      });
    }
  }
  if (!state.headless) {
    spawnParticles(pu.x, pu.y, [pu.color, "#ffd166", "#ffffff"], 18, 180);
    addFloatText(w.x, w.y - w.radius - 22, `${pu.icon} ${pu.name}!`, pu.color);
    if (typeof addFeed === "function") addFeed(`🎁 <b>${w.name}</b> 捡到了 ${pu.icon}<b>${pu.name}</b>（${pu.desc}）！`, w.isPlayer ? "player" : "evo");
    if (w.isPlayer) sfx.boing();
  }
}

function generateDecos() {
  state.decos = [];
  for (let i = 0; i < 42; i++) {
    state.decos.push({ x: rand(60, WORLD_W - 60), y: rand(60, WORLD_H - 60), s: rand(0.75, 1.35), t: Math.floor(rand(0, 3)) });
  }
}

function createWarrior(id, total, name, speciesId, stats, strategyText, rules, opts = {}) {
  const sp = getAnimal(speciesId);
  const { isPlayer = false, skillTrigger = sp.skill.bestTrigger, x: fixedX = null, y: fixedY = null, initialSkillCd = null, hpOverride = null, startHp = null } = opts;
  const angle = (id / Math.max(1, total)) * Math.PI * 2 + rand(-0.08, 0.08);
  const rad = total <= 8 ? rand(230, 330) : rand(300, 420);
  const x = fixedX !== null ? fixedX : clamp(WORLD_W / 2 + Math.cos(angle) * rad * 1.35, 70, WORLD_W - 70);
  const y = fixedY !== null ? fixedY : clamp(WORLD_H / 2 + Math.sin(angle) * rad * 0.9, 70, WORLD_H - 70);
  const maxHp = hpOverride || (195 + stats.def * 30);

  return {
    id, name, speciesId, isPlayer,
    userKey: opts.userKey || null,
    studentName: opts.studentName || "",
    stats: { ...stats }, strategyText, rules, skillTrigger,
    skillRange: opts.skillRange ? Number(opts.skillRange) : null,
    skillOp: opts.skillOp || "and",
    x, y, vx: 0, vy: 0, angle: rand(0, Math.PI * 2),
    wobble: rand(0, 6.28), mood: "normal",
    hp: startHp !== null ? startHp : maxHp, maxHp, xp: 0, level: 1, radius: EVO_TIERS[0].radius,
    kills: 0, orbsEaten: 0, damageDealt: 0,
    skillsUsed: 0, skillsWasted: 0, skillsEffective: 0,
    alive: true, deathTime: 0, killedBy: "", killedByLevel: 1,
    stormDamageTaken: 0, lastHitTime: -10,
    fireCd: rand(0.25, 0.65),
    skillCd: initialSkillCd !== null ? initialSkillCd : rand(2.2, Math.min(5.0, sp.skill.cd * 0.5)),
    speedBoostT: 0, stealthT: 0, shieldT: 0, rageT: 0, slowT: 0,
    activeRuleId: null, activeRuleLabel: "准备出发",
    ruleHits: {}, totalTicks: 0,
    hitFlash: 0, roamAngle: rand(0, Math.PI * 2),
    strafeDir: state.rng() < 0.5 ? 1 : -1, strafeTimer: rand(1.4, 3.0)
  };
}

function addSkillWave(x, y, maxR, color) { if (state.headless) return; state.skillWaves.push({ x, y, r: 14, maxR, color, life: 0.45, maxLife: 0.45 }); }
function spawnParticles(x, y, colors, count = 10, speed = 150) {
  if (state.headless) return;
  const arr = Array.isArray(colors) ? colors : [colors];
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2, sp = speed * (0.3 + state.rng() * 0.7);
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: arr[i % arr.length], size: 3 + state.rng() * 3.5, life: 0.3 + state.rng() * 0.38, maxLife: 0.68 });
  }
}
function addFloatText(x, y, text, color = "#33292a") { if (state.headless) return; state.floatTexts.push({ x, y, text, color, life: 1.15, vy: -34 }); }

function spawnOrb(isSuper = false, x = null, y = null, value = null) {
  const b = currentBiome();
  let ox = x, oy = y;
  if (ox === null) {
    const a = rand(0, Math.PI * 2);
    const rFactor = Math.pow(state.rng(), b.centerOrbBias > 0.7 ? 1.55 : 0.52);
    const r = rFactor * Math.min(state.zone.radius * 0.92, 620);
    ox = clamp(state.zone.x + Math.cos(a) * r, 40, WORLD_W - 40);
    oy = clamp(state.zone.y + Math.sin(a) * r, 40, WORLD_H - 40);
  }
  state.orbs.push({ x: ox, y: oy, isSuper, value: value || (isSuper ? 28 : 10), heal: (isSuper ? 44 : 16) * b.healMul, radius: isSuper ? 13 : 8.5, pulse: rand(0, Math.PI * 2) });
}

function getSpeciesDefaultSkillRange(speciesId) {
  if (speciesId === "panda" || speciesId === "dino") return 165;
  if (speciesId === "bear") return 250;
  return 320;
}

function shouldTriggerSkill(w, nearestEnemy, nearestDist) {
  const hpPct = (w.hp / w.maxHp) * 100;
  const trig = w.skillTrigger || "spam";
  if (trig === "none") return false;
  if (trig === "spam" || w.skillOp === "or") return true;
  if (trig === "hp_65") return hpPct < 65;
  if (trig === "enemy_close") {
    const closeDist = w.skillRange && w.skillRange > 0 ? w.skillRange : getSpeciesDefaultSkillRange(w.speciesId);
    return !!(nearestEnemy && nearestDist < closeDist);
  }
  if (trig === "snack_near") {
    let cnt = 0, hasSuper = false;
    for (const orb of state.orbs) { if (dist(w, orb) < 260) { cnt++; if (orb.isSuper) hasSuper = true; } }
    return hasSuper || cnt >= 2;
  }
  return false;
}

function triggerAnimalSkill(w, nearestEnemy, nearestDist, weakestEnemy, aliveWarriors) {
  if (!shouldTriggerSkill(w, nearestEnemy, nearestDist)) return;

  const sp = getAnimal(w.speciesId), b = currentBiome(), tier = getTier(w.xp);
  const hpPct = (w.hp / w.maxHp) * 100;
  const berserkMul = state.suddenDeathBerserk ? 10 : 1;
  const baseDmg = (7 + w.stats.atk * 1.75) * tier.dmgMul * b.dmgMul * berserkMul;
  const isSpam = w.skillTrigger === "spam";
  let effective = false;

  if (w.speciesId === "corgi") {
    w.speedBoostT = 3.2; addSkillWave(w.x, w.y, 70, "#ff9f43");
    effective = !!(nearestEnemy || hpPct < 70);
  } else if (w.speciesId === "cat") {
    const missing = w.maxHp - w.hp, heal = Math.round(w.maxHp * 0.28);
    w.hp = Math.min(w.maxHp, w.hp + heal);
    spawnParticles(w.x, w.y, ["#ff5c8a", "#ffd166", "#ffffff"], 12, 130);
    effective = missing >= w.maxHp * 0.12;
    if (w.isPlayer || state.mode !== "royale") addFloatText(w.x, w.y - w.radius - 18, effective ? `🐟 +${heal} 体力!` : "🐟 满血乱吃鱼干!", effective ? "#18966b" : "#c96a00");
  } else if (w.speciesId === "panda") {
    addSkillWave(w.x, w.y, 150, "#43d9a3");
    for (const o of aliveWarriors) {
      if (o.id === w.id || !o.alive) continue;
      if (dist(w, o) < 155) {
        const ang = Math.atan2(o.y - w.y, o.x - w.x);
        o.vx += Math.cos(ang) * 380; o.vy += Math.sin(ang) * 380; o.slowT = Math.max(o.slowT, 2.0);
        o.hp -= baseDmg * 1.3; o.hitFlash = 1; o.lastHitTime = state.time; w.damageDealt += baseDmg * 1.3; effective = true;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
  } else if (w.speciesId === "fox") {
    const baseA = nearestEnemy ? Math.atan2(nearestEnemy.y - w.y, nearestEnemy.x - w.x) : w.angle;
    [-0.22, 0, 0.22].forEach(off => {
      const a = baseA + off;
      state.bullets.push({ ownerId: w.id, color: "#ff7849", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 6), y: w.y + Math.sin(a) * (w.radius + 6), vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, dmg: baseDmg * 0.95, life: 0.85, radius: 6.5 });
    });
    effective = !!(nearestEnemy && nearestDist < 340);
  } else if (w.speciesId === "bunny") {
    const awayA = nearestEnemy ? Math.atan2(w.y - nearestEnemy.y, w.x - nearestEnemy.x) : w.angle;
    spawnParticles(w.x, w.y, ["#ffadc6", "#ffffff", "#ffd166"], 12, 140);
    w.x = clamp(w.x + Math.cos(awayA) * 155, 35, WORLD_W - 35); w.y = clamp(w.y + Math.sin(awayA) * 155, 35, WORLD_H - 35);
    addSkillWave(w.x, w.y, 75, "#ffadc6");
    effective = !!(nearestEnemy && nearestDist < 220) || hpPct < 65;
  } else if (w.speciesId === "duck") {
    let pulled = 0;
    for (const orb of state.orbs) { if (dist(w, orb) < 265) { orb.x = w.x + (orb.x - w.x) * 0.12; orb.y = w.y + (orb.y - w.y) * 0.12; pulled++; } }
    addSkillWave(w.x, w.y, 240, "#ffd447"); effective = pulled > 0;
  } else if (w.speciesId === "bear") {
    const a = nearestEnemy ? Math.atan2(nearestEnemy.y - w.y, nearestEnemy.x - w.x) : w.angle;
    state.bullets.push({ ownerId: w.id, color: "#ffb703", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 8), y: w.y + Math.sin(a) * (w.radius + 8), vx: Math.cos(a) * 390, vy: Math.sin(a) * 390, dmg: baseDmg * 2.35, life: 0.72, radius: 12, knock: 320, slow: 1.8 });
    effective = !!(nearestEnemy && nearestDist < 275);
  } else if (w.speciesId === "penguin") {
    const a = nearestEnemy ? Math.atan2(nearestEnemy.y - w.y, nearestEnemy.x - w.x) : w.angle;
    state.bullets.push({ ownerId: w.id, color: "#5ec0ff", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 7), y: w.y + Math.sin(a) * (w.radius + 7), vx: Math.cos(a) * 410, vy: Math.sin(a) * 410, dmg: baseDmg * 1.35, life: 0.95, radius: 10, slow: 2.8, freezeFx: true });
    effective = !!(nearestEnemy && nearestDist < 360);
  } else if (w.speciesId === "raccoon") {
    w.stealthT = 3.2; const missing = w.maxHp - w.hp;
    w.hp = Math.min(w.maxHp, w.hp + Math.round(w.maxHp * 0.12));
    spawnParticles(w.x, w.y, ["#43d9a3", "#a5e887", "#ffffff"], 12, 130);
    effective = !!(nearestEnemy && nearestDist < 240) || missing > w.maxHp * 0.15;
  } else if (w.speciesId === "frog") {
    const target = weakestEnemy || nearestEnemy;
    const a = target ? Math.atan2(target.y - w.y, target.x - w.x) : w.angle;
    state.bullets.push({ ownerId: w.id, color: "#72efdd", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 8), y: w.y + Math.sin(a) * (w.radius + 8), vx: Math.cos(a) * 285, vy: Math.sin(a) * 285, dmg: baseDmg * 1.75, life: 1.7, radius: 11, homingId: target ? target.id : null });
    effective = !!target;
  } else if (w.speciesId === "hedge") {
    w.shieldT = 3.5; addSkillWave(w.x, w.y, 110, "#dda15e");
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; state.bullets.push({ ownerId: w.id, color: "#8d6346", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 5), y: w.y + Math.sin(a) * (w.radius + 5), vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, dmg: baseDmg * 1.05, life: 0.55, radius: 5.5 }); }
    effective = !!(nearestEnemy && nearestDist < 220) || hpPct < 75;
  } else if (w.speciesId === "dino") {
    w.rageT = 3.5; addSkillWave(w.x, w.y, 140, "#ff5c8a");
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + w.angle; state.bullets.push({ ownerId: w.id, color: "#ff5c8a", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 6), y: w.y + Math.sin(a) * (w.radius + 6), vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, dmg: baseDmg * 1.15, life: 0.6, radius: 7.5 }); }
    effective = !!(nearestEnemy && nearestDist < 230);
  } else if (w.speciesId === "pikachu") {
    addSkillWave(w.x, w.y, 165, "#ffe600");
    let hit = false;
    for (const o of aliveWarriors) {
      if (o.id === w.id || o.stealthT > 0) continue;
      if (dist(w, o) < 165) {
        hit = true; o.slowT = 2.2; o.hp -= baseDmg * 1.15; o.hitFlash = 1; o.lastHitTime = state.time;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
    effective = hit;
  } else if (w.speciesId === "ultraman") {
    const a = nearestEnemy ? Math.atan2(nearestEnemy.y - w.y, nearestEnemy.x - w.x) : w.angle;
    [-0.1, 0, 0.1].forEach(off => {
      state.bullets.push({ ownerId: w.id, color: "#38bdf8", isPlayer: w.isPlayer, x: w.x + Math.cos(a + off) * (w.radius + 8), y: w.y + Math.sin(a + off) * (w.radius + 8), vx: Math.cos(a + off) * 520, vy: Math.sin(a + off) * 520, dmg: baseDmg * 0.95, life: 0.95, radius: 7 });
    });
    addSkillWave(w.x, w.y, 85, "#38bdf8");
    effective = !!(nearestEnemy && nearestDist < 340);
  } else if (w.speciesId === "wukong") {
    w.speedBoostT = 2.0; addSkillWave(w.x, w.y, 150, "#ffd166");
    let hit = false;
    for (const o of aliveWarriors) {
      if (o.id === w.id || o.stealthT > 0) continue;
      const d = dist(w, o);
      if (d < 150) {
        hit = true;
        const a = Math.atan2(o.y - w.y, o.x - w.x);
        o.vx += Math.cos(a) * 380; o.vy += Math.sin(a) * 380;
        o.hp -= baseDmg * 1.05; o.hitFlash = 1; o.lastHitTime = state.time;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
    effective = hit;
  } else if (w.speciesId === "doraemon") {
    const a = nearestEnemy ? Math.atan2(w.y - nearestEnemy.y, w.x - nearestEnemy.x) : Math.atan2(state.zone.y - w.y, state.zone.x - w.x);
    w.x = clamp(w.x + Math.cos(a) * 145, 35, WORLD_W - 35);
    w.y = clamp(w.y + Math.sin(a) * 145, 35, WORLD_H - 35);
    const missing = w.maxHp - w.hp;
    const heal = Math.round(w.maxHp * 0.22);
    w.hp = Math.min(w.maxHp, w.hp + heal);
    addSkillWave(w.x, w.y, 90, "#29b6f6");
    effective = missing >= w.maxHp * 0.14 || (nearestEnemy && nearestDist < 220);
  } else if (w.speciesId === "spongebob") {
    w.shieldT = 3.0; addSkillWave(w.x, w.y, 120, "#80deea");
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      state.bullets.push({ ownerId: w.id, color: "#80deea", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 6), y: w.y + Math.sin(a) * (w.radius + 6), vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, dmg: baseDmg * 0.72, life: 0.55, radius: 6.5 });
    }
    effective = !!(nearestEnemy && nearestDist < 240) || w.hp < w.maxHp * 0.75;
  } else if (w.speciesId === "godzilla") {
    w.rageT = 3.5; addSkillWave(w.x, w.y, 150, "#00e5ff");
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + w.angle;
      state.bullets.push({ ownerId: w.id, color: "#00e5ff", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 6), y: w.y + Math.sin(a) * (w.radius + 6), vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, dmg: baseDmg * 1.15, life: 0.65, radius: 8 });
    }
    effective = !!(nearestEnemy && nearestDist < 240);
  } else if (w.speciesId === "teacher_li") {
    // Overpowered Teacher Boss: 12-way golden laser burst + knockback + heal!
    w.hp = Math.min(w.maxHp, w.hp + Math.round(w.maxHp * 0.18));
    addSkillWave(w.x, w.y, 200, "#f59e0b");
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + w.angle;
      state.bullets.push({ ownerId: w.id, color: "#f59e0b", isPlayer: w.isPlayer, x: w.x + Math.cos(a) * (w.radius + 6), y: w.y + Math.sin(a) * (w.radius + 6), vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, dmg: baseDmg * 1.35, life: 0.85, radius: 8 });
    }
    for (const o of aliveWarriors) {
      if (o.id === w.id || o.stealthT > 0) continue;
      if (dist(w, o) < 200) {
        const a = Math.atan2(o.y - w.y, o.x - w.x);
        o.vx += Math.cos(a) * 420; o.vy += Math.sin(a) * 420;
      }
    }
    effective = true;
  } else if (w.speciesId === "teacher_sun") {
    // Overpowered Teacher Boss: Huge slow/damage domain + shield + rage!
    w.shieldT = 3.5; w.rageT = 4.0;
    addSkillWave(w.x, w.y, 220, "#a855f7");
    for (const o of aliveWarriors) {
      if (o.id === w.id || o.stealthT > 0) continue;
      if (dist(w, o) < 220) {
        o.slowT = 3.0; o.hp -= baseDmg * 1.45; o.hitFlash = 1; o.lastHitTime = state.time;
        if (o.hp <= 0) eliminateWarrior(o, w);
      }
    }
    effective = true;
  }

  w.skillCd = Math.max(1.8, sp.skill.cd * (b.skillCdMul || 1));
  w.skillsUsed++;
  if (effective) w.skillsEffective++;
  else w.skillsWasted++;

  if (w.isPlayer || state.mode !== "royale") {
    if (!effective && isSpam) {
      addFloatText(w.x, w.y - w.radius - 28, `🤪 空放 ${sp.skill.name}!`, "#c96a00");
      if (w.isPlayer) sfx.oops();
    } else if (w.speciesId !== "cat") {
      addFloatText(w.x, w.y - w.radius - 28, `${sp.skill.icon} ${sp.skill.name}!`, "#6334d4");
      if (w.isPlayer) sfx.boing();
    }
  }
}

function evaluateRuleCondition(c, ctx) {
  if (!c || !c.type) return { ok: false, target: null };
  switch (c.type) {
    case "in_storm": return { ok: ctx.inStorm, target: null };
    case "hp_below": return { ok: ctx.hpPct < (c.value ?? 35), target: ctx.nearestEnemy };
    case "hp_above": return { ok: ctx.hpPct >= (c.value ?? 60), target: ctx.nearestEnemy };
    case "time_below": return { ok: ctx.time < (c.value ?? 20), target: null };
    case "time_above": return { ok: ctx.time >= (c.value ?? 30), target: null };
    case "enemies_near_gte": return { ok: ctx.enemiesNearCount >= (c.value ?? 2), target: ctx.nearestEnemy };
    case "alive_lte": return { ok: ctx.aliveCount <= (c.value ?? 5), target: ctx.weakestEnemy || ctx.nearestEnemy };
    case "level_gte": return { ok: ctx.level >= (c.value ?? 3), target: ctx.nearestEnemy };
    case "enemy_dist_lt": return { ok: Boolean(ctx.nearestEnemy && ctx.nearestDist < (c.value ?? 200)), target: ctx.nearestEnemy };
    case "orbs_near_gte": return { ok: ctx.orbsNearCount >= (c.value ?? 3), target: null };
    case "skill_ready": return { ok: ctx.skillReady, target: ctx.nearestEnemy };
    case "weaker_enemy_near": return { ok: Boolean(ctx.weakerEnemy), target: ctx.weakerEnemy };
    case "strong_enemy_near": return { ok: Boolean(ctx.strongestEnemy && ctx.strongestPower > ctx.myPower * 1.15), target: ctx.strongestEnemy };
    case "no_strong_enemy": return { ok: !(ctx.strongestEnemy && ctx.strongestPower > ctx.myPower * 1.15), target: ctx.nearestEnemy };
    case "super_orb_near": return { ok: Boolean(ctx.nearestSuper), target: null };
    case "weak_enemy_near": return { ok: Boolean(ctx.weakestEnemy && ctx.weakestHpPct < (c.value ?? 45)), target: ctx.weakestEnemy };
    case "enemy_near": return { ok: Boolean(ctx.nearestEnemy), target: ctx.nearestEnemy };
    case "orb_near": return { ok: Boolean(ctx.nearestOrb), target: null };
    case "always": return { ok: true, target: null };
    case "not": {
      const sub = evaluateRuleCondition(c.item, ctx);
      return { ok: !sub.ok, target: null };
    }
    case "and": {
      const items = Array.isArray(c.items) ? c.items : [];
      if (!items.length) return { ok: false, target: null };
      let tgt = null;
      for (const it of items) {
        const res = evaluateRuleCondition(it, ctx);
        if (!res.ok) return { ok: false, target: null };
        if (res.target) tgt = res.target;
      }
      return { ok: true, target: tgt };
    }
    default: return { ok: false, target: null };
  }
}

function evaluateAndSteer(w, dt, aliveWarriors) {
  const b = currentBiome();
  const vision = (155 + w.stats.vis * 34) * b.visionMul;
  const shootRange = (135 + w.stats.vis * 24) * Math.max(0.76, b.visionMul);
  const speedMod = (w.speedBoostT > 0 ? 1.55 : 1) * (w.slowT > 0 ? 0.48 : 1);
  const maxSpeed = (88 + w.stats.spd * 18) * b.speedMul * speedMod;
  const isNoStormNow = Boolean(b.noStorm && state.mode !== "level_battle");
  const distToCenter = Math.hypot(w.x - state.zone.x, w.y - state.zone.y);
  const inStormRisk = isNoStormNow ? false : (distToCenter > state.zone.radius - 32);
  const hpPct = (w.hp / w.maxHp) * 100;
  const bKind = state.activeLevelBattle?.kind;

  if (w.speedBoostT > 0) w.speedBoostT = Math.max(0, w.speedBoostT - dt);
  if (w.stealthT > 0) w.stealthT = Math.max(0, w.stealthT - dt);
  if (w.shieldT > 0) w.shieldT = Math.max(0, w.shieldT - dt);
  if (w.rageT > 0) w.rageT = Math.max(0, w.rageT - dt);
  if (w.slowT > 0) w.slowT = Math.max(0, w.slowT - dt);
  if (w.skillCd > 0) w.skillCd = Math.max(0, w.skillCd - dt);
  if (state.time - w.lastHitTime > 3.8 && w.hp < w.maxHp && !inStormRisk && bKind !== "drowning_cat" && bKind !== "spam_bear" && bKind !== "heal_cat_duel" && bKind !== "three_bears") {
    w.hp = Math.min(w.maxHp, w.hp + 4.8 * dt);
  }

  let nearestEnemy = null, nearestDist = Infinity, weakestEnemy = null, weakestHpPct = Infinity;
  let strongestEnemy = null, strongestPower = -1, weakerEnemy = null, weakerPower = Infinity;
  let enemiesNearCount = 0;
  const myPow = warriorPower(w);
  for (const o of aliveWarriors) {
    if (o.id === w.id || o.stealthT > 0) continue;
    // In three_bears, the 3 chasing bears team up against the player rather than shooting each other!
    if (bKind === "three_bears" && !w.isPlayer && !o.isPlayer) continue;
    const d = dist(w, o);
    if (d <= vision) {
      enemiesNearCount++;
      if (d < nearestDist) { nearestDist = d; nearestEnemy = o; }
      const ohp = (o.hp / o.maxHp) * 100;
      if (ohp < weakestHpPct) { weakestHpPct = ohp; weakestEnemy = o; }
      const opow = warriorPower(o);
      if (opow > strongestPower) { strongestPower = opow; strongestEnemy = o; }
      if (opow < myPow * 0.92 && opow < weakerPower) { weakerPower = opow; weakerEnemy = o; }
    }
  }

  if (w.skillCd <= 0) triggerAnimalSkill(w, nearestEnemy, nearestDist, weakestEnemy, aliveWarriors);

  let nearestOrb = null, nearestOrbDist = Infinity, nearestSuper = null, nearestSuperDist = Infinity;
  let orbsNearCount = 0;
  for (const orb of state.orbs) {
    const d = dist(w, orb);
    if (d <= vision * 1.35) {
      orbsNearCount++;
      if (orb.isSuper && d < nearestSuperDist) { nearestSuperDist = d; nearestSuper = orb; }
      if (d < nearestOrbDist) { nearestOrbDist = d; nearestOrb = orb; }
    }
  }

  const sensorCtx = {
    inStorm: inStormRisk,
    hpPct,
    time: state.time,
    aliveCount: aliveWarriors.length,
    level: w.level,
    myPower: myPow,
    skillReady: w.skillCd <= 0,
    enemiesNearCount,
    nearestEnemy, nearestDist,
    weakestEnemy, weakestHpPct,
    strongestEnemy, strongestPower,
    weakerEnemy,
    orbsNearCount,
    nearestOrb, nearestOrbDist,
    nearestSuper, nearestSuperDist
  };

  let chosen = null, targetEnemy = null;
  for (const rule of w.rules) {
    const res = evaluateRuleCondition(rule.condition, sensorCtx);
    if (res.ok) {
      chosen = rule;
      targetEnemy = res.target;
      break;
    }
  }
  if (!chosen) chosen = w.rules[w.rules.length - 1];

  w.activeRuleId = chosen.id;
  w.activeRuleLabel = chosen.label;
  w.totalTicks++;
  w.ruleHits[chosen.id] = (w.ruleHits[chosen.id] || 0) + 1;

  const act = chosen.action.type;
  w.mood = (act === "idle_daze" || act === "flee_edge" || act === "flee_enemy" || act === "move_center") ? "scared"
    : (act === "chase_weak" || act === "attack_nearest") ? "angry" : "normal";

  let dx = 0, dy = 0, fireTarget = null;
  w.strafeTimer -= dt;
  if (w.strafeTimer <= 0) { w.strafeDir *= -1; w.strafeTimer = rand(1.4, 3.0); }

  if (act === "idle_daze") {
    w.roamAngle += dt * 3.2; dx = Math.cos(w.roamAngle) * 0.25; dy = Math.sin(w.roamAngle) * 0.25;
  } else if (act === "move_center") {
    dx = state.zone.x - w.x; dy = state.zone.y - w.y;
    if (nearestEnemy && nearestDist < shootRange) fireTarget = nearestEnemy;
  } else if (act === "flee_edge") {
    if (nearestEnemy) {
      dx = (w.x - nearestEnemy.x) * 1.4 - (w.y - state.zone.y) * w.strafeDir * 0.45;
      dy = (w.y - nearestEnemy.y) * 1.4 + (w.x - state.zone.x) * w.strafeDir * 0.45;
      if (nearestDist < shootRange * 0.85) fireTarget = nearestEnemy;
    } else {
      const r = Math.max(45, state.zone.radius * 0.78);
      const a = Math.atan2(w.y - state.zone.y, w.x - state.zone.x) + 0.45 * w.strafeDir;
      dx = (state.zone.x + Math.cos(a) * r) - w.x; dy = (state.zone.y + Math.sin(a) * r) - w.y;
    }
  } else if (act === "flee_enemy") {
    const thr = targetEnemy || nearestEnemy;
    if (thr) { dx = w.x - thr.x; dy = w.y - thr.y; if (dist(w, thr) < shootRange * 0.8) fireTarget = thr; }
    else { dx = state.zone.x - w.x; dy = state.zone.y - w.y; }
  } else if (act === "collect_super" && nearestSuper) {
    dx = nearestSuper.x - w.x; dy = nearestSuper.y - w.y;
    if (nearestEnemy && nearestDist < shootRange) fireTarget = nearestEnemy;
  } else if (act === "collect_orb" && nearestOrb) {
    dx = nearestOrb.x - w.x; dy = nearestOrb.y - w.y;
    if (nearestEnemy && nearestDist < shootRange * 0.9) fireTarget = nearestEnemy;
  } else if (act === "chase_weak") {
    const prey = targetEnemy || weakestEnemy || nearestEnemy;
    if (prey) { dx = prey.x - w.x; dy = prey.y - w.y; if (dist(w, prey) <= shootRange * 1.05) fireTarget = prey; }
  } else if (act === "kite_enemy") {
    const foe = targetEnemy || nearestEnemy;
    if (foe) {
      const d = dist(w, foe), opt = shootRange * 0.82;
      const tx = (foe.x - w.x) / (d || 1), ty = (foe.y - w.y) / (d || 1);
      const px = -ty * w.strafeDir, py = tx * w.strafeDir;
      if (d < opt * 0.86) { dx = -tx * 0.85 + px * 0.65; dy = -ty * 0.85 + py * 0.65; }
      else if (d > opt * 1.14) { dx = tx * 0.85 + px * 0.5; dy = ty * 0.85 + py * 0.5; }
      else { dx = px; dy = py; }
      if (d <= shootRange * 1.05) fireTarget = foe;
    }
  } else if (act === "attack_nearest") {
    const foe = targetEnemy || nearestEnemy || aliveWarriors.find(o => o.id !== w.id && o.stealthT <= 0);
    if (foe) { dx = foe.x - w.x; dy = foe.y - w.y; if (dist(w, foe) <= shootRange) fireTarget = foe; }
  } else if (act === "patrol_edge") {
    const r = Math.max(48, state.zone.radius * 0.8);
    const a = Math.atan2(w.y - state.zone.y, w.x - state.zone.x) + 0.35 * w.strafeDir;
    dx = (state.zone.x + Math.cos(a) * r) - w.x; dy = (state.zone.y + Math.sin(a) * r) - w.y;
    if (nearestEnemy && nearestDist < shootRange * 0.9) fireTarget = nearestEnemy;
  } else {
    // Honest fallback wandering: relaxed stroll with NO secret storm avoidance and NO free offensive auto-shooting!
    w.roamAngle += rand(-1.4, 1.4) * dt;
    dx = Math.cos(w.roamAngle);
    dy = Math.sin(w.roamAngle);
  }

  if (w.x < 45) dx += 1.8; if (w.x > WORLD_W - 45) dx -= 1.8;
  if (w.y < 45) dy += 1.8; if (w.y > WORLD_H - 45) dy -= 1.8;
  const len = Math.hypot(dx, dy) || 1;
  const moveScale = act === "idle_daze" ? 0.22 : (act === "roam_center" ? 0.62 : 1);
  const accel = Math.min(1, dt * 6.5);
  w.vx += ((dx / len) * maxSpeed * moveScale - w.vx) * accel;
  w.vy += ((dy / len) * maxSpeed * moveScale - w.vy) * accel;
  w.x = clamp(w.x + w.vx * dt, 30, WORLD_W - 30);
  w.y = clamp(w.y + w.vy * dt, 30, WORLD_H - 30);
  w.wobble += dt * (4.5 + Math.hypot(w.vx, w.vy) * 0.04);

  if (fireTarget) w.angle = Math.atan2(fireTarget.y - w.y, fireTarget.x - w.x);
  else if (Math.hypot(w.vx, w.vy) > 5) w.angle = Math.atan2(w.vy, w.vx);

  w.fireCd -= dt;
  if (fireTarget && w.fireCd <= 0 && w.stealthT <= 0) {
    const sp = getAnimal(w.speciesId), tier = getTier(w.xp);
    const dmg = (7 + w.stats.atk * 1.75) * tier.dmgMul * b.dmgMul * (w.rageT > 0 ? 1.4 : 1) * (state.suddenDeathBerserk ? 10 : 1);
    const bSpd = 350 + w.stats.vis * 22;
    const leadT = clamp(dist(w, fireTarget) / bSpd, 0, 0.32);
    const ang = Math.atan2(fireTarget.y + fireTarget.vy * leadT * 0.5 - w.y, fireTarget.x + fireTarget.vx * leadT * 0.5 - w.x) + rand(-0.04, 0.04);
    state.bullets.push({ ownerId: w.id, color: sp.proj, isPlayer: w.isPlayer, x: w.x + Math.cos(ang) * (w.radius + 5), y: w.y + Math.sin(ang) * (w.radius + 5), vx: Math.cos(ang) * bSpd, vy: Math.sin(ang) * bSpd, dmg, life: (shootRange * 1.18) / bSpd, radius: w.level >= 4 ? 6.8 : 5.2 });
    w.fireCd = Math.max(0.32, (0.96 - w.stats.spd * 0.025 - w.level * 0.03) / (b.fireRateMul || 1));
    sfx.shoot(w.isPlayer);
  }
}

function grantXp(w, amount, heal) {
  const b = currentBiome(), oldLv = w.level;
  w.xp += amount * b.xpMul;
  const tier = getTier(w.xp);
  if (tier.lv > oldLv) {
    w.level = tier.lv; w.radius = tier.radius;
    const newMax = 195 + w.stats.def * 30 + tier.hpBonus;
    w.hp = Math.min(newMax, w.hp + (newMax - w.maxHp) + 45);
    w.maxHp = newMax;
    spawnParticles(w.x, w.y, ["#ffd166", "#ff7b3b", "#43d9a3"], 16, 175);
    addFloatText(w.x, w.y - w.radius - 12, `👑 变胖 Lv.${w.level}!`, "#d95d00");
    if (w.isPlayer || w.level >= 4) {
      if (typeof addFeed === "function") addFeed(`👑 <b>${w.name}</b> 进化到 Lv.${w.level}！`, w.isPlayer ? "player" : "evo");
      if (w.isPlayer && typeof showBanner === "function") { sfx.grow(); showBanner(`👑 吃胖进化！你变成了 Lv.${w.level} ${tier.name}！`); }
    }
  } else if (heal > 0) w.hp = Math.min(w.maxHp, w.hp + heal);
}

function eliminateWarrior(victim, killer) {
  if (!victim.alive) return;
  const b = currentBiome();
  victim.alive = false; victim.deathTime = state.time;
  victim.killedBy = killer ? killer.name : "🌊 涨潮水圈";
  victim.killedByLevel = killer ? killer.level : 0;
  state.eliminationsOrder.push(victim);
  if (!state.headless) {
    spawnParticles(victim.x, victim.y, ["#ffd166", "#ff5c8a", "#38aef8", "#ffffff"], 22, 210);
    state.shake = Math.max(state.shake, victim.isPlayer || (killer && killer.isPlayer) ? 8 : 3);
    sfx.bonk(victim.isPlayer || (killer && killer.isPlayer));
  }

  const cores = (victim.level >= 3 ? 2 : 1) + b.extraCoreDrop;
  for (let i = 0; i < cores; i++) spawnOrb(true, victim.x + rand(-20, 20), victim.y + rand(-20, 20), 30 + victim.level * 6);

  if (killer) {
    killer.kills++; grantXp(killer, 24 + victim.level * 10, 22);
    if (b.killHealPct > 0 && killer.alive) {
      const kh = Math.round(killer.maxHp * b.killHealPct);
      killer.hp = Math.min(killer.maxHp, killer.hp + kh);
      if (!state.headless) addFloatText(killer.x, killer.y - killer.radius - 26, `💚 猎杀回血 +${kh}!`, "#15803d");
    }
    if (!state.headless) {
      addFloatText(victim.x, victim.y - 12, "💫 咚！晕倒了!", "#d92659");
      if (typeof addFeed === "function") addFeed(`🥊 <b>${killer.name}</b> 拍晕了 <b>${victim.name}</b>`, (killer.isPlayer || victim.isPlayer) ? "player" : "kill");
    }
  } else if (!state.headless) {
    if (typeof addFeed === "function") addFeed(`🌊 <b>${victim.name}</b> 被水圈冲晕了`, victim.isPlayer ? "player" : "storm");
  }

  if (state.headless) {
    if (victim.isPlayer && state.mode !== "royale") {
      state.running = false; state.matchOver = true;
    }
    return;
  }

  if (victim.isPlayer && state.mode !== "royale") {
    finishMatch(state.warriors.find(w => w.alive) || null, true);
  } else if (victim.isPlayer && state.mode === "royale" && typeof showBanner === "function") {
    const rem = state.warriors.filter(w => w.alive).length;
    showBanner(`💫 你获得第 ${rem + 1} 名！看看谁笑到最后…`, "danger");
  }
}

function stepSimulation(dt) {
  if (!state.running || state.paused || state.matchOver) return;
  const b = currentBiome();
  const bKind = state.activeLevelBattle?.kind;
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 24);
  const alive = state.warriors.filter(w => w.alive);

  // If Royale/Warmup already down to <=1 survivor, let final explosion & particles play for 1.2s before showing result modal!
  if (!state.headless && (state.mode === "royale" || state.mode === "warmup") && state.victoryPendingTimer > 0) {
    state.victoryPendingTimer -= dt;
    for (let i = state.skillWaves.length - 1; i >= 0; i--) { const sw = state.skillWaves[i]; sw.life -= dt; sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 11); if (sw.life <= 0) state.skillWaves.splice(i, 1); }
    for (let i = state.particles.length - 1; i >= 0; i--) { const p = state.particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; p.life -= dt; if (p.life <= 0) state.particles.splice(i, 1); }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) { const f = state.floatTexts[i]; f.y += f.vy * dt; f.life -= dt; if (f.life <= 0) state.floatTexts.splice(i, 1); }
    if (state.victoryPendingTimer <= 0) {
      const top = typeof computeMatchRanking === "function" ? computeMatchRanking()[0] : (alive[0] || null);
      finishMatch(top || alive[0] || null, false);
    }
    return;
  }

  // Sudden-Death Berserk Mode: when <=3 warriors remain (or 75s elapsed on noStorm biome) in Royale/Warmup, ATK becomes 10x!
  const berserkTrigger = (state.warriors.length > 3 && alive.length <= 3) || (b.noStorm && state.time >= 75);
  if ((state.mode === "royale" || state.mode === "warmup") && berserkTrigger && alive.length > 1 && !state.suddenDeathBerserk) {
    state.suddenDeathBerserk = true;
    if (!state.headless) {
      state.shake = Math.max(state.shake, 14);
      if (typeof sfx !== "undefined") sfx.win();
      const reason = (b.noStorm && alive.length > 3) ? "75 秒无毒圈发育结束，进入终局决战" : "仅剩 ≤3 人";
      if (typeof addFeed === "function") addFeed(`🔥 <b>终局狂暴模式开启！</b>${reason}，全员攻击力暴涨 <b>10 倍</b>！`, "kill");
      if (typeof showBanner === "function") showBanner(`🔥 终局狂暴模式！${reason} · 全员攻击力 ×10 倍！`, "danger");
    }
  }

  if (state.mode === "level_battle") {
    if (bKind === "drowning_cat") {
      state.zone.radius = Math.max(120, state.zone.radius - 10 * dt);
      if (state.orbs.length < 16 && state.rng() < dt * 8) {
        const ang = rand(-0.65, 0.65), r = state.zone.radius + rand(45, 110);
        spawnOrb(false, clamp(state.zone.x + Math.cos(ang) * r, 40, WORLD_W - 40), clamp(state.zone.y + Math.sin(ang) * r, 40, WORLD_H - 40), 2);
      }
    } else if (bKind === "beach_survive") {
      state.zone.radius = Math.max(135, state.zone.radius - 22 * dt);
      if (state.orbs.length < 16 && state.rng() < dt * 6) spawnOrb(false);
    } else if (bKind === "v0_test") {
      state.zone.radius = Math.max(140, state.zone.radius - 16 * dt);
      if (state.orbs.length < 18 && state.rng() < dt * 6) spawnOrb(false);
    } else if (bKind === "six_skirmish" || bKind === "six_top3" || bKind === "ten_grad_exam" || bKind === "escape_trial" || bKind === "fuzzy_showcase") {
      const startT = (state.biomeIdx === 1 || bKind === "ten_grad_exam") ? 2 : 4;
      const rate = (state.biomeIdx === 1 || bKind === "ten_grad_exam") ? 17 : 13;
      if (state.time > startT) state.zone.radius = Math.max(95, state.zone.radius - rate * dt);
      const superProb = bKind === "ten_grad_exam" ? 0.08 : 0.14;
      if (state.orbs.length < 24 && state.rng() < dt * 7) spawnOrb(state.rng() < superProb);
    }
    if (state.time >= state.maxMatchTime) {
      if (state.headless) { state.running = false; state.matchOver = true; }
      else finishMatch(state.warriors.find(w => w.isPlayer && w.alive) || null, false);
      return;
    }
  } else {
    const isNoStormNow = Boolean(b.noStorm);
    if (!isNoStormNow) {
      const startSec = state.mode === "warmup" ? Math.max(12, b.stormStart * 0.6) : b.stormStart;
      if (state.time > startSec) {
        const finalCrunch = state.time > 95 || alive.length <= 3;
        const rate = (finalCrunch ? b.stormRate * 1.65 : b.stormRate) * (state.mode === "warmup" ? 1.15 : 1);
        state.zone.radius = Math.max(finalCrunch ? 0 : state.zone.minRadius, state.zone.radius - rate * dt);
      }
    }
    const targetOrbs = (!isNoStormNow && alive.length <= 3) ? 0 : Math.max(12, Math.floor(((state.mode === "warmup" ? 18 : 30) + alive.length) * b.orbDensity));
    if (state.orbs.length < targetOrbs && state.rng() < dt * 7.5) spawnOrb(state.rng() < (b.superOrbProb || 0.16));

    // Spawn 10 fun deterministic random power-up items frequently in Royale & Warmup!
    state.powerupTimer -= dt;
    if (state.powerupTimer <= 0 && state.powerups.length < 6 && alive.length >= 2) {
      spawnRandomPowerup();
      state.powerupTimer = rand(2.2, 3.8);
    }
  }

  for (const w of alive) {
    if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt * 5);
    evaluateAndSteer(w, dt, alive);
    const applyStorm = !(b.noStorm && state.mode !== "level_battle");
    if (applyStorm && Math.hypot(w.x - state.zone.x, w.y - state.zone.y) > state.zone.radius) {
      let sd;
      if (state.mode === "level_battle") {
        const mul = bKind === "drowning_cat" ? 6.2 : (bKind === "beach_survive" ? 4.8 : (bKind === "six_top3" || bKind === "ten_grad_exam" ? 5.2 : 1.8));
        sd = (7 + (state.time > 95 ? 14 : (state.time > 60 ? 5 : 0))) * b.stormDmgMul * mul * dt;
      } else {
        // Royale / Warmup: lethal flat + % maxHp storm drain so even high-level Lv.10+ giants cannot camp outside!
        const flatDps = state.time > 90 ? 65 : (state.time > 55 ? 38 : 22);
        const pctDps = state.time > 90 ? 0.16 : (state.time > 55 ? 0.10 : 0.06);
        sd = (flatDps + w.maxHp * pctDps) * b.stormDmgMul * dt;
      }
      w.hp -= sd; w.stormDamageTaken += sd; w.lastHitTime = state.time;
      if (w.hp <= 0) eliminateWarrior(w, null);
    }
  }

  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], c = alive[j];
      if (!a.alive || !c.alive) continue;
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 0.01, minD = a.radius + c.radius + 3;
      if (d < minD) { const p = (minD - d) * 0.5; a.x -= (dx / d) * p; a.y -= (dy / d) * p; c.x += (dx / d) * p; c.y += (dy / d) * p; }
    }
  }

  for (let i = state.orbs.length - 1; i >= 0; i--) {
    const orb = state.orbs[i]; orb.pulse += dt * 4.5;
    let eaten = false;
    for (const w of alive) {
      if (!w.alive) continue;
      if (dist(w, orb) < w.radius + orb.radius + 4) {
        w.orbsEaten++;
        grantXp(w, orb.value, bKind === "drowning_cat" ? 2 : orb.heal);
        spawnParticles(orb.x, orb.y, orb.isSuper ? ["#ffd166", "#ff8c42"] : ["#ff5c8a", "#43d9a3"], orb.isSuper ? 10 : 5, 110);
        if (w.isPlayer) sfx.eat(orb.isSuper);
        eaten = true; break;
      }
    }
    if (eaten) state.orbs.splice(i, 1);
  }

  for (let i = state.powerups.length - 1; i >= 0; i--) {
    const pu = state.powerups[i];
    pu.pulse += dt * 5.2;
    pu.life -= dt;
    let taken = false;
    for (const w of alive) {
      if (!w.alive) continue;
      if (dist(w, pu) < w.radius + pu.radius + 6) {
        applyRandomPowerup(w, pu, alive);
        taken = true; break;
      }
    }
    if (taken || pu.life <= 0) state.powerups.splice(i, 1);
  }

  const byId = new Map(state.warriors.map(w => [w.id, w]));
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const bl = state.bullets[i];
    if (bl.homingId != null) {
      const tgt = byId.get(bl.homingId);
      if (tgt && tgt.alive && tgt.stealthT <= 0) {
        const desired = Math.atan2(tgt.y - bl.y, tgt.x - bl.x), sp = Math.hypot(bl.vx, bl.vy) || 280;
        bl.vx += (Math.cos(desired) * sp - bl.vx) * Math.min(1, dt * 3.8);
        bl.vy += (Math.sin(desired) * sp - bl.vy) * Math.min(1, dt * 3.8);
      }
    }
    bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.life -= dt;
    if (bl.life <= 0 || bl.x < 0 || bl.x > WORLD_W || bl.y < 0 || bl.y > WORLD_H) { state.bullets.splice(i, 1); continue; }
    let hit = false;
    for (const w of alive) {
      if (!w.alive || w.id === bl.ownerId) continue;
      if (dist(bl, w) <= w.radius + bl.radius) {
        const fd = bl.dmg * (1 - Math.min(0.42, w.stats.def * 0.038)) * (w.shieldT > 0 ? 0.3 : 1);
        w.hp -= fd; w.hitFlash = 1; w.lastHitTime = state.time;
        if (bl.slow) w.slowT = Math.max(w.slowT, bl.slow);
        if (bl.knock) { const ka = Math.atan2(bl.vy, bl.vx); w.vx += Math.cos(ka) * bl.knock; w.vy += Math.sin(ka) * bl.knock; }
        const sh = byId.get(bl.ownerId); if (sh) sh.damageDealt += fd;
        spawnParticles(bl.x, bl.y, bl.freezeFx ? ["#90e0ef", "#ffffff"] : ["#ffffff", bl.color], 6, 115);
        if (w.hp <= 0) eliminateWarrior(w, sh || null);
        hit = true; break;
      }
    }
    if (hit) state.bullets.splice(i, 1);
  }

  for (let i = state.skillWaves.length - 1; i >= 0; i--) { const sw = state.skillWaves[i]; sw.life -= dt; sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 11); if (sw.life <= 0) state.skillWaves.splice(i, 1); }
  for (let i = state.particles.length - 1; i >= 0; i--) { const p = state.particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; p.life -= dt; if (p.life <= 0) state.particles.splice(i, 1); }
  for (let i = state.floatTexts.length - 1; i >= 0; i--) { const f = state.floatTexts[i]; f.y += f.vy * dt; f.life -= dt; if (f.life <= 0) state.floatTexts.splice(i, 1); }

  const rem = state.warriors.filter(w => w.alive);
  if (state.headless) {
    if ((bKind === "drowning_cat" ? !state.warriors[0].alive : rem.length <= 1) || state.time >= state.maxMatchTime) {
      state.running = false; state.matchOver = true;
    }
    return;
  }
  if (bKind === "drowning_cat") {
    if (!state.warriors[0].alive) finishMatch(null, true);
  } else if (bKind === "finish_weak_trial") {
    if (state.warriors[0].kills >= 1 || !state.warriors[0].alive) finishMatch(state.warriors[0].alive ? state.warriors[0] : null, false);
  } else if (rem.length <= 1) {
    if (state.mode === "royale" || state.mode === "warmup") {
      // Wait 1.2s so the final knockout explosion & champion standing render cleanly before opening result modal!
      if (state.victoryPendingTimer <= 0) {
        state.victoryPendingTimer = 1.2;
        const champ = rem[0];
        if (champ && typeof showBanner === "function") showBanner(`👑 胜负已分！冠军诞生：${champ.name}！`);
      }
    } else {
      finishMatch(rem[0] || null, false);
    }
  } else if (state.time >= state.maxMatchTime) {
    const top = typeof computeMatchRanking === "function" ? computeMatchRanking()[0] : (rem[0] || null);
    finishMatch(top || rem[0] || null, false);
  }
}

// =========================================================================
// UNIFIED SCENARIO LAUNCHER FOR ALL 30 LEVELS + FREE WARMUP / ROYALE
// =========================================================================
function resetArenaBase(seed, biomeIdx) {
  state.seed = seed; state.rng = createRNG(seed); state.biomeIdx = biomeIdx;
  generateDecos();
  state.time = 0; state.accum = 0; state.running = true; state.paused = false; state.matchOver = false; state.suddenDeathBerserk = false; state.victoryPendingTimer = 0; state.shake = 0; state.speedMul = 1;
  state.orbs = []; state.powerups = []; state.powerupTimer = 1.6; state.bullets = []; state.particles = []; state.floatTexts = []; state.skillWaves = [];
  state.feed = []; state.eliminationsOrder = []; state.inspectedId = null;
}

function setupLevelBattle(lvl, customRules, customSkill, customOpts = {}) {
  const b = lvl.battle;
  state.mode = "level_battle";
  state.activeLevelBattle = b;
  resetArenaBase(b.seed || (202600 + lvl.id), b.biomeIdx || 0);
  state.maxMatchTime = b.durationSec || 15;

  const mySpId = lvl.forceSpecies || state.selectedAnimalId;
  const mySp = getAnimal(mySpId);
  const myName = state.playerName || mySp.name;
  const rules = customRules || state.playerRules;
  const skill = customSkill || state.playerSkillTrigger || mySp.skill.bestTrigger;
  const k = b.kind;

  if (k === "v0_test") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 460, minRadius: 120 };
    const v0Rules = compileChineseStrategy("", { strictFuzzy: true }).rules;
    state.warriors = [createWarrior(0, 6, `${myName} (呆呆兽)`, mySpId, mySp.stats, "", v0Rules, { isPlayer: true, skillTrigger: "spam", x: WORLD_W / 2, y: WORLD_H / 2, initialSkillCd: 0.4, hpOverride: 210 })];
    ["fox", "bear", "corgi", "dino", "penguin"].forEach((sid, i) => {
      const bsp = getAnimal(sid), ang = (i / 5) * Math.PI * 2;
      state.warriors.push(createWarrior(i + 1, 6, bsp.name, sid, bsp.stats, PRESETS.berserker, compileChineseStrategy(PRESETS.berserker).rules, { isPlayer: false, x: WORLD_W / 2 + Math.cos(ang) * 320, y: WORLD_H / 2 + Math.sin(ang) * 230 }));
    });
    for (let i = 0; i < 14; i++) spawnOrb(i < 2);
  } else if (k === "drowning_cat") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 330, minRadius: 120 };
    const fullRules = [...rules.map((r, i) => ({ ...r, priority: i + 1 })), { id: "fb", priority: 9, condition: { type: "always" }, action: { type: "roam_center" }, label: "🐾 四处逛逛" }];
    state.warriors = [createWarrior(0, 1, "贪吃大橘", "cat", getAnimal("cat").stats, "", fullRules, { isPlayer: true, skillTrigger: "none", x: WORLD_W / 2 + 375, y: WORLD_H / 2, initialSkillCd: 99, hpOverride: 158 })];
    for (let i = 0; i < 14; i++) { const ang = -0.55 + (i / 13) * 1.1, rr = 385 + (i % 3) * 32; spawnOrb(false, WORLD_W / 2 + Math.cos(ang) * rr, WORLD_H / 2 + Math.sin(ang) * rr, 2); }
  } else if (k === "beach_survive" || k === "fuzzy_showcase" || k === "escape_trial") {
    const isBeach = k === "beach_survive";
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: isBeach ? 340 : 460, minRadius: 130 };
    const botCnt = b.bots || 3;
    const isEscapeLab = k === "escape_trial";
    state.warriors = [createWarrior(0, botCnt + 1, myName, mySpId, mySp.stats, "", rules, {
      isPlayer: true, skillTrigger: (isEscapeLab || isBeach) ? "none" : skill,
      x: isBeach ? WORLD_W / 2 + 390 : WORLD_W / 2, y: WORLD_H / 2,
      hpOverride: isEscapeLab ? 230 : (isBeach ? 250 : null),
      startHp: isEscapeLab ? 145 : null
    })];
    const botStrat = isEscapeLab ? PRESETS.berserker : PRESETS.turtle;
    const huntPlayer = [{ id: "hp_b", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 追击" }];
    for (let i = 0; i < botCnt; i++) {
      const sp = ANIMALS[(i + 3) % ANIMALS.length];
      const ang = (i / botCnt) * Math.PI * 2;
      const bStats = isEscapeLab ? { spd: 5, atk: 8, vis: 8, def: 4 } : (isBeach ? { ...sp.stats, atk: 2.5 } : sp.stats);
      state.warriors.push(createWarrior(i + 1, botCnt + 1, sp.name, sp.id, bStats, botStrat, isEscapeLab ? huntPlayer : compileChineseStrategy(botStrat).rules, {
        isPlayer: false,
        skillTrigger: isEscapeLab ? "none" : sp.skill.bestTrigger,
        x: isEscapeLab ? WORLD_W / 2 + Math.cos(ang) * 185 : null,
        y: isEscapeLab ? WORLD_H / 2 + Math.sin(ang) * 155 : null
      }));
    }
    for (let i = 0; i < 20; i++) spawnOrb(i < 2);
  } else if (k === "three_bears") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 520, minRadius: 200 };
    state.warriors = [createWarrior(0, 4, myName, mySpId, { spd: 8.4, atk: 5, vis: 5, def: 4 }, "", rules, { isPlayer: true, skillTrigger: "none", x: WORLD_W / 2, y: WORLD_H / 2, hpOverride: 240, startHp: 160 })];
    const chase = [{ id: "b", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 围追堵截" }];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      state.warriors.push(createWarrior(i + 1, 4, `追兵棕熊${i + 1}`, "bear", { spd: 5.2, atk: 6.5, vis: 5, def: 6 }, "", chase, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + Math.cos(ang) * 185, y: WORLD_H / 2 + Math.sin(ang) * 145, hpOverride: 440 }));
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, r = 250 + (i % 3) * 35;
      spawnOrb(false, clamp(WORLD_W / 2 + Math.cos(a) * r, 50, WORLD_W - 50), clamp(WORLD_H / 2 + Math.sin(a) * r * 0.72, 50, WORLD_H - 50));
    }
  } else if (k === "spam_bear") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 560, minRadius: 240 };
    const bearRules = [{ id: "c3_a", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 冲上去拍晕" }];
    const bear = createWarrior(0, 2, "糊涂憨棕熊", "bear", { spd: 5, atk: 8, vis: 5, def: 3 }, "", bearRules, {
      isPlayer: true, skillTrigger: skill, skillRange: customOpts.skillRange || null, skillOp: customOpts.skillOp || "and",
      x: WORLD_W / 2 - 350, y: WORLD_H / 2, initialSkillCd: 0.25, hpOverride: 195
    });
    const rival = createWarrior(1, 2, "擂台铁头鸭", "duck", { spd: 5, atk: 8, vis: 5, def: 3 }, "", [{ id: "r_a", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🦆 正面决斗" }], { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 350, y: WORLD_H / 2, initialSkillCd: 99, hpOverride: 225 });
    state.warriors = [bear, rival];
  } else if (k === "heal_cat_duel") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 560, minRadius: 240 };
    const atkR = [{ id: "ca", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐱 正面决斗" }];
    const cat = createWarrior(0, 2, "大橘猫", "cat", { spd: 5, atk: 9, vis: 5, def: 3 }, "", atkR, { isPlayer: true, skillTrigger: skill, x: WORLD_W / 2 - 330, y: WORLD_H / 2, initialSkillCd: 0.3, hpOverride: 205 });
    const rival = createWarrior(1, 2, "铁头鸭对手", "duck", { spd: 5, atk: 9, vis: 5, def: 3 }, "", atkR, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 330, y: WORLD_H / 2, initialSkillCd: 99, hpOverride: 235 });
    state.warriors = [cat, rival];
  } else if (k === "hero_skill_duel") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 520, minRadius: 160 };
    const atkR = [{ id: "ha", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🥊 擂台单挑" }];
    const heroStats = { ...mySp.stats, atk: Math.max(6.5, mySp.stats.atk) };
    const hero = createWarrior(0, 2, myName, mySpId, heroStats, "", rules, { isPlayer: true, skillTrigger: skill, x: WORLD_W / 2 - 260, y: WORLD_H / 2, initialSkillCd: 1.0, hpOverride: 310 });
    const boss = createWarrior(1, 2, "擂主·铁头鸭", "duck", { spd: 5, atk: 6.6, vis: 6, def: 4 }, "", atkR, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 260, y: WORLD_H / 2, initialSkillCd: 99, hpOverride: 285 });
    state.warriors = [hero, boss];
    for (let i = 0; i < 8; i++) spawnOrb(i < 2);
  } else if (k === "zombie_fox") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 520, minRadius: 260 };
    const fullRules = [...rules.map((r, i) => ({ ...r, priority: i + 1 })), { id: "fb", priority: 9, condition: { type: "always" }, action: { type: "roam_center" }, label: "🐾 四处逛逛" }];
    const fox = createWarrior(0, 3, "莽撞小狐狸", "fox", { spd: 9, atk: 4, vis: 6, def: 2 }, "", fullRules, { isPlayer: true, skillTrigger: "none", x: WORLD_W / 2, y: WORLD_H / 2, hpOverride: 240, startHp: 122 });
    const bearR = [{ id: "ba", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 追击" }];
    state.warriors = [
      fox,
      createWarrior(1, 3, "壮棕熊A", "bear", { spd: 4, atk: 8, vis: 7, def: 8 }, "", bearR, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 - 210, y: WORLD_H / 2 - 60, hpOverride: 420 }),
      createWarrior(2, 3, "壮棕熊B", "bear", { spd: 4, atk: 8, vis: 7, def: 8 }, "", bearR, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 210, y: WORLD_H / 2 + 60, hpOverride: 420 })
    ];
  } else if (k === "finish_weak_trial") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 500, minRadius: 180 };
    const hero = createWarrior(0, 3, myName, mySpId, mySp.stats, "", rules, { isPlayer: true, skillTrigger: skill, x: WORLD_W / 2 - 180, y: WORLD_H / 2, hpOverride: 280 });
    const roam = [{ id: "rm", priority: 1, condition: { type: "always" }, action: { type: "roam_center" }, label: "🐾 溜达" }];
    const w1 = createWarrior(1, 3, "残血小鸭", "duck", { spd: 3, atk: 3, vis: 4, def: 2 }, "", roam, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 60, y: WORLD_H / 2 - 40, hpOverride: 220, startHp: 75 });
    const w2 = createWarrior(2, 3, "残血胖鹅", "penguin", { spd: 3, atk: 3, vis: 4, def: 2 }, "", roam, { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 120, y: WORLD_H / 2 + 60, hpOverride: 220, startHp: 75 });
    state.warriors = [hero, w1, w2];
    spawnOrb(true, WORLD_W / 2 - 40, WORLD_H / 2, 30);
    for (let i = 0; i < 8; i++) spawnOrb(false);
  } else if (k === "kite_bear_trial") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 520, minRadius: 240 };
    const fox = createWarrior(0, 2, "风筝小狐狸", "fox", { spd: 8, atk: 5, vis: 8, def: 2 }, "", rules, { isPlayer: true, skillTrigger: "enemy_close", x: WORLD_W / 2 - 150, y: WORLD_H / 2, hpOverride: 220 });
    const bear = createWarrior(1, 2, "慢速大棕熊", "bear", { spd: 3, atk: 9, vis: 5, def: 8 }, "", [{ id: "ba", priority: 1, condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 追着拍" }], { isPlayer: false, skillTrigger: "none", x: WORLD_W / 2 + 150, y: WORLD_H / 2, hpOverride: 420 });
    state.warriors = [fox, bear];
  } else if (k === "duel_v0") {
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 380, minRadius: 50 };
    const hero = createWarrior(0, 2, `${myName} (进化版)`, mySpId, mySp.stats, "", rules, { isPlayer: true, skillTrigger: skill, x: WORLD_W / 2 - 160, y: WORLD_H / 2 });
    const v0Rules = compileChineseStrategy("", { strictFuzzy: true }).rules;
    const oldSelf = createWarrior(1, 2, `第1关的自己 (v0)`, mySpId, mySp.stats, "", v0Rules, { isPlayer: false, skillTrigger: "spam", x: WORLD_W / 2 + 160, y: WORLD_H / 2, hpOverride: 270 });
    state.warriors = [hero, oldSelf];
    for (let i = 0; i < 10; i++) spawnOrb(i < 2);
  } else if (k === "six_skirmish" || k === "six_top3" || k === "ten_grad_exam") {
    const total = k === "ten_grad_exam" ? 10 : 6;
    const isOuterTest = (k === "six_top3" || k === "ten_grad_exam") && lvl.id !== 28;
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: isOuterTest ? 410 : 520, minRadius: 80 };
    const fullRules = rules.some(r => r.condition.type === "always") ? rules : [...rules, { id: "fb", priority: rules.length + 1, condition: { type: "always" }, action: { type: "roam_center" }, label: "🐾 四处逛逛" }];
    const playerHpBoost = Math.max(295, 195 + mySp.stats.def * 30);
    const pStats = { ...mySp.stats, spd: Math.max(5.8, mySp.stats.spd) };
    state.warriors = [createWarrior(0, total, myName, mySpId, pStats, "", fullRules, {
      isPlayer: true, skillTrigger: skill, hpOverride: playerHpBoost,
      x: isOuterTest ? WORLD_W / 2 + 468 : null, y: isOuterTest ? WORLD_H / 2 : null
    })];
    for (let i = 1; i < total; i++) {
      const sp = ANIMALS[(i + 1) % ANIMALS.length], arch = BOT_ARCHETYPES[i % BOT_ARCHETYPES.length];
      const botStats = { ...sp.stats, atk: Math.max(2.5, sp.stats.atk * 0.62), spd: Math.min(5.2, sp.stats.spd) };
      state.warriors.push(createWarrior(i, total, `${CLASSMATE_NAMES[i % CLASSMATE_NAMES.length]}·${sp.name}`, sp.id, botStats, arch.strategy, compileChineseStrategy(arch.strategy).rules, { isPlayer: false, skillTrigger: sp.skill.bestTrigger }));
    }
    for (let i = 0; i < (total > 6 ? 30 : 22); i++) spawnOrb(i < (k === "ten_grad_exam" ? 1 : 2));
  }
}

function summarizeRuleExecution(player, lvl = null) {
  if (!player || !Array.isArray(player.rules)) return "";
  const total = player.totalTicks || 0;
  const lid = lvl?.id || 0;
  const zeroExplain = `<br/><span style="color:#6d28d9;">💡 提示：被选中 <b>0 步</b>有三种可能：① 本局碰巧未出现该条件；② 条件成立过，但恰好每次都有更高优先级规则先满足；③ 代码被前置无条件规则挡死永远不可达。</span>`;

  // Level 14: Boolean operator + physical range + skill activations vs engine-evaluated effective casts!
  if (lid === 14) {
    const op = player.skillOp || "and";
    const rng = player.skillRange || getSpeciesDefaultSkillRange(player.speciesId);
    return `<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;font-size:13px;color:#4c1d95;text-align:left;">📊 <b>本关参数执行记录</b>：运算符 <code>${escapeHtml(op)}</code> · 触发距离 <code>&lt; ${rng}px</code> · 技能共施放 <b>${player.skillsUsed}</b> 次（其中引擎判定射程内有效施放 <b>${player.skillsEffective}</b> 次，空放浪费 <b>${player.skillsWasted}</b> 次）。</div>`;
  }

  // Level 18: Report chicken & berry step counts explicitly!
  if (lid === 18) {
    const rChick = player.rules.find(r => r.condition?.type === "super_orb_near");
    const rBerry = player.rules.find(r => r.condition?.type === "orb_near");
    const cHits = rChick ? (player.ruleHits?.[rChick.id] || 0) : 0;
    const bHits = rBerry ? (player.ruleHits?.[rBerry.id] || 0) : 0;
    return `<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;font-size:13px;color:#4c1d95;text-align:left;">📊 <b>本关排序执行记录</b>（共 ${total} 模拟步）：抢烤鸡 <b>${cHits}</b> 步 · 采集普通草莓 <b>${bHits}</b> 步。当烤鸡与草莓同时出现时，排在前面的规则优先执行！</div>`;
  }

  // Level 22: Report kiting step count!
  if (lid === 22) {
    const rKite = player.rules.find(r => r.action?.type === "kite_enemy");
    const kHits = rKite ? (player.ruleHits?.[rKite.id] || 0) : 0;
    return `<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;font-size:13px;color:#4c1d95;text-align:left;">📊 <b>本关放风筝执行记录</b>：「边退边丢球放风筝」被选中 <b>${kHits}</b> / ${total} 个模拟步${kHits === 0 ? zeroExplain : ""}</div>`;
  }

  // Level 24: Report BOTH FLEE_HP & CHASE_HP step counts!
  if (lid === 24) {
    const rFlee = player.rules.find(r => r.condition?.type === "hp_below");
    const rChase = player.rules.find(r => r.condition?.type === "weak_enemy_near");
    const fHits = rFlee ? (player.ruleHits?.[rFlee.id] || 0) : 0;
    const cHits = rChase ? (player.ruleHits?.[rChase.id] || 0) : 0;
    return `<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;font-size:13px;color:#4c1d95;text-align:left;">📊 <b>双参数执行记录</b>（共 ${total} 模拟步）：逃跑撤退 <b>${fHits}</b> 步 · 残血追击 <b>${cHits}</b> 步。${(fHits === 0 || cHits === 0) ? zeroExplain : "两个参数在本局均得到了实际检验！"}</div>`;
  }

  const tracked = player.rules.filter(r => !r.isFallback && r.action?.type !== "idle_daze");
  if (!tracked.length) {
    return `<div style="margin-top:8px;padding:7px 10px;border-radius:10px;background:#fff7ed;border:1.5px solid #fed7aa;font-size:13px;color:#9a3412;">📊 过程记录：当前未编写有效策略规则（处于默认发呆状态，总模拟步数 ${total} 步）。</div>`;
  }
  const target = tracked.find(r => r.condition?.type === "hp_below" || r.condition?.type === "weak_enemy_near") || tracked[0];
  const hits = player.ruleHits?.[target.id] || 0;
  return `<div style="margin-top:8px;padding:7px 10px;border-radius:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;font-size:13px;color:#4c1d95;text-align:left;">📊 <b>过程执行记录</b>：目标规则「${escapeHtml(target.label)}」在本局被选中 <b>${hits}</b> / ${total} 个模拟步${hits === 0 ? zeroExplain : ""}</div>`;
}

function evaluateLevelBattleOutcome(lvl, player, rank) {
  const k = lvl.battle.kind;
  if (k === "v0_test" || k === "fuzzy_showcase") return { passed: true, msg: `哈哈，你亲眼看到了没写清逻辑时有多搞笑！` };
  if (k === "drowning_cat") {
    const ok = player && player.alive && state.time >= lvl.battle.durationSec - 0.1;
    return { passed: ok, msg: ok ? "大橘猫乖乖先跑回安全圈，完美活满 12 秒！" : "大橘猫还是冲去圈外捡草莓淹晕了！回去检查哪条规则该放第 1 条！" };
  }
  if (k === "zombie_fox") {
    const fleeHits = player?.ruleHits?.["c2_flee"] || 0;
    const ok = player && player.alive && fleeHits > 0 && state.time >= lvl.battle.durationSec - 0.1;
    return { passed: ok, msg: ok ? `漂亮！原本 0 步的开溜规则成功激活（执行 ${fleeHits} 模拟步），小狐狸丝滑撑过 14 秒！` : "小狐狸还是没触发开溜被双熊拍晕了！检查哪条规则挡死了开溜！" };
  }
  if (k === "spam_bear" || k === "heal_cat_duel") {
    const rival = state.warriors.find(w => !w.isPlayer);
    const ok = player && player.alive && rival && !rival.alive && player.skillsEffective >= 1;
    return { passed: ok, msg: ok ? "绝招精准命中，漂亮反杀对手！" : "绝招还是放早浪费冷却或射程不对啦！回去调参再试一次！" };
  }
  if (k === "hero_skill_duel") {
    const rival = state.warriors.find(w => !w.isPlayer);
    const ok = player && player.alive && rival && !rival.alive && player.skillsEffective >= 1;
    return {
      passed: ok,
      msg: ok
        ? "绝招命中、完胜擂主！"
        : "还没击败擂主或未有效触发绝招！单靠「追残血」不会主动打满血对手，请加上主动战斗规则（如冲上去拍/放风筝）并选好绝招条件！"
    };
  }
  if (k === "duel_v0") {
    const rival = state.warriors.find(w => !w.isPlayer);
    const ok = player && player.alive && rival && !rival.alive;
    return {
      passed: ok,
      msg: ok
        ? "完胜第 1 关的呆呆兽！这就是代码与逻辑进化的威力！"
        : "还没拍晕满血呆呆兽！只写「追残血」不会主动出击，请加上「放风筝」或「遇到对手冲上去拍」等进攻规则再来！"
    };
  }
  if (k === "finish_weak_trial") {
    const ok = player && player.alive && player.kills >= 1;
    return { passed: ok, msg: ok ? "精准收割残血，拍晕 1 只对手通关！" : "还没拍晕残血对手哦！确保写了「专挑体力不到 50% 的追着拍」再试！" };
  }
  if (k === "ten_grad_exam") {
    const customRules = (player && Array.isArray(player.rules))
      ? player.rules.filter(r => !r.isFallback && r.action?.type !== "idle_daze")
      : [];
    if (!customRules.length) {
      return { passed: false, msg: "⚠️ 你提交的是空白策略（原地发呆）！毕业总考必须由你编写有效策略规则才能达标！" };
    }
    const totalCustomHits = customRules.reduce((sum, r) => sum + (player.ruleHits?.[r.id] || 0), 0);
    const ok = Boolean(player && player.alive && rank <= 4 && totalCustomHits > 0);
    if (!ok) {
      const stormTip = player && player.stormDamageTaken > 60 ? "🌊 本局受涨潮伤害过多，请把「涨潮往中间跑」排在第 1 条！" : "";
      const hitTip = totalCustomHits === 0 ? "你写的规则本局触发 0 步，萌兽一直在随机探索！" : "";
      return { passed: false, msg: `本场第 ${rank} 名（需存活并打进前 4 名）。${stormTip}${hitTip || "请补充完整的「躲涨潮 + 残血撤退 + 吃草莓发育 + 抢烤鸡/追残血」组合策略再战！"}` };
    }
    return { passed: true, msg: `太强了！用你编写的完整策略（共触发 ${totalCustomHits} 模拟步）拿到第 ${rank} 名，正式毕业！` };
  }
  if (k === "six_top3") {
    const ok = lvl.id === 28 ? Boolean(player && player.alive) : Boolean(player && player.alive && rank <= 3);
    if (!ok) {
      const stormTip = player && player.stormDamageTaken > 60 ? "🌊 你被涨潮水圈消耗了大量体力，检查有没有把「涨潮往中间跑」排在第 1 条！" : "";
      return { passed: false, msg: `本场第 ${rank} 名${lvl.id === 28 ? "（未能活满 15 秒）" : "（需存活并打进前 3 名）"}。${stormTip || "请补充躲涨潮、残血撤退与吃草莓发育规则后再战！"}` };
    }
    return { passed: true, msg: `太强了！拿到第 ${rank} 名，顺利通过本关考验！` };
  }
  const ok = Boolean(player && player.alive);
  const stormTip = (!ok && player && player.stormDamageTaken > 60) ? "（🌊 涨潮伤害致命！记得写「涨潮往中间跑」）" : "";
  return { passed: ok, msg: ok ? `稳稳活满 ${lvl.battle.durationSec} 秒，漂亮通关！` : `撑了 ${Math.round(player ? player.deathTime : 0)} 秒晕倒了${stormTip}，调整规则顺序或血线再试试！` };
}

function setupWarmupMatch(playerName, sameSeed = true) {
  state.mode = "warmup"; state.activeLevelBattle = null;
  const seed = sameSeed ? state.lastWarmupSeed : Math.floor(10000 + Math.random() * 89999);
  state.lastWarmupSeed = seed;
  resetArenaBase(seed, state.biomeIdx);
  state.maxMatchTime = 180;
  state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 540, minRadius: 60 };
  state.warriors = [createWarrior(0, 6, playerName, state.selectedAnimalId, state.playerStats, state.playerStrategyText, state.playerRules, { isPlayer: true, skillTrigger: state.playerSkillTrigger })];
  for (let i = 0; i < 5; i++) {
    const sp = ANIMALS[(i + 2) % ANIMALS.length], arch = BOT_ARCHETYPES[i % BOT_ARCHETYPES.length];
    state.warriors.push(createWarrior(i + 1, 6, `${CLASSMATE_NAMES[i]}·${sp.name}`, sp.id, sp.stats, arch.strategy, compileChineseStrategy(arch.strategy).rules, { isPlayer: false, skillTrigger: sp.skill.bestTrigger }));
  }
  for (let i = 0; i < Math.floor(22 * currentBiome().orbDensity); i++) spawnOrb(i < 3);
}

function setupRoyaleMatch(playerName, advanceBiome = false, classRoster = [], syncMatch = null, myUserKey = null) {
  state.mode = "royale"; state.activeLevelBattle = null;
  const botPool = ANIMALS.filter(a => !a.secret);

  if (syncMatch && syncMatch.seed) {
    // 100% BIT-FOR-BIT LOCKSTEP CLASSROOM MATCH (strictly ONLY recorded students of this class — ZERO stranger bots!)
    state.royaleRound = syncMatch.round || (state.royaleRound + 1);
    resetArenaBase(Number(syncMatch.seed), clamp(Number(syncMatch.biomeIdx) || 0, 0, BIOMES.length - 1));
    state.activeSyncMatchMeta = {
      matchId: syncMatch.matchId,
      round: state.royaleRound,
      biomeIdx: state.biomeIdx
    };
    state.maxMatchTime = 420;
    state.warriors = [];

    const frozenRoster = Array.isArray(syncMatch.roster) ? syncMatch.roster.slice(0, 40) : [];
    const allowOfflineFallback = typeof IS_HTTP_SERVER !== "undefined" ? !IS_HTTP_SERVER : false;
    const totalSlots = frozenRoster.length > 0 ? frozenRoster.length : (allowOfflineFallback ? 6 : 0);
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: currentBiome().noStorm ? 960 : clamp(540 + totalSlots * 8, 560, 760), minRadius: 60 };

    let idx = 0;
    for (const peer of frozenRoster) {
      const sp = getAnimal(peer.speciesId);
      const strat = peer.strategyText || PRESETS.reaper;
      const rulesToUse = (Array.isArray(peer.compiledRules) && peer.compiledRules.length > 0)
        ? peer.compiledRules
        : compileChineseStrategy(strat).rules;
      const isMe = typeof peer.isMe === "boolean" ? peer.isMe : Boolean(myUserKey && peer.userKey === myUserKey);
      const dispName = peer.displayName || (isMe ? peer.petName : `${peer.studentName || "同学"}·${peer.petName || sp.name}`);
      state.warriors.push(createWarrior(idx, totalSlots, dispName, sp.id, sp.stats, "", rulesToUse, {
        isPlayer: isMe,
        userKey: peer.userKey || null,
        studentName: peer.studentName || "",
        skillTrigger: peer.skillTrigger || sp.skill.bestTrigger,
        skillRange: peer.skillRange || null
      }));
      idx++;
    }
    if (frozenRoster.length === 0 && allowOfflineFallback) {
      for (let i = 0; i < totalSlots; i++) {
        const sp = botPool[(i + 1) % botPool.length], arch = BOT_ARCHETYPES[i % BOT_ARCHETYPES.length];
        state.warriors.push(createWarrior(i, totalSlots, `${CLASSMATE_NAMES[i % CLASSMATE_NAMES.length]}·${sp.name}`, sp.id, sp.stats, arch.strategy, compileChineseStrategy(arch.strategy).rules, {
          isPlayer: i === 0, skillTrigger: sp.skill.bestTrigger
        }));
      }
    }
    for (let i = 0; i < Math.floor((totalSlots + 14) * currentBiome().orbDensity); i++) spawnOrb(i < 6);
    return;
  }

  // Free Class Royale: strictly ONLY recorded students of this class — ZERO stranger bots!
  state.activeSyncMatchMeta = null;
  if (advanceBiome) state.biomeIdx = (state.biomeIdx + 1) % BIOMES.length;
  state.royaleRound++;
  resetArenaBase(Math.floor(10000 + Math.random() * 89999), state.biomeIdx);
  state.maxMatchTime = 420;

  const realPeers = Array.isArray(classRoster)
    ? classRoster.filter(r => r && !r.isMe && (myUserKey ? r.userKey !== myUserKey : (r.displayName || r.petName) !== playerName)).slice(0, 39)
    : [];
  const allowOfflineFallback = typeof IS_HTTP_SERVER !== "undefined" ? !IS_HTTP_SERVER : false;
  const totalSlots = realPeers.length > 0 ? (1 + realPeers.length) : (allowOfflineFallback ? 6 : 1);
  state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: currentBiome().noStorm ? 960 : clamp(540 + totalSlots * 8, 560, 760), minRadius: 60 };
  state.warriors = [createWarrior(0, totalSlots, playerName, state.selectedAnimalId, state.playerStats, state.playerStrategyText, state.playerRules, { isPlayer: true, skillTrigger: state.playerSkillTrigger, skillRange: state.playerSkillRange || null })];

  let idx = 1;
  for (const peer of realPeers) {
    const sp = getAnimal(peer.speciesId);
    const strat = peer.strategyText || PRESETS.reaper;
    const rulesToUse = (Array.isArray(peer.compiledRules) && peer.compiledRules.length > 0)
      ? peer.compiledRules
      : compileChineseStrategy(strat).rules;
    const dispName = peer.displayName || `${peer.studentName || "同学"}·${peer.petName || sp.name}`;
    state.warriors.push(createWarrior(idx, totalSlots, dispName, sp.id, sp.stats, "", rulesToUse, {
      isPlayer: false,
      skillTrigger: peer.skillTrigger || sp.skill.bestTrigger,
      skillRange: peer.skillRange || null
    }));
    idx++;
  }
  if (realPeers.length === 0 && allowOfflineFallback) {
    for (let i = 0; i < totalSlots - 1; i++) {
      const sp = botPool[(i + 1) % botPool.length], arch = BOT_ARCHETYPES[i % BOT_ARCHETYPES.length];
      state.warriors.push(createWarrior(i + 1, totalSlots, `${CLASSMATE_NAMES[i % CLASSMATE_NAMES.length]}·${sp.name}`, sp.id, sp.stats, arch.strategy, compileChineseStrategy(arch.strategy).rules, { isPlayer: false, skillTrigger: sp.skill.bestTrigger }));
    }
  }
  for (let i = 0; i < Math.floor((totalSlots + 14) * currentBiome().orbDensity); i++) spawnOrb(i < 6);
}
