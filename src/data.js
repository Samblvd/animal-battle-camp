// =========================================================================
// 1. SEEDED PRNG, 12 ANIMALS, 5 BIOMES, UNLOCKABLE BLOCKS & SOUND FX
// =========================================================================
function createRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORLD_W = 1400, WORLD_H = 900, FIXED_DT = 1 / 60;

const SKILL_TRIGGER_MODES = {
  spam: { id: "spam", icon: "🤪", label: "不管情况，好了就乱放", short: "冷却好就乱放", isDumb: true, sub: "经常满血吃鱼干，或对着空气挥巴掌" },
  hp_65: { id: "hp_65", icon: "❤️", label: "体力低于 65% 再放", short: "体力 < 65% 再放", isDumb: false, sub: "受伤掉血后再放，绝不浪费！" },
  enemy_close: { id: "enemy_close", icon: "🎯", label: "有对手靠近再放", short: "对手靠近再放", isDumb: false, sub: "不见对手不出招，一招命中！" },
  snack_near: { id: "snack_near", icon: "🍓", label: "附近有美食堆再放", short: "附近有美食再放", isDumb: false, sub: "看到草莓烤鸡才放，一口全收！" }
};

// Unlockable strategy blocks (earned across the 30-level campaign!)
const UNLOCKABLE_BLOCKS = [
  { id: "storm",   unlockAt: 2,  label: "+ 涨潮往中间跑", text: "涨潮大圈来了赶紧往中间跑" },
  { id: "berry",   unlockAt: 4,  label: "+ 平时吃草莓长大", text: "平时专心吃草莓长大" },
  { id: "flee",    unlockAt: 7,  label: "+ 体力不到35%开溜", text: "体力不到 35% 就绕边开溜" },
  { id: "chicken", unlockAt: 17, label: "+ 看到烤鸡优先抢", text: "看到超级烤鸡优先抢" },
  { id: "weak",    unlockAt: 17, label: "+ 专追体力<45%残血", text: "专挑体力不到 45% 的小动物追着拍" },
  { id: "kite",    unlockAt: 21, label: "+ 边退边丢球放风筝", text: "遇到对手边退边丢球放风筝" },
  { id: "strong",  unlockAt: 23, label: "+ 遇到大佬先躲开", text: "遇到比我胖的大佬先躲远点" }
];

const CHAPTERS = [
  { id: 1, icon: "🐣", title: "第1章 · 唤醒呆呆兽", badge: "🏅 顺序工程师", range: [1, 5] },
  { id: 2, icon: "🎯", title: "第2章 · 拒绝模糊",   badge: "🏅 量化工程师", range: [6, 10] },
  { id: 3, icon: "⚡", title: "第3章 · 驯服绝招",   badge: "🏅 逻辑大师",   range: [11, 15] },
  { id: 4, icon: "🐛", title: "第4章 · 抓虫除Bug",  badge: "🏅 Debug 侦探", range: [16, 20] },
  { id: 5, icon: "🧭", title: "第5章 · 战术流派",   badge: "🏅 算法策略师", range: [21, 25] },
  { id: 6, icon: "🌍", title: "第6章 · 达尔文生态", badge: "🏅 进化科学家", range: [26, 30] }
];

