// =========================================================================
// COMPLETE 6-CHAPTER x 5-LEVEL = 30-LEVEL SCIENCE CAMP CURRICULUM
// Every level is deterministic, 1-screen-1-task, big-font, with Python Diff!
// =========================================================================
const LEVELS_30 = [
  // ======================= CHAPTER 1: 唤醒呆呆兽 (L1-L5) =======================
  {
    id: 1, chapter: 1, type: "adopt_v0",
    tag: "第 1 关 · 领养萌兽",
    title: "先挑一只你的萌兽，看看刚出生的它多呆！🐣",
    battle: { kind: "v0_test", durationSec: 12 },
    codeConcept: "默认空循环 · Default Loop",
    codeEn: [
      "def think(pet):",
      "    # 什么 if 判断都没写，只能原地转圈",
      "    return spin_in_place()"
    ],
    codeZh: [
      "def 思考(萌兽):",
      "    # 什么 if 判断都没写，只能原地转圈",
      "    return 原地转圈()"
    ],
    takeaway: "程序不会自己变聪明：不写判断逻辑，电脑只会一遍遍执行默认动作。"
  },
  {
    id: 2, chapter: 1, type: "quiz_unlock",
    tag: "第 2 关 · 程序执行",
    title: "函数里只有一行 return 原地转圈()。脚边出现草莓后，下一次调用会做什么？",
    unlockText: "🌊 解锁新积木：【涨潮往中间跑】",
    promptCodeEn: [
      "def think(pet):",
      "    return spin_in_place()  # 脚边现在有草莓"
    ],
    promptCodeZh: [
      "def 思考(萌兽):",
      "    return 原地转圈()       # 脚边现在有草莓"
    ],
    options: [
      { id: "a", text: "走向草莓", ok: false, hint: "函数里没有检查草莓的语句，程序不会自己猜你想吃草莓。" },
      { id: "b", text: "原地转圈", ok: true },
      { id: "c", text: "停下等待", ok: false, hint: "函数明确写了 return 原地转圈()，每次调用都会直接执行它。" }
    ],
    correctExplain: "函数直接返回转圈动作，没有检查草莓的条件，所以只能原地转圈。",
    verifyTask: { kind: "l2_click_line" },
    codeConcept: "程序执行与条件语句 · Execution & if",
    codeEn: [
      "- return spin_in_place()       # 以前：只会转圈",
      "+ if in_storm:                 # 解锁：检查是否在圈外",
      "+     return run_to_center()   # 赶紧往中间跑！"
    ],
    codeZh: [
      "- return 原地转圈()            # 以前：只会转圈",
      "+ if 在涨潮圈外:               # 解锁：检查是否在圈外",
      "+     return 往中间跑()        # 赶紧往中间跑！"
    ],
    takeaway: "程序只按写出的代码执行；加上 if 条件后，它才开始根据环境改变动作。"
  },
  {
    id: 3, chapter: 1, type: "order_puzzle",
    tag: "第 3 关 · 动物诊所 ①",
    title: "救活总被淹晕的大橘猫！🐱",
    mission: "🌊 大橘猫每次都被圈外的草莓引诱过去，结果被涨潮淹晕！请检查下面 2 条规则的执行逻辑，自己找出病因并修复它。",
    rules: [
      { id: "c1_orb", condition: { type: "orb_near" }, action: { type: "collect_orb" }, label: "🍓 看到草莓 → 冲去吃草莓" },
      { id: "c1_storm", condition: { type: "in_storm" }, action: { type: "move_center" }, label: "🌊 涨潮水圈来了 → 赶紧往中间跑" }
    ],
    battle: { kind: "drowning_cat", durationSec: 12, biomeIdx: 4, seed: 202601 },
    codeConcept: "if / elif 优先级",
    codeEn: [
      "- if near_berry:       # 以前：先捡草莓（淹死！）",
      "-     eat_berry()",
      "+ if in_storm:         # 现在：保命放第 1 行！",
      "+     run_to_center()",
      "+ elif near_berry:     # 安全了再吃草莓",
      "+     eat_berry()"
    ],
    codeZh: [
      "- if 附近有草莓:       # 以前：先捡草莓（淹死！）",
      "-     去捡草莓()",
      "+ if 在涨潮圈外:       # 现在：保命放第 1 行！",
      "+     往中间跑()",
      "+ elif 附近有草莓:     # 安全了再吃草莓",
      "+     去捡草莓()"
    ],
    takeaway: "程序从上往下查，命中第 1 个条件就直接执行——顺序写反就是经典逻辑 Bug！"
  },
  {
    id: 4, chapter: 1, type: "type_strategy",
    tag: "第 4 关 · 亲手写指令",
    title: "亲手用中文教你的小动物「躲涨潮 + 吃草莓」！✍️",
    unlockText: "🍓 解锁新积木：【平时吃草莓长大】",
    mission: "试着自己打字！写两句话：<b>先教它涨潮往中间跑，再教它平时吃草莓长大</b>。",
    placeholder: "例如：涨潮大圈来了往中间跑，平时吃草莓长大",
    hintText: "提示：包含「涨潮...往中间跑」和「吃草莓」两个意思，且躲涨潮排前面！",
    validate: (comp) => {
      const iStorm = comp.rules.findIndex(r => r.condition.type === "in_storm");
      const iOrb = comp.rules.findIndex(r => r.condition.type === "orb_near");
      if (iStorm === -1) return "还缺一句「涨潮往中间跑」哦！";
      if (iOrb === -1) return "还缺一句「吃草莓长大」哦！";
      if (iStorm > iOrb) return "注意顺序！把「涨潮往中间跑」写在「吃草莓」前面才不会被淹晕！";
      return null;
    },
    battle: { kind: "beach_survive", durationSec: 12, biomeIdx: 4, seed: 202604, bots: 2 },
    codeConcept: "自然语言 → if / elif",
    codeEn: [
      "def think(pet):",
      "+   if in_storm:        return run_to_center()",
      "+   elif near_berry:    return eat_berry()",
      "    else:               return roam_around()"
    ],
    codeZh: [
      "def 思考(萌兽):",
      "+   if 在涨潮圈外:      return 往中间跑()",
      "+   elif 附近有草莓:    return 吃草莓长大()",
      "    else:               return 四处逛逛()"
    ],
    takeaway: "AI 帮你把两句中文大白话，翻译成了两层井井有条的 if / elif 代码！"
  },
  {
    id: 5, chapter: 1, type: "battle_boss", isBoss: true,
    tag: "第 5 关 · 第 1 章 Boss",
    title: "🏆 雷雨滩生存大考：撑满 14 秒拿徽章！⛈️",
    unlockText: "🏅 获得【顺序工程师】章节徽章！",
    mission: "暴走雷雨滩 5 秒就极速涨潮！确认你的规则顺序正确，带你的萌兽活满 <b>14 秒</b> 即可毕业第 1 章！",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，平时专心吃草莓长大",
    battle: { kind: "beach_survive", durationSec: 14, biomeIdx: 4, seed: 202605, bots: 4 },
    codeConcept: "顺序控制 · Control Flow",
    codeEn: [
      "# 第 1 章毕业代码：保命永远在第 1 行！",
      "if in_storm:        run_to_center()",
      "elif near_berry:    eat_berry()"
    ],
    codeZh: [
      "# 第 1 章毕业代码：保命永远在第 1 行！",
      "if 在涨潮圈外:      往中间跑()",
      "elif 附近有草莓:    吃草莓长大()"
    ],
    takeaway: "恭喜通关第 1 章！把最紧急的保命逻辑排在最前面，是所有自动驾驶和游戏 AI 的铁律。"
  },

  // ======================= CHAPTER 2: 拒绝模糊 (L6-L10) =======================
  {
    id: 6, chapter: 2, type: "type_strategy",
    tag: "第 6 关 · 模糊词翻车现场",
    title: "故意写一句「遇到危险就跑」，看看解析器的默认预设值有多离谱！😂",
    mission: "如果不给具体数字，本地解析器只能套用一个离谱的默认预设值！直接点下面按钮（或输入「遇到危险就跑」），看看它把“危险”映射成了什么！",
    prefill: "遇到危险就跑，平时吃草莓长大",
    placeholder: "试试输入：遇到危险就跑，平时吃草莓长大",
    allowFuzzyPass: true,
    validate: (comp) => {
      if (comp.guesses.length === 0) return "这关是专门体验模糊词默认预设值的！先输入「遇到危险就跑」试试看吧！";
      return null;
    },
    battle: { kind: "fuzzy_showcase", durationSec: 10, biomeIdx: 0, seed: 202606, bots: 3 },
    codeConcept: "模糊需求陷阱 · Ambiguity",
    codeEn: [
      "# 你只说了“遇到危险就跑”，没写具体数字：",
      "- DANGER_HP = ???",
      "+ DANGER_HP = 96   # ⚠️ 本地解析器默认预设值：掉一点血就满场逃命！"
    ],
    codeZh: [
      "# 你只说了“遇到危险就跑”，没写具体数字：",
      "- 危险血量 = ???",
      "+ 危险血量 = 96    # ⚠️ 本地解析器默认预设值：掉一点血就满场逃命！"
    ],
    takeaway: "程序不会读心术！你不给出明确阈值，系统只能套用固定的默认预设值，往往与你的真实想法南辕北辙！"
  },
  {
    id: 7, chapter: 2, type: "quiz_unlock",
    tag: "第 7 关 · 条件和信息",
    title: "现在体力 40%，附近有没有草莓未知。仅凭这些信息，能确定哪一项？",
    unlockText: "💨 解锁新积木：【体力不到 35% 绕边开溜】",
    promptCodeEn: [
      "DANGER_HP = 35",
      "if pet.hp_pct < DANGER_HP:   # 已知：pet.hp_pct = 40",
      "    return flee_along_edge()",
      "elif near_berry:             # 已知：附近有没有草莓未知",
      "    return eat_berry()"
    ],
    promptCodeZh: [
      "危险血量 = 35",
      "if 萌兽体力 < 危险血量:      # 已知：萌兽体力 = 40",
      "    return 绕边撤退()",
      "elif 附近有草莓:             # 已知：附近有没有草莓未知",
      "    return 吃草莓()"
    ],
    options: [
      { id: "a", text: "这次一定去吃草莓", ok: false, hint: "40 < 35 为假后还要查「附近有没有草莓」，但草莓情况未知，不能断定一定去吃。" },
      { id: "b", text: "这次一定绕边撤退", ok: false, hint: "40 小于 35 为假，第一条撤退分支不会触发。" },
      { id: "c", text: "这次不会绕边撤退", ok: true }
    ],
    correctExplain: "40 < 35 为假，可以确定不会触发撤退；下一步是否吃草莓取决于未知的草莓信息。",
    verifyTask: { kind: "l7_pair_boundary" },
    codeConcept: "比较运算与充分条件 · Comparison (<)",
    codeEn: [
      "pet.hp_pct = 40   ->  40 < 35 is False（不会撤退）",
      "# 下一步取决于 near_berry 是否为 True",
      "# 边界验证：34 < 35 为 True，35 < 35 为 False！"
    ],
    codeZh: [
      "萌兽体力 = 40     ->  40 < 35 不成立（不会撤退）",
      "# 下一步取决于「附近有草莓」是否为真",
      "# 边界验证：34 < 35 成立，35 < 35 不成立！"
    ],
    takeaway: "第一条 if 不成立不代表第二条 elif 一定成立，同时要看清 < 与 <= 在边界 35% 的差别。"
  },
  {
    id: 8, chapter: 2, type: "param_lab",
    tag: "第 8 关 · 逃跑阈值自主实验！",
    title: "🔬 独立探究：给逃跑血线设计 3 次对照实验",
    mission: "你的动物现在只要受到一点伤害（<b>96%</b>）就会满场逃跑，导致几乎吃不到资源。<br/>请自己在 <b>5~95</b> 之间自由输入不同逃跑阈值，完成 <b>3 次对照实验</b>（允许故意试极端错误数字观察后果！），再总结你的结论。",
    seed: 202608,
    biomeIdx: 0,
    durationSec: 22,
    codeConcept: "量化阈值与权衡 · Parameter Tuning",
    buildCodeCard: (vals) => {
      const hp = vals.hp || 35;
      return {
        concept: "量化阈值与权衡 · Parameter Tuning",
        codeEn: [
          "- DANGER_HP = 96   # 以前：掉一点血就满场乱跑，吃不到草莓",
          `+ DANGER_HP = ${hp}   # 你通过 3 次实验选定的阈值！`
        ],
        codeZh: [
          "- 危险血量 = 96    # 以前：掉一点血就满场乱跑，吃不到草莓",
          `+ 危险血量 = ${hp}    # 你通过 3 次实验选定的阈值！`
        ],
        takeaway: `你用 3 次对照实验测出了 DANGER_HP = ${hp}% 的生存与资源权衡，这比背诵标准答案重要十倍！`
      };
    }
  },
  {
    id: 9, chapter: 2, type: "experiment_ab",
    tag: "第 9 关 · 控制变量小实验",
    title: "🔬 科学家押注：同一张地图，20% 还是 50% 血线活更久？",
    mission: "地图种子锁定为 <b>#202609</b>（对手和草莓位置完全一样），只改逃跑血线！先猜一猜谁更稳，再一键双跑验证！",
    seed: 202609,
    biomeIdx: 0,
    choices: [
      { id: "20", icon: "🔥", text: "我猜本次 20% 血线存活更久" },
      { id: "50", icon: "🛡️", text: "我猜本次 50% 血线存活更久" },
      { id: "tie", icon: "⚖️", text: "我猜本次两组成绩打平" }
    ],
    codeConcept: "控制变量与随机种子 · Seed",
    codeEn: [
      "MAP_SEED = 202609   # 锁定同一个地图种子！",
      "# 实验 A：DANGER_HP = 20",
      "# 实验 B：DANGER_HP = 50  (只改 1 个变量！)"
    ],
    codeZh: [
      "地图种子 = 202609   # 锁定同一个地图种子！",
      "# 实验 A：危险血量 = 20",
      "# 实验 B：危险血量 = 50  (只改 1 个变量！)"
    ],
    takeaway: "初中科学「控制变量法」在代码里就是锁定 MAP_SEED——只改 1 个参数，才能公平比出谁更强！"
  },
  {
    id: 10, chapter: 2, type: "battle_boss", isBoss: true,
    tag: "第 10 关 · 第 2 章 Boss",
    title: "🏆 三兽围剿突围战：活满 15 秒拿徽章！💨",
    unlockText: "🏅 获得【量化工程师】章节徽章！",
    mission: "3 只壮熊正向你包抄！用精确血线逃跑 + 躲涨潮 + 吃草莓，撑满 <b>15 秒</b> 即可通关！",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，体力不到 45% 就绕边开溜，平时专心吃草莓长大",
    battle: { kind: "three_bears", durationSec: 15, biomeIdx: 0, seed: 202610 },
    codeConcept: "阈值边界 · Boundary",
    codeEn: [
      "if in_storm:             run_to_center()",
      "elif pet.hp_pct < 45:    flee_along_edge()  # 提前避险！",
      "elif near_berry:         eat_berry()"
    ],
    codeZh: [
      "if 在涨潮圈外:           往中间跑()",
      "elif 萌兽体力 < 45:      绕边开溜()         # 提前避险！",
      "elif 附近有草莓:         吃草莓长大()"
    ],
    takeaway: "恭喜通关第 2 章！面对多只强敌围攻时，调高逃跑阈值是生存的关键！"
  },

  // ======================= CHAPTER 3: 驯服专属绝招 (L11-L15) =======================
  {
    id: 11, chapter: 3, type: "skill_puzzle",
    tag: "第 11 关 · 动物诊所 ②",
    title: "帮憨棕熊管住它的「🍯 蜜糖大巴掌」！🐻",
    mission: "憨棕熊总对着空气乱挥大巴掌！选一个最聪明的出手时机，1v1 拍晕铁头鸭！",
    speciesId: "bear",
    skillOptions: ["spam", "enemy_close", "snack_near"],
    initSkill: "spam",
    battle: { kind: "spam_bear", durationSec: 18, biomeIdx: 1, seed: 202603 },
    codeConcept: "and 守卫条件",
    codeEn: [
      "- if skill_ready:                      # 以前：好了就乱挥",
      "+ if skill_ready and enemy_dist < 250: # 且对手靠近才拍！",
      "      honey_slap()"
    ],
    codeZh: [
      "- if 技能冷却好了:                      # 以前：好了就乱挥",
      "+ if 技能冷却好了 and 对手距离 < 250:   # 且对手靠近才拍！",
      "      放蜜糖大巴掌()"
    ],
    takeaway: "用 and 把两个条件绑在一起，只有同时满足才放技能，绝不浪费冷却！"
  },
  {
    id: 12, chapter: 3, type: "quiz_unlock",
    tag: "第 12 关 · 上限和资源",
    title: "体力上限 100，小鱼干一次补 26 点，超出上限浪费。在哪个时刻使用，实际补得最少？",
    unlockText: "⚡ 正式解锁：你所选小动物的【专属绝招】！",
    promptCodeEn: [
      "MAX_HP = 100",
      "HEAL   = 26",
      "new_hp = min(MAX_HP, pet.hp + HEAL)"
    ],
    promptCodeZh: [
      "体力上限 = 100",
      "单次回血 = 26",
      "新体力 = min(体力上限, 当前体力 + 单次回血)"
    ],
    options: [
      { id: "a", text: "体力 50 时", ok: false, hint: "50 + 26 = 76，没有超过上限 100，实际完整补了 26 点。" },
      { id: "b", text: "体力 95 时", ok: true },
      { id: "c", text: "体力 74 时", ok: false, hint: "74 + 26 = 100，刚好补满，实际完整补了 26 点。" }
    ],
    correctExplain: "三个时刻实际分别补 26、5、26 点；体力 95 时有 21 点溢出浪费，补得最少。",
    verifyTask: { kind: "l12_hp_cap" },
    codeConcept: "资源上限与守卫 · Cap & Guard",
    codeEn: [
      "- if skill_ready:",
      "+ if skill_ready and pet.hp_pct < 65:",
      "      eat_dried_fish()  # 掉血再吃，避免溢出浪费！"
    ],
    codeZh: [
      "- if 技能冷却好了:",
      "+ if 技能冷却好了 and 萌兽体力 < 65:",
      "      偷吃小鱼干()      # 掉血再吃，避免溢出浪费！"
    ],
    takeaway: "当资源有上限时，给高冷却技能加上阈值守卫，才能避免溢出浪费。"
  },
  {
    id: 13, chapter: 3, type: "skill_puzzle",
    tag: "第 13 关 · 拯救贪吃大橘",
    title: "帮大橘猫管住「🐟 偷吃小鱼干」，反杀对手！🐱",
    mission: "大橘猫开局满血就把小鱼干吃了，等被打残时技能在冷却！帮它选对回血时机赢下单挑！",
    speciesId: "cat",
    skillOptions: ["spam", "hp_65", "snack_near"],
    initSkill: "spam",
    battle: { kind: "heal_cat_duel", durationSec: 20, biomeIdx: 0, seed: 202613 },
    codeConcept: "状态守卫 · State Guard",
    codeEn: [
      "+ if skill_ready and pet.hp_pct < 65:",
      "      eat_dried_fish()  # 残血一口奶回来反杀！"
    ],
    codeZh: [
      "+ if 技能冷却好了 and 萌兽体力 < 65:",
      "      偷吃小鱼干()      # 残血一口奶回来反杀！"
    ],
    takeaway: "同一个动物、同样的血量，只改了一行技能触发条件，结果就能从落败变成反杀！"
  },
  {
    id: 14, chapter: 3, type: "code_edit",
    tag: "第 14 关 · 亲手补全逻辑守卫！",
    title: "💻 独立调试：修好憨棕熊的布尔逻辑与出手距离",
    mission: "憨棕熊的「蜜糖大巴掌」飞行距离有限，现在总是离很远就空放！请自己决定逻辑运算符（<code>and</code> / <code>or</code>）和触发距离（<code>50~900</code> 任意测试），上场实测能否反杀对手！",
    codeTemplate: [
      { text: "# 自由修改运算符和触发距离，实测对技能命中的真实影响！", comment: true },
      { parts: ["if skill_ready ", { kind: "select", id: "op", options: ["or", "and"], init: "or" }, " enemy_dist < ", { kind: "number", id: "dist", init: 800, min: 50, max: 900 }, ":"] },
      { text: "    honey_slap()" }
    ],
    validateEdit: (vals) => {
      const d = parseInt(vals.dist, 10);
      if (isNaN(d) || d < 50 || d > 900) return "请输入 50~900 之间的数字进行实战测试！";
      return null;
    },
    buildSkillFromEdit: (vals) => (vals.op === "or" ? "spam" : "enemy_close"),
    buildOptsFromEdit: (vals) => ({ skillOp: vals.op, skillRange: parseInt(vals.dist, 10) }),
    battle: { kind: "spam_bear", durationSec: 18, biomeIdx: 1, seed: 202603 },
    codeConcept: "布尔运算与真实射程 · Boolean Guard",
    buildCodeCard: (vals) => ({
      concept: "布尔运算与真实射程 · Boolean Guard",
      codeEn: [
        "# 你的实战配置已真实生效于物理引擎：",
        `+ if skill_ready ${vals.op || "and"} enemy_dist < ${vals.dist || 250}:`,
        "      honey_slap()"
      ],
      codeZh: [
        "# 你的实战配置已真实生效于物理引擎：",
        `+ if 技能冷却好了 ${vals.op || "and"} 对手距离 < ${vals.dist || 250}:`,
        "      放蜜糖大巴掌()"
      ],
      takeaway: "你可以尝试把距离改成 450 或 80 亲眼观察空放/迟放的后果——真实物理约束决定参数边界！"
    })
  },
  {
    id: 15, chapter: 3, type: "battle_boss", isBoss: true,
    tag: "第 15 关 · 第 3 章 Boss",
    title: "🏆 绝招擂台赛：带你的萌兽单挑擂主！⚡",
    unlockText: "🏅 获得【逻辑大师】章节徽章！",
    mission: "给你的萌兽选对专属绝招条件，1v1 击败守擂对手，拿下第 3 章徽章！",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，遇到对手冲上去贴贴拍晕",
    showSkillPicker: true,
    battle: { kind: "hero_skill_duel", durationSec: 22, biomeIdx: 0, seed: 202615 },
    codeConcept: "逻辑守卫实战",
    codeEn: [
      "# 你的专属绝招已装备守卫条件！",
      "if skill_ready and best_moment:",
      "    use_signature_skill()"
    ],
    codeZh: [
      "# 你的专属绝招已装备守卫条件！",
      "if 技能冷却好了 and 最佳时机:",
      "    释放专属绝招()"
    ],
    takeaway: "恭喜通关第 3 章！从现在起，你自己的小动物永远带着驯服好的专属绝招上阵！"
  },

  // ======================= CHAPTER 4: 抓虫除Bug (L16-L20) =======================
  {
    id: 16, chapter: 4, type: "order_puzzle",
    tag: "第 16 关 · 抓出僵尸代码！",
    title: "救活小狐狸：哪条规则把「开溜保命」彻底挡死了？🦊",
    mission: "这只受伤小狐狸明明写了开溜规则，对局里触发率却是 <b>0%</b>！请分析下面 3 条规则为什么会出现「死代码」，独立调顺并上场验证。",
    rules: [
      { id: "c2_storm", condition: { type: "in_storm" }, action: { type: "move_center" }, label: "🌊 涨潮来了 → 往中间跑" },
      { id: "c2_aggro", condition: { type: "always" }, action: { type: "attack_nearest" }, label: "🐻 永远执行 → 不管血量硬刚到底！" },
      { id: "c2_flee", condition: { type: "hp_below", value: 55 }, action: { type: "flee_edge" }, label: "💨 体力低于 55% → 绕边开溜保命" }
    ],
    battle: { kind: "zombie_fox", durationSec: 14, biomeIdx: 0, seed: 202602 },
    codeConcept: "死代码 · Unreachable Code",
    codeEn: [
      "- else:                  # ❌ 兜底写太早，下面永远执行不到！",
      "-     charge_attack()",
      "+ elif pet.hp_pct < 55:  # ✅ 具体条件必须写在兜底前面！",
      "+     flee_along_edge()",
      "+ else:",
      "+     charge_attack()"
    ],
    codeZh: [
      "- else:                  # ❌ 兜底写太早，下面永远执行不到！",
      "-     硬刚到底()",
      "+ elif 萌兽体力 < 55:    # ✅ 具体条件必须写在兜底前面！",
      "+     绕边开溜()",
      "+ else:",
      "+     硬刚到底()"
    ],
    takeaway: "把“永远成立”的规则写在上面，下面的代码就变成了永远跑不到的「僵尸代码」！",
  },
  {
    id: 17, chapter: 4, type: "quiz_unlock",
    tag: "第 17 关 · 分支优先级",
    title: "第一行条件永远成立，第三行是 elif 对手体力 < 40。现在对手体力为 10，会执行哪些行？",
    unlockText: "🍗🦊 解锁新积木：【抢烤鸡】+【专追残血】",
    promptCodeEn: [
      "1: if True:                  # 永远成立",
      "2:     eat_berry()",
      "3: elif enemy.hp_pct < 40:   # 现在对手体力 = 10",
      "4:     chase_weak_enemy()"
    ],
    promptCodeZh: [
      "1: if 永远成立:",
      "2:     吃草莓()",
      "3: elif 对手体力 < 40:       # 现在对手体力 = 10",
      "4:     追拍残血()"
    ],
    options: [
      { id: "a", text: "第 1、2 行", ok: true },
      { id: "b", text: "第 3、4 行", ok: false, hint: "程序从第 1 行往下查，第 1 行已经成立了，不会跳过它直接去第 3 行。" },
      { id: "c", text: "第 1 至 4 行", ok: false, hint: "if / elif 是互斥分支，第 1 个分支成立后就会跳过后面的 elif。" }
    ],
    correctExplain: "第 1 行条件永远成立，执行第 2 行后直接跳过后面的 elif，因此只执行第 1、2 行。",
    verifyTask: { kind: "l17_fix_branch" },
    codeConcept: "分支优先级与死代码 · Branch Short-Circuit",
    codeEn: [
      "+ if enemy.hp_pct < 40:   # 具体条件放前面",
      "+     chase_weak_enemy()",
      "+ else:                   # 兜底动作放最后",
      "+     eat_berry()"
    ],
    codeZh: [
      "+ if 对手体力 < 40:       # 具体条件放前面",
      "+     追拍残血()",
      "+ else:                   # 兜底动作放最后",
      "+     吃草莓()"
    ],
    takeaway: "if / elif 命中第一条就会短路跳过后续分支，因此具体条件必须排在兜底之前。"
  },
  {
    id: 18, chapter: 4, type: "order_puzzle",
    tag: "第 18 关 · 4 条规则大排班",
    title: "把这 4 条秘籍排成最合理的优先级顺序！📋",
    mission: "一只动物同时想做 4 件事，请把 <b>躲涨潮</b> 放第 1、<b>残血开溜</b> 放第 2、<b>抢烤鸡</b> 放第 3、<b>吃草莓</b> 放最后！",
    rules: [
      { id: "r4_berry", condition: { type: "orb_near" }, action: { type: "collect_orb" }, label: "🍓 看到草莓 → 干饭长大" },
      { id: "r4_chicken", condition: { type: "super_orb_near" }, action: { type: "collect_super" }, label: "🍗 看到大烤鸡 → 飞奔去抢" },
      { id: "r4_flee", condition: { type: "hp_below", value: 40 }, action: { type: "flee_edge" }, label: "💨 体力低于 40% → 绕边开溜" },
      { id: "r4_storm", condition: { type: "in_storm" }, action: { type: "move_center" }, label: "🌊 涨潮水圈来了 → 赶紧往中间跑" }
    ],
    checkOrder: (rules) => rules[0].id === "r4_storm" && rules[1].id === "r4_flee" && rules[2].id === "r4_chicken" && rules[3].id === "r4_berry",
    battle: { kind: "six_skirmish", durationSec: 15, biomeIdx: 0, seed: 202618 },
    codeConcept: "多分支决策树 · Decision Tree",
    codeEn: [
      "if in_storm:              run_to_center()    # 1. 命最重要",
      "elif pet.hp_pct < 40:     flee_along_edge()  # 2. 残血避险",
      "elif roast_chicken_near:  grab_chicken()     # 3. 抢大餐",
      "elif near_berry:          eat_berry()        # 4. 平时发育"
    ],
    codeZh: [
      "if 在涨潮圈外:            往中间跑()         # 1. 命最重要",
      "elif 萌兽体力 < 40:       绕边开溜()         # 2. 残血避险",
      "elif 附近有烤鸡:          飞奔抢烤鸡()       # 3. 抢大餐",
      "elif 附近有草莓:          吃草莓长大()       # 4. 平时发育"
    ],
    takeaway: "这就是职业游戏 AI 里最经典的「行为树优先级」：生存 > 逃生 > 高价值目标 > 日常发育！"
  },
  {
    id: 19, chapter: 4, type: "type_strategy",
    tag: "第 19 关 · 亲手写补刀秘籍",
    title: "自己打字写一套「抢烤鸡 + 专追残血」秘籍！✍️",
    mission: "要求：① 写上<b>抢烤鸡</b>；② 写上<b>专追体力低于具体百分比（如 50%）的残血</b>，不能用模糊词！",
    placeholder: "例如：涨潮往中间跑，看到烤鸡优先抢，专挑体力不到 50% 的追着拍",
    hintText: "提示：一定要给残血写上具体百分数（比如 50%），不然本地解析器会套用默认预设 10% 哦！",
    validate: (comp) => {
      if (comp.guesses.length > 0) return `发现模糊词！${comp.guesses[0].guessText} 请写上具体百分数（如 50%）！`;
      const hasChick = comp.rules.some(r => r.condition.type === "super_orb_near");
      const hasWeak = comp.rules.some(r => r.condition.type === "weak_enemy_near");
      if (!hasChick) return "别忘了加上「看到烤鸡优先抢」哦！";
      if (!hasWeak) return "别忘了加上「专挑体力不到 50% 的追着拍」哦！";
      return null;
    },
    battle: { kind: "finish_weak_trial", durationSec: 16, biomeIdx: 0, seed: 202619 },
    codeConcept: "目标筛选 · Target Filtering",
    codeEn: [
      "elif roast_chicken_near:  grab_chicken()",
      "elif enemy.hp_pct < 50:   chase_weak_enemy()  # 精准收割！"
    ],
    codeZh: [
      "elif 附近有烤鸡:          飞奔抢烤鸡()",
      "elif 对手体力 < 50:       追拍残血()          # 精准收割！"
    ],
    takeaway: "你的自然语言已经能同时指挥「抢高价值资源」和「精准筛选残血目标」了！"
  },
  {
    id: 20, chapter: 4, type: "battle_boss", isBoss: true,
    tag: "第 20 关 · 第 4 章 Boss",
    title: "🏆 6 兽小混战：打进前 3 名拿 Debug 徽章！🐛",
    unlockText: "🏅 获得【Debug 侦探】章节徽章！",
    mission: "带着你排错完成的完整秘籍（躲涨潮 + 残血开溜 + 吃草莓发育 + 抢烤鸡/追残血），在 6 兽小混战中存活并打进 <b>前 3 名</b>！",
    defaultStrategy: PRESETS.reaper,
    showSkillPicker: true,
    battle: { kind: "six_top3", durationSec: 20, biomeIdx: 0, seed: 202620 },
    codeConcept: "完整排错闭环 · Debug Loop",
    codeEn: [
      "# 排错四步法：观察现象 -> 定位代码 -> 改 1 处 -> 重跑验证",
      "def debug_loop(): observe() -> fix() -> test()"
    ],
    codeZh: [
      "# 排错四步法：观察现象 -> 定位代码 -> 改 1 处 -> 重跑验证",
      "def 排错闭环(): 观察死因() -> 改1处() -> 重跑验证()"
    ],
    takeaway: "恭喜通关第 4 章！你已经掌握了程序员最值钱的本领：定位死代码和优先级排错！"
  },

  // ======================= CHAPTER 5: 战术流派工坊 (L21-L25) =======================
  {
    id: 21, chapter: 5, type: "quiz_unlock",
    tag: "第 21 关 · 策略与约束",
    title: "小狐狸更快且射程更远，当前棕熊在狐狸射程内、狐狸在棕熊射程外。想持续命中且少挨打，该选哪种？",
    unlockText: "🎯 解锁新积木：【边退边丢球放风筝】",
    promptCodeEn: [
      "# 空旷场地：狐狸速度 > 棕熊速度，狐狸射程 > 棕熊射程",
      "# 当前位置：熊在狐狸射程内，狐狸在熊射程外"
    ],
    promptCodeZh: [
      "# 空旷场地：狐狸跑得更快，射程也更远",
      "# 当前位置：棕熊在狐狸射程内，狐狸在棕熊射程外"
    ],
    options: [
      { id: "a", text: "靠近对手再攻击", ok: false, hint: "主动靠近会走进棕熊的近战射程，反而白白挨打。" },
      { id: "b", text: "留在原地连续攻击", ok: false, hint: "留在原地不动，棕熊走近两步就能进入它的攻击范围。" },
      { id: "c", text: "保持距离边退边打", ok: true }
    ],
    correctExplain: "利用移速与射程差边退边打，才能持续保持「打得到对手、对手打不到我」的安全区间。",
    verifyTask: { kind: "l21_range_line" },
    codeConcept: "距离保持算法 · Kiting",
    codeEn: [
      "if enemy_dist < safe_range:",
      "    move_away(enemy)   # 太近就后退",
      "shoot(enemy)           # 同时不断丢球消耗！"
    ],
    codeZh: [
      "if 对手距离 < 安全距离:",
      "    往后拉开(对手)     # 太近就后退",
      "丢球攻击(对手)         # 同时不断消耗！"
    ],
    takeaway: "这就是游戏 AI 里的「风筝算法」：持续维持自己的射程优势区间。"
  },
  {
    id: 22, chapter: 5, type: "battle_boss",
    tag: "第 22 关 · 风筝实战演练",
    title: "🎯 用小狐狸「放风筝」戏耍慢速壮熊 14 秒！🦊",
    mission: "直接体验刚解锁的【边退边丢球放风筝】！看小狐狸如何拉扯壮熊撑满 <b>14 秒</b>！",
    forceSpecies: "fox",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，遇到对手边退边丢球放风筝",
    battle: { kind: "kite_bear_trial", durationSec: 14, biomeIdx: 0, seed: 202622 },
    codeConcept: "向量拉扯 · Vector Steering",
    codeEn: [
      "# 风筝移动向量 = 远离对手 + 侧身绕圈",
      "vx = -away_x * 0.85 + strafe_x * 0.65"
    ],
    codeZh: [
      "# 风筝移动方向 = 远离对手 + 侧身走位",
      "移动方向 = 向后退(0.85) + 侧身绕圈(0.65)"
    ],
    takeaway: "结合数学里的向量合成（后退 + 侧移），小动物就能走出职业选手一样的走位！"
  },
  {
    id: 23, chapter: 5, type: "quiz_unlock",
    tag: "第 23 关 · 比较运算",
    title: "只有当对方等级严格高于自己时才撤退。下面哪条判断符合要求？（enemy 是对手，pet 是自己）",
    unlockText: "😱 解锁新积木：【遇到比我胖的大佬先躲开】",
    promptCodeEn: [
      "# 要求：对手等级「严格高于」自己时才撤退（同级不撤退）",
      "if ________ :",
      "    return flee_from_enemy()"
    ],
    promptCodeZh: [
      "# 要求：对手等级「严格高于」自己时才撤退（同级不撤退）",
      "if ________ :",
      "    return 先躲远点()"
    ],
    options: [
      { id: "a", text: "enemy.level >= pet.level", ok: false, hint: ">= 包含等于，双方同级时也会触发撤退，不符合「严格高于」。" },
      { id: "b", text: "enemy.level > pet.level", ok: true },
      { id: "c", text: "enemy.level < pet.level", ok: false, hint: "< 表示对手等级比自己低，逻辑写反了。" }
    ],
    correctExplain: "严格高于对应 >，同级时不满足条件、不会误撤退。",
    verifyTask: { kind: "l23_level_input" },
    codeConcept: "比较运算边界 · Strict Comparison (>)",
    codeEn: [
      "if enemy.level > pet.level:",
      "    return flee_from_enemy()  # 严格更强才避战！"
    ],
    codeZh: [
      "if 对手等级 > 我的等级:",
      "    return 先躲远点()         # 严格更强才避战！"
    ],
    takeaway: "写比较条件时必须分清 > 和 >=，一字之差会直接改变边界行为。"
  },
  {
    id: 24, chapter: 5, type: "code_edit",
    tag: "第 24 关 · 双参数自主调优！",
    title: "💻 独立调优两个参数：逃跑血线 + 残血追击线",
    mission: "请自主设定 <b>FLEE_HP（逃跑线）</b> 与 <b>CHASE_HP（追击线）</b>（支持 5~95 任意测试，不设预设区间），用真实 6 兽混战检验你能否打进前 3 名！",
    codeTemplate: [
      { text: "# 自由调优逃跑线与追击线，思考两者如何相互制约！", comment: true },
      { parts: ["FLEE_HP  = ", { kind: "number", id: "flee", init: 85, min: 5, max: 95 }, "   # 自己低于多少%就撤退"] },
      { parts: ["CHASE_HP = ", { kind: "number", id: "chase", init: 10, min: 5, max: 95 }, "   # 对手低于多少%就追击"] },
      { text: "if in_storm:                  return run_to_center()" },
      { text: "elif pet.hp_pct < FLEE_HP:    return flee_along_edge()" },
      { text: "elif roast_chicken_near:      return grab_chicken()" },
      { text: "elif enemy.hp_pct < CHASE_HP: return chase_weak_enemy()" },
      { text: "elif near_berry:              return eat_berry()" }
    ],
    validateEdit: (vals) => {
      const f = parseInt(vals.flee, 10), c = parseInt(vals.chase, 10);
      if (isNaN(f) || f < 5 || f > 95) return "FLEE_HP 请输入 5~95 之间的数字！";
      if (isNaN(c) || c < 5 || c > 95) return "CHASE_HP 请输入 5~95 之间的数字！";
      return null;
    },
    buildRulesFromEdit: (vals) => compileChineseStrategy(`涨潮往中间跑，体力不到 ${vals.flee}% 绕边开溜，看到烤鸡优先抢，专挑体力不到 ${vals.chase}% 的追着拍，平时吃草莓长大`).rules,
    battle: { kind: "six_top3", durationSec: 18, biomeIdx: 0, seed: 202624 },
    codeConcept: "多参数权衡 · Trade-off",
    buildCodeCard: (vals) => ({
      concept: "多参数权衡 · Trade-off",
      codeEn: [
        "- FLEE_HP = 85,  CHASE_HP = 10   # 初始：过早逃跑且几乎不追击",
        `+ FLEE_HP = ${vals.flee},  CHASE_HP = ${vals.chase}   # 你亲自调出的实战参数！`
      ],
      codeZh: [
        "- 逃跑线 = 85,   追击线 = 10     # 初始：过早逃跑且几乎不追击",
        `+ 逃跑线 = ${vals.flee},   追击线 = ${vals.chase}     # 你亲自调出的实战参数！`
      ],
      takeaway: "没有标准答案！不同动物在进攻（CHASE_HP）与生存（FLEE_HP）之间的最优平衡点各不相同。"
    })
  },
  {
    id: 25, chapter: 5, type: "battle_boss", isBoss: true,
    tag: "第 25 关 · 第 5 章 Boss",
    title: "🏆 宿命单挑：现在的你 1v1 对决第 1 关的呆呆兽！⚔️",
    unlockText: "🏅 获得【算法策略师】章节徽章！",
    mission: "左边是学完 5 章本领的你，右边是第 1 关刚出生时的空脑壳旧自己——带上主动进攻/放风筝招式，1v1 见证代码进化的碾压级力量！",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，体力不到 35% 就绕边开溜，看到烤鸡优先抢，遇到对手边退边丢球放风筝，平时吃草莓长大",
    showSkillPicker: true,
    battle: { kind: "duel_v0", durationSec: 30, biomeIdx: 0, seed: 202625 },
    codeConcept: "版本迭代 · Iterative Evolution",
    codeEn: [
      "# v0（第 1 关）：1 行空转代码",
      "# v5（第 25 关）：保命 + 量化 + 绝招守卫 + 残血收割！"
    ],
    codeZh: [
      "# v0（第 1 关）：1 行原地发呆",
      "# v5（第 25 关）：保命 + 量化 + 绝招守卫 + 残血收割！"
    ],
    takeaway: "恭喜通关第 5 章！同样一只动物，靠不断迭代逻辑，战斗力翻了十倍！"
  },

  // ======================= CHAPTER 6: 达尔文生态大冒险 (L26-L30) =======================
  {
    id: 26, chapter: 6, type: "battle_boss",
    tag: "第 26 关 · 🌋 甜甜火山岛试炼",
    title: "生态突变 ①：火山岛烤鸡全在中心，伤害 +20%！🌋",
    mission: "火山岛外圈几乎没零食，涨潮更猛、拍人更痛！调好你的秘籍，在火山岛 6 兽混战中存活并打进 <b>前 3 名</b>！",
    defaultStrategy: "涨潮大圈来了赶紧往中间跑，体力不到 40% 就绕边开溜，看到烤鸡优先抢，平时吃草莓长大",
    showSkillPicker: true,
    biomePreviewDiff: [0, 1],
    battle: { kind: "six_top3", durationSec: 16, biomeIdx: 1, seed: 202626 },
    codeConcept: "环境配置 · Biome Config",
    codeEn: [
      "# 阳光草坪 -> 甜甜火山岛",
      "- ATTACK_POWER = 1.0,  CENTER_FOOD = 35%",
      "+ ATTACK_POWER = 1.2,  CENTER_FOOD = 85%"
    ],
    codeZh: [
      "# 阳光草坪 -> 甜甜火山岛",
      "- 伤害倍率 = 1.0,  中心烤鸡 = 35%",
      "+ 伤害倍率 = 1.2,  中心烤鸡 = 85%"
    ],
    takeaway: "规则没变，但环境配置改了 2 个数字，原本在草坪苟边的策略就吃不到食物了！"
  },
  {
    id: 27, chapter: 6, type: "quiz_unlock",
    tag: "第 27 关 · 控制变量",
    title: "雪原同时降低移速、提高草莓回血量。若想单独验证「提高回血量」是否有益，哪组对照最合适？",
    unlockText: "❄️ 解锁【雪原控制变量】心得！",
    promptCodeEn: [
      "# 两组保持相同角色、策略、地图布局与相同随机种子",
      "SNOW_SPEED = 0.78   # 移速降低",
      "SNOW_HEAL  = 1.85   # 草莓回血提高"
    ],
    promptCodeZh: [
      "# 两组保持相同角色、策略、地图布局与相同随机种子",
      "雪原移速 = 0.78     # 移速降低",
      "雪原回血 = 1.85     # 草莓回血提高"
    ],
    options: [
      { id: "a", text: "固定移速，只改回血", ok: true },
      { id: "b", text: "固定回血，只改移速", ok: false, hint: "我们要验证的是「回血量」的影响，如果固定回血、只改移速，测出来的是移速的影响。" },
      { id: "c", text: "改变移速，也改回血", ok: false, hint: "两个变量同时改变，结果变好或变差都分不清是谁造成的。" }
    ],
    correctExplain: "控制变量法要求只改变准备研究的自变量（回血），其余条件（含移速）保持一致。",
    verifyTask: { kind: "l27_control_var" },
    codeConcept: "控制变量法 · Controlled Variable",
    codeEn: [
      "group_A = { speed: 0.78, heal: 1.15 }",
      "group_B = { speed: 0.78, heal: 1.85 }  # 只改回血"
    ],
    codeZh: [
      "实验甲 = { 移速: 0.78, 回血: 1.15 }",
      "实验乙 = { 移速: 0.78, 回血: 1.85 }    # 只改回血"
    ],
    takeaway: "想单独验证一个环境因素的作用，必须固定其他所有因素，只改变这一个变量。"
  },
  {
    id: 28, chapter: 6, type: "code_edit",
    tag: "第 28 关 · 🌙 蘑菇林迷雾调参！",
    title: "💻 信息受限决策：视野缩减 36% 时如何调整安全余量？",
    mission: "萤火蘑菇林起大雾（<code>VISION = 0.64</code>），容易遭遇近距离突袭！请自主设定 <b>SAFE_HP</b>（5~95 任意尝试），实战撑过 <b>15 秒</b>（或进前 3）！",
    codeTemplate: [
      { text: "# 🌙 萤火蘑菇林：VISION = 0.64 (传感器视野缩短，危险发现更晚)", comment: true },
      { parts: ["SAFE_HP = ", { kind: "number", id: "hp", init: 15, min: 5, max: 95 }, "   # 信息受限时，你认为安全血线该设多少？"] },
      { text: "if in_storm:               return run_to_center()" },
      { text: "elif pet.hp_pct < SAFE_HP: return flee_along_edge()" },
      { text: "elif strong_enemy_near:    return flee_from_enemy()" },
      { text: "elif near_berry:           return eat_berry()" }
    ],
    validateEdit: (vals) => {
      const hp = parseInt(vals.hp, 10);
      if (isNaN(hp) || hp < 5 || hp > 95) return "请输入 5~95 之间的数字进行测试！";
      return null;
    },
    buildRulesFromEdit: (vals) => compileChineseStrategy(`涨潮往中间跑，体力不到 ${vals.hp}% 绕边开溜，遇到大佬先躲开，平时吃草莓长大`).rules,
    battle: { kind: "six_top3", durationSec: 15, biomeIdx: 3, seed: 202628 },
    codeConcept: "信息受限决策 · Partial Observability",
    buildCodeCard: (vals) => ({
      concept: "信息受限决策 · Partial Observability",
      codeEn: [
        "# 感知受限（起雾）时，决策必须留出合适的安全余量",
        `+ SAFE_HP = ${vals.hp || 50}   # 你在迷雾环境实测验证的参数`
      ],
      codeZh: [
        "# 感知受限（起雾）时，决策必须留出合适的安全余量",
        `+ 安全血线 = ${vals.hp || 50}  # 你在迷雾环境实测验证的参数`
      ],
      takeaway: "自动驾驶在雨雾天气会主动提高安全余量——在信息不完全时调整阈值，是鲁棒决策的核心原则。"
    })
  },
  {
    id: 29, chapter: 6, type: "quiz_unlock",
    tag: "第 29 关 · 跨环境测试",
    title: "把「稳」定义为：三张地图中最低的平均存活时间最高（同局数、同时长上限）。哪套策略最稳？",
    unlockText: "🏆 正式解锁：【全班大乱斗 + AI 策略实验室】！",
    quizTable: {
      headers: ["策略", "草坪 (秒)", "雪原 (秒)", "第三张地图 (秒)"],
      rows: [
        { name: "甲", vals: [55, 22, 38], minIdx: 1, minVal: 22 },
        { name: "乙", vals: [45, 44, 29], minIdx: 2, minVal: 29 },
        { name: "丙", vals: [36, 35, 34], minIdx: 2, minVal: 34 }
      ]
    },
    options: [
      { id: "a", text: "甲策略", ok: false, hint: "甲在草坪最高（55 秒），但在雪原掉到 22 秒，是三套里最低的短板。" },
      { id: "b", text: "乙策略", ok: false, hint: "乙在第三张地图最低为 29 秒，比丙的最低值 34 秒更低。" },
      { id: "c", text: "丙策略", ok: true }
    ],
    correctExplain: "三套策略的最低值分别是 22、29、34 秒；丙的短板最高（34 秒），跨环境最稳。",
    verifyTask: { kind: "l29_maximin" },
    codeConcept: "跨环境鲁棒性 · Worst-Case Robustness",
    codeEn: [
      "# 跨环境稳健性（Maximin）：最大化最差环境的保底表现",
      "best = max(strategies, key=lambda s: min(s.scores))"
    ],
    codeZh: [
      "# 跨环境稳健性：先找每套策略的最差保底，再挑保底最高的",
      "最稳策略 = max(各策略, 按 最低存活时间 排序)"
    ],
    takeaway: "评价跨环境算法要先明确目标：追求单图最高选甲，追求跨图保底最稳选丙。"
  },
  {
    id: 30, chapter: 6, type: "battle_boss", isBoss: true,
    tag: "第 30 关 · 🎓 科学营毕业总考！",
    title: "🎓 终极 10 兽精英赛：用你编写的有效策略通关毕业！🏆",
    unlockText: "🎓 毕业大满贯！解锁【自由工坊 + 全班大乱斗 + 策略实验室 + 种群演化】！",
    mission: "请用你亲手设计的<b>完整多规则策略</b>（躲涨潮 + 残血撤退 + 吃草莓发育 + 进攻/收割）在 10 兽精英赛中存活并打进 <b>前 4 名</b>；结算时系统还将自动冻结这套策略去「🌋 甜甜火山岛」做一次跨环境迁移复测！",
    defaultStrategy: PRESETS.reaper,
    showSkillPicker: true,
    battle: { kind: "ten_grad_exam", durationSec: 25, biomeIdx: 0, seed: 202630 },
    codeConcept: "毕业 · 成为 AI 智能体架构师",
    codeEn: [
      "# 🎓 恭喜通完 30 关！你已亲手掌握：",
      "# if/elif 优先级 · 阈值量化 · and 守卫 · Debug · 生态适应",
      "enter_arena(players=30, mode='DARWIN_ROYALE')"
    ],
    codeZh: [
      "# 🎓 恭喜通完 30 关！你已掌握全部核心工程思维：",
      "# 优先级 · 阈值量化 · 逻辑守卫 · 抓Bug · 环境适应",
      "进入终极战场(全班人数=30, 模式='达尔文大乱斗')"
    ],
    takeaway: "太厉害了！现在去「自由驯兽工坊」和「30 兽派对大乱斗」冲击全场冠军吧！"
  }
];