// 6 Zero-Basis 30-Second Chapter Mini-Lessons (Plain Chinese for 14-year-olds!)
const CHAPTER_LESSONS = {
  1: {
    subtitle: "零基础 30 秒入门：先认识 Python 里最常用的 3 个“魔法词”！",
    cards: [
      { code: "def", meaning: "给小动物建一个大脑", example: "def think(pet):  →  意思是“下面开始教小动物怎么思考！”" },
      { code: "if / elif", meaning: "如果…… / 否则如果……", example: "电脑永远【从上往下】查：先看第 1 条 if，不满足才看下一条 elif！" },
      { code: "return", meaning: "拍板决定！立刻去做", example: "return run_to_center()  →  一旦拍板往中间跑，这回合就不看后面的规则了！" }
    ],
    tip: "记住：写代码就像给小动物写“行动清单”，排在越上面的越先执行！"
  },
  2: {
    subtitle: "为什么电脑看不懂“危险、残血”？学会用盒子和数字跟电脑说话！",
    cards: [
      { code: "=", meaning: "把数字存进小盒子里（赋值）", example: "DANGER_HP = 35  →  把 35 放进叫「危险血量」的盒子里，随时拿来用！" },
      { code: "<  >", meaning: "小于 / 大于（比较大小）", example: "pet.hp_pct < 35  →  问电脑：当前血量是不是比 35 小？" },
      { code: "True / False", meaning: "成立（是） / 不成立（不是）", example: "血量 30 时 30 < 35 是 True（立刻逃跑）；血量 40 时是 False（继续吃草莓）！" }
    ],
    tip: "在代码里，= 不是数学的等于，而是「把右边的数装进左边的变量盒子」！"
  },
  3: {
    subtitle: "想让绝招不乱放？认识把两个条件粘在一起的“逻辑胶水”！",
    cards: [
      { code: "and", meaning: "并且（两个条件全成立才算）", example: "skill_ready and enemy_dist < 250  →  冷却好了【且】对手靠近，才挥大巴掌！" },
      { code: "or", meaning: "或者（只要满足一个就行）", example: "hp < 40 or chased  →  血少【或者】被追，占一样就立刻开溜！" },
      { code: ":  与缩进", meaning: "冒号 + 往右空 4 格", example: "if 后加冒号 :，下一行往右缩进，表示“这行动作听上面 if 的指挥”！" }
    ],
    tip: "记住区分：and 像双钥匙保险箱（缺一不可），or 像两扇任意门（开一扇就能走）！"
  },
  4: {
    subtitle: "为什么有些规则写了对局里却是 0%？认识「兜底」和「抓虫 Debug」！",
    cards: [
      { code: "else:", meaning: "否则（全都算不上时的兜底）", example: "前面所有 if / elif 都不成立时，才会走到 else:（所以必须放最后！）" },
      { code: "死代码 Bug", meaning: "永远执行不到的僵尸代码", example: "如果把 if True:（永远成立）放上面，它下面的代码就像被门堵死，永远 0%！" },
      { code: "Debug", meaning: "抓虫 / 排错", example: "程序员 70% 的时间都在 Debug：观察哪里出怪事 → 调换顺序/改条件 → 重跑验证！" }
    ],
    tip: "好代码的顺序秘诀：最紧急、最具体的条件放最上面，平时兜底的放最下面！"
  },
  5: {
    subtitle: "读懂代码里的「点号 .」，学会给小动物设计高手战术！",
    cards: [
      { code: "点号 .", meaning: "中文里的「……的……」", example: "pet.hp_pct 表示萌兽的体力百分比；enemy.level 表示对手的等级！" },
      { code: "Trade-off", meaning: "参数权衡（没有两全其美）", example: "逃跑线调高很安全但抢不到人头；调低很猛但容易晕——高手都在找平衡点！" },
      { code: "Kiting", meaning: "放风筝（边退边打）", example: "代码同时算「往后退 + 侧身绕圈」，远程小动物就能把慢速壮熊耗晕！" }
    ],
    tip: "以后再看到 A.B 这种写法，直接心里翻译成「A 的 B」，瞬间就能读懂！"
  },
  6: {
    subtitle: "最后冲刺！看看换一张地图时，底层代码究竟发生了什么变化！",
    cards: [
      { code: "Config", meaning: "环境参数配置", example: "换去火山岛/雪原，游戏引擎一行没改，只是把伤害倍率、移速倍率改了几个数字！" },
      { code: "MAP_SEED", meaning: "固定随机种子", example: "锁定同一个种子编号，每次都会生成完全一样的地图，用来做公平的「控制变量实验」！" },
      { code: "Fitness", meaning: "环境适应度（自然选择）", example: "没有永远第一的秘籍！能根据环境参数动态调整策略，才是真正的赢家！" }
    ],
    tip: "恭喜来到最后一章！通完第 30 关就能毕业进入【自由工坊 + 全班 30 兽大乱斗】！"
  }
};

const ANIMALS = [
  { id: "cat",     emoji: "🐱", name: "大橘猫", slogan: "先吃饱再拍你！", body: "#ff9f43", belly: "#fff6e5", ear: "#e67e22", proj: "#ffbe76", stats: { spd: 5, atk: 5, vis: 4, def: 6 },
    skill: { icon: "🐟", name: "偷吃小鱼干", cd: 10, desc: "立刻回复一大口体力", bestTrigger: "hp_65" } },
  { id: "corgi",   emoji: "🐶", name: "柯基犬", slogan: "跑得比谁都快！", body: "#f4a261", belly: "#fff3e0", ear: "#d97a38", proj: "#e9c46a", stats: { spd: 8, atk: 6, vis: 4, def: 2 },
    skill: { icon: "💨", name: "电动小马达", cd: 9, desc: "3 秒飞奔加速 +55%", bestTrigger: "enemy_close" } },
  { id: "panda",   emoji: "🐼", name: "滚滚熊", slogan: "竹子归我别抢！", body: "#ffffff", belly: "#f3f4f6", ear: "#2d3142", proj: "#6dd58c", stats: { spd: 4, atk: 6, vis: 3, def: 7 },
    skill: { icon: "🎋", name: "太极大翻滚", cd: 9.5, desc: "震波弹飞周围对手", bestTrigger: "enemy_close" } },
  { id: "fox",     emoji: "🦊", name: "小狐狸", slogan: "追不到我吧～",   body: "#ff7849", belly: "#fff3e6", ear: "#c94a1f", proj: "#ff9f68", stats: { spd: 6, atk: 5, vis: 7, def: 2 },
    skill: { icon: "🔥", name: "狐火三连丢", cd: 7.5, desc: "一次丢出 3 颗小火球", bestTrigger: "enemy_close" } },
  { id: "bunny",   emoji: "🐰", name: "垂耳兔", slogan: "打不过就蹦走！", body: "#fff5f7", belly: "#ffe4ec", ear: "#ffadc6", proj: "#ff8c42", stats: { spd: 9, atk: 4, vis: 5, def: 2 },
    skill: { icon: "🌀", name: "兔子急跳墙", cd: 8.5, desc: "超远瞬移拉开距离", bestTrigger: "hp_65" } },
  { id: "duck",    emoji: "🦆", name: "呆头鸭", slogan: "烤鸡都是我的！", body: "#ffd447", belly: "#fff7cc", ear: "#ff9f1c", proj: "#6ec6ff", stats: { spd: 5, atk: 5, vis: 5, def: 5 },
    skill: { icon: "🧲", name: "嘎嘎大吸尘", cd: 9, desc: "把周围草莓全吸过来", bestTrigger: "snack_near" } },
  { id: "bear",    emoji: "🐻", name: "憨棕熊", slogan: "谁敢动我蜂蜜！", body: "#a66d4f", belly: "#e8c8ad", ear: "#7d4e35", proj: "#ffb703", stats: { spd: 4, atk: 8, vis: 2, def: 6 },
    skill: { icon: "🍯", name: "蜜糖大巴掌", cd: 8, desc: "超大巴掌高伤击退", bestTrigger: "enemy_close" } },
  { id: "penguin", emoji: "🐧", name: "胖企鹅", slogan: "滑着丢大雪球！", body: "#455a75", belly: "#ffffff", ear: "#2e3d52", proj: "#90e0ef", stats: { spd: 5, atk: 5, vis: 6, def: 4 },
    skill: { icon: "🧊", name: "急冻大雪球", cd: 8, desc: "砸中对手冰冻减速", bestTrigger: "enemy_close" } },
  { id: "raccoon", emoji: "🦝", name: "小浣熊", slogan: "我偷偷捡大餐！", body: "#8d99ae", belly: "#edf2f4", ear: "#4a5568", proj: "#ffd166", stats: { spd: 7, atk: 5, vis: 6, def: 2 },
    skill: { icon: "🍃", name: "隐身小树叶", cd: 11, desc: "隐身 3 秒还能回血", bestTrigger: "hp_65" } },
  { id: "frog",    emoji: "🐸", name: "大眼蛙", slogan: "老远就看见你！", body: "#6ad47b", belly: "#e6fbe9", ear: "#3eb559", proj: "#72efdd", stats: { spd: 5, atk: 5, vis: 8, def: 2 },
    skill: { icon: "🫧", name: "追踪大泡泡", cd: 8, desc: "吐出会拐弯的大泡泡", bestTrigger: "enemy_close" } },
  { id: "hedge",   emoji: "🦔", name: "刺猬球", slogan: "缩球谁也拍不动", body: "#b08968", belly: "#ede0d4", ear: "#6c584c", proj: "#dda15e", stats: { spd: 3, atk: 5, vis: 3, def: 9 },
    skill: { icon: "✨", name: "缩球铁刺盾", cd: 10.5, desc: "减伤 70% 弹出一圈刺", bestTrigger: "hp_65" } },
  { id: "dino",    emoji: "🦖", name: "小奶龙", slogan: "见面先拍两下！", body: "#52d1a0", belly: "#fff3b0", ear: "#2b9c73", proj: "#ff5c8a", stats: { spd: 6, atk: 9, vis: 2, def: 3 },
    skill: { icon: "🔥", name: "嗷呜喷火圈", cd: 9, desc: "四周喷火 + 攻击大涨", bestTrigger: "enemy_close" } },
  // 6 Secret Unlockable Cartoon IP Characters (unlocked after completing all 30 levels!)
  { id: "pikachu",   secret: true, emoji: "⚡", name: "皮卡丘",   slogan: "皮卡皮卡！十万伏特！", body: "#ffd93d", belly: "#fff3b0", ear: "#2b2122", proj: "#ffe600", stats: { spd: 7, atk: 7, vis: 4, def: 2 },
    skill: { icon: "⚡", name: "十万伏特", cd: 8.5, desc: "周身放电震伤并麻痹减速对手", bestTrigger: "enemy_close" } },
  { id: "ultraman",  secret: true, emoji: "🦸", name: "奥特曼",   slogan: "相信光吗？吃我光线！", body: "#cfd8dc", belly: "#e53935", ear: "#b0bec5", proj: "#38bdf8", stats: { spd: 5, atk: 8, vis: 5, def: 2 },
    skill: { icon: "✨", name: "斯派修姆光线", cd: 8.5, desc: "朝前连射三道高速光波", bestTrigger: "enemy_close" } },
  { id: "wukong",    secret: true, emoji: "🐒", name: "齐天大圣", slogan: "俺老孙来也！",         body: "#d98a4e", belly: "#ffe0b2", ear: "#b5651d", proj: "#ffd166", stats: { spd: 7, atk: 7, vis: 3, def: 3 },
    skill: { icon: "🥢", name: "金箍棒横扫", cd: 9, desc: "360°震飞周围对手并短暂加速", bestTrigger: "enemy_close" } },
  { id: "doraemon",  secret: true, emoji: "🔔", name: "蓝胖子",   slogan: "掏出铜锣烧回一口！",   body: "#29b6f6", belly: "#ffffff", ear: "#0288d1", proj: "#ffca28", stats: { spd: 4, atk: 5, vis: 5, def: 6 },
    skill: { icon: "🚪", name: "任意门回血", cd: 10, desc: "瞬移拉开距离并吃铜锣烧回血", bestTrigger: "hp_65" } },
  { id: "spongebob", secret: true, emoji: "🧽", name: "海绵宝宝", slogan: "我准备好了！我准备好了！", body: "#ffeb3b", belly: "#ffffff", ear: "#fbc02d", proj: "#80deea", stats: { spd: 5, atk: 4, vis: 4, def: 7 },
    skill: { icon: "🫧", name: "超级泡泡盾", cd: 10, desc: "减伤 70% 并弹出一圈大泡泡", bestTrigger: "hp_65" } },
  { id: "godzilla",  secret: true, emoji: "🦎", name: "哥斯拉",   slogan: "嗷呜——原子吐息！",     body: "#455a64", belly: "#78909c", ear: "#00e5ff", proj: "#00e5ff", stats: { spd: 3, atk: 9, vis: 3, def: 5 },
    skill: { icon: "☄️", name: "原子吐息", cd: 9.5, desc: "蓝色能量波爆发 + 攻击大涨", bestTrigger: "enemy_close" } },
  // 2 Overpowered Secret Teacher Bosses (manually unlocked by Teacher!)
  { id: "teacher_li",  secret: true, teacherBoss: true, emoji: "👨‍🏫", name: "李老师", slogan: "这道题我讲过三遍了！", body: "#ffe0bd", belly: "#1e3a8a", ear: "#2b2122", proj: "#f59e0b", stats: { spd: 8, atk: 10, vis: 8, def: 8 },
    skill: { icon: "📐", name: "满堂灌激光", cd: 6.5, desc: "【超标】12 方向金色光弹齐发 + 震飞 + 回血！", bestTrigger: "enemy_close" } },
  { id: "teacher_sun", secret: true, teacherBoss: true, emoji: "🧑‍🏫", name: "孙老师", slogan: "今天作业加倍，谁敢跑？", body: "#ffe0bd", belly: "#6d28d9", ear: "#2b2122", proj: "#a855f7", stats: { spd: 9, atk: 10, vis: 7, def: 8 },
    skill: { icon: "📚", name: "随堂测验领域", cd: 6.5, desc: "【超标】超大范围群体减速重伤 + 无敌护盾 + 暴走！", bestTrigger: "enemy_close" } }
];

const FUN_NAMES = ["干饭大橘", "小短腿阿柴", "糯米团子", "脆脆浣熊", "暴躁奶龙", "圆滚胖达", "嘎嘎黄鸭", "闪电垂耳兔"];

const PRESETS = {
  reaper:    "涨潮大圈来了赶紧往中间跑，体力不到 35% 就绕边开溜，看到超级烤鸡优先抢，专挑体力不到 45% 的小动物追着拍，平时吃草莓长大",
  turtle:    "涨潮大圈来了赶紧往中间跑，体力不到 50% 就绕边开溜，遇到比我胖的大佬先躲开，平时专心吃草莓长大",
  kiter:     "涨潮大圈来了赶紧往中间跑，体力不到 35% 就绕边开溜，遇到对手边退边丢球放风筝，平时吃草莓长大",
  berserker: "涨潮大圈来了赶紧往中间跑，体力不到 20% 再开溜，看到烤鸡优先抢，遇到对手冲上去贴贴拍晕"
};

const BIOMES = [
  { id: "meadow",   icon: "🌿", name: "阳光草坪",
    shortRule: "⚖️ 均衡基准场 · 正常涨潮与草莓",
    desc: "暖洋洋的标准对照草坪！无极端规则，最适合检验基础策略稳不稳。",
    traits: ["🍓 草莓与烤鸡分布均衡", "🌊 24 秒正常涨潮缩圈", "⚖️ 伤害/移速/冷却全 1.0x 基准"],
    tacticTip: "标准均衡场！最适合当对照组，拿你在这里的策略去挑战下面 4 个极端场地！",
    bg: "#a5e887", bgAlt: "#98df79", deco: "flowers", stormFill: "rgba(56, 174, 248, 0.34)", stormStroke: "#ffffff",
    speedMul: 1, visionMul: 1, dmgMul: 1, xpMul: 1, healMul: 1.15, orbDensity: 1.1, centerOrbBias: 0.35, superOrbProb: 0.16,
    stormStart: 24, stormRate: 4.4, stormDmgMul: 1, noStorm: false, skillCdMul: 1.0, fireRateMul: 1.0, killHealPct: 0, strawberryBoost: false, fogOverlay: false, extraCoreDrop: 0 },
  { id: "volcano",  icon: "🌋", name: "甜甜火山岛",
    shortRule: "🔥 绝招冷却减半 · 中心烤鸡翻倍 · 伤害+35%",
    desc: "岩浆充能全场狂暴！绝招冷却减半、中心堆满烤鸡、拍人更痛 +35%！",
    traits: ["⚡ 绝招冷却减半（CD ×0.55 狂放大招！）", "🍗 烤鸡刷新翻倍且 88% 聚在火山中心", "💥 全员攻击伤害 +35% 贴脸秒杀"],
    tacticTip: "技能强的萌兽主场！务必把绝招触发条件写精准，同时调高逃跑血线防被秒！",
    bg: "#ffd79d", bgAlt: "#fcc882", deco: "lava_center", stormFill: "rgba(255, 92, 92, 0.32)", stormStroke: "#ff5733",
    speedMul: 1.05, visionMul: 0.95, dmgMul: 1.35, xpMul: 1.2, healMul: 0.9, orbDensity: 1.05, centerOrbBias: 0.88, superOrbProb: 0.36,
    stormStart: 18, stormRate: 5.2, stormDmgMul: 1.25, noStorm: false, skillCdMul: 0.55, fireRateMul: 1.05, killHealPct: 0, strawberryBoost: false, fogOverlay: false, extraCoreDrop: 0 },
  { id: "ice",      icon: "❄️", name: "冰激凌雪原",
    shortRule: "🛡️ 完全无毒圈 · 草莓经验×2 & 回血×2.2",
    desc: "完全没有毒圈缩圈！冰甜超级草莓经验翻倍、回血 2.2 倍，雪地移速偏慢（0.78x），75 秒后开启终局 10 倍狂暴决出唯一霸主！",
    traits: ["🛡️ 完全无毒圈（永不缩圈、无圈外扣血！）", "🍓 超级草莓翻倍（经验 ×2.0 · 回血 ×2.2）", "🧊 75 秒发育冲上 Lv.10+ 巨兽，终局 10 倍狂暴决胜"],
    tacticTip: "没有涨潮毒圈！「躲涨潮」规则完全用不上，把优先级全留给吃双倍草莓疯狂发育与放风筝！",
    bg: "#d8f3ff", bgAlt: "#c7ebfc", deco: "snow", stormFill: "rgba(99, 132, 255, 0.30)", stormStroke: "#4d7cff",
    speedMul: 0.78, visionMul: 1.1, dmgMul: 0.92, xpMul: 2.0, healMul: 2.2, orbDensity: 1.15, centerOrbBias: 0.4, superOrbProb: 0.14,
    stormStart: 999, stormRate: 0, stormDmgMul: 0, noStorm: true, skillCdMul: 1.0, fireRateMul: 1.0, killHealPct: 0, strawberryBoost: true, fogOverlay: false, extraCoreDrop: 0 },
  { id: "mushroom", icon: "🌙", name: "萤火蘑菇林",
    shortRule: "🌫️ 深紫极暗迷雾 · 拍晕爆3烤鸡+瞬回40%血",
    desc: "极暗迷雾视野骤降至 0.55 倍！但每拍晕 1 个对手就爆出 3 只烤鸡并瞬回 40% 血，暗杀收割流天堂！",
    traits: ["🌫️ 深紫迷雾视野骤降（0.55x 贴脸遭遇）", "🍗 拍晕对手狂爆 3 只烤鸡（发育暴涨）", "💚 击杀瞬间回复 40% 最大体力（一穿五！）"],
    tacticTip: "收割残血的收益拉满！只要能连续拍晕残血对手就能无限回血滚雪球！",
    bg: "#d8ccff", bgAlt: "#cbbbf9", deco: "mushrooms", stormFill: "rgba(139, 92, 246, 0.34)", stormStroke: "#8b5cf6",
    speedMul: 1.04, visionMul: 0.55, dmgMul: 1.12, xpMul: 1.15, healMul: 1.05, orbDensity: 1.05, centerOrbBias: 0.42, superOrbProb: 0.16,
    stormStart: 25, stormRate: 4.4, stormDmgMul: 1.0, noStorm: false, skillCdMul: 0.9, fireRateMul: 1.0, killHealPct: 0.4, strawberryBoost: false, fogOverlay: true, extraCoreDrop: 2 },
  { id: "beach",    icon: "⛈️", name: "暴走雷雨滩",
    shortRule: "⚡ 移速攻速闪电超频 · 10秒极速巨浪 · 升级×1.8",
    desc: "雷电加持全场狂飙（移速 1.32x、攻速 1.3x、经验 1.8x），但 10 秒就开始极速大涨潮且圈外扣血 1.85 倍！",
    traits: ["⚡ 闪电超频（移速 1.32x · 攻速 1.30x）", "🚀 经验 ×1.8 极速升级 + 绝招 CD ×0.75", "🌊 10 秒极速巨浪（圈外伤害 ×1.85！）"],
    tacticTip: "生死时速！必须把「涨潮往中间跑」排在第 1 条，否则高速混战中瞬间被海浪冲晕！",
    bg: "#ffebb3", bgAlt: "#fde097", deco: "shells", stormFill: "rgba(28, 132, 232, 0.42)", stormStroke: "#0077cc",
    speedMul: 1.32, visionMul: 1.02, dmgMul: 1.12, xpMul: 1.8, healMul: 1.0, orbDensity: 1.25, centerOrbBias: 0.55, superOrbProb: 0.22,
    stormStart: 10, stormRate: 6.8, stormDmgMul: 1.85, noStorm: false, skillCdMul: 0.75, fireRateMul: 1.3, killHealPct: 0, strawberryBoost: false, fogOverlay: false, extraCoreDrop: 1 }
];

const EVO_TIERS = [
  { lv: 1,  xp: 0,    name: "萌新小兽", radius: 16, dmgMul: 1.00, hpBonus: 0   },
  { lv: 2,  xp: 40,   name: "贪吃胖团", radius: 19, dmgMul: 1.14, hpBonus: 45  },
  { lv: 3,  xp: 95,   name: "暴走萌主", radius: 22, dmgMul: 1.28, hpBonus: 100 },
  { lv: 4,  xp: 170,  name: "派对霸王", radius: 25, dmgMul: 1.44, hpBonus: 165 },
  { lv: 5,  xp: 265,  name: "传说巨兽", radius: 29, dmgMul: 1.62, hpBonus: 245 },
  { lv: 6,  xp: 380,  name: "史诗兽王", radius: 32, dmgMul: 1.78, hpBonus: 330 },
  { lv: 7,  xp: 515,  name: "穹顶战神", radius: 35, dmgMul: 1.94, hpBonus: 420 },
  { lv: 8,  xp: 670,  name: "星辰主宰", radius: 38, dmgMul: 2.10, hpBonus: 520 },
  { lv: 9,  xp: 845,  name: "宇宙萌皇", radius: 40, dmgMul: 2.26, hpBonus: 630 },
  { lv: 10, xp: 1040, name: "终极神话", radius: 42, dmgMul: 2.42, hpBonus: 750 }
];

const CLASSMATE_NAMES = [
  "林小宇", "陈思琪", "张浩然", "王语嫣", "李明哲", "赵子涵", "周毅", "吴佳怡", "郑凯文", "孙沐阳",
  "徐若汐", "黄俊熙", "马可欣", "高天宇", "何雨桐", "罗子轩", "梁诗语", "谢云帆", "宋知行", "唐思远",
  "许嘉禾", "邓博文", "冯婉清", "曹瑞霖", "彭子墨", "曾可馨", "萧然", "沈星河", "杜明轩"
];

const BOT_ARCHETYPES = [
  { name: "干饭苟王流", strategy: PRESETS.turtle },
  { name: "抢饭补刀流", strategy: PRESETS.reaper },
  { name: "暴躁贴贴流", strategy: PRESETS.berserker },
  { name: "风筝拉扯流", strategy: PRESETS.kiter }
];

class SoundFX {
  constructor() { this.enabled = true; this.ctx = null; this.lastPop = 0; }
  init() {
    if (!this.ctx && (typeof window !== "undefined") && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }
  tone(f1, f2, dur, type = "sine", vol = 0.055) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f1, now);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + dur);
  }
  boing() { this.tone(320, 680, 0.14, "sine", 0.07); }
  shoot(p) {
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    if (!p && now - this.lastPop < 110) return;
    this.lastPop = now;
    this.tone(p ? 540 : 420, p ? 780 : 560, 0.055, "sine", p ? 0.045 : 0.015);
  }
  eat(s) { this.tone(s ? 580 : 460, s ? 1160 : 820, 0.11, "sine", s ? 0.07 : 0.04); }
  bonk(p) {
    this.tone(280, 95, 0.19, "triangle", p ? 0.085 : 0.035);
    if (p) setTimeout(() => this.tone(620, 960, 0.14, "sine", 0.06), 60);
  }
  grow() { [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.tone(f, f * 1.05, 0.14, "sine", 0.055), i * 50)); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.2, "triangle", 0.07), i * 75)); }
  oops() { [360, 260, 180].forEach((f, i) => setTimeout(() => this.tone(f, f * 0.85, 0.14, "triangle", 0.06), i * 80)); }
}
const sfx = new SoundFX();
