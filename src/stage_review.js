// =========================================================================
// STAGE KNOWLEDGE SUMMARY (ANIMATED CONCEPT CARDS) + PROGRESSIVE 3-TIER QUIZ
// Triggered after every Chapter Boss (L5, L10, L15, L20, L25, L30)!
// =========================================================================

const STAGE_REVIEWS = {
  1: {
    chapter: 1,
    badge: "🏅 顺序工程师",
    title: "阶段一总结 · 程序执行顺序与条件分支",
    keywords: ["顺序执行", "if / elif / else", "短路截断", "规则优先级"],
    summary: "电脑像一条笔直的单行道：每次决策都严格【从上往下】检查每一条 if/elif。只要命中第 1 条成立的规则，就会立刻 return 执行并跳出，排在后面的规则哪怕同时成立也不会执行！",
    animType: "flow_priority",
    questions: [
      {
        tier: "★ 基础 · 预测动作",
        prompt: "假设小动物现在【在安全圈内】、【体力 80%】、【附近有草莓也有敌人】，执行下面代码会做什么？",
        code: "if in_storm:        return run_to_center()\nelif near_berry:    return eat_berry()\nelif enemy_near:    return attack_enemy()",
        options: [
          { text: "往中间跑（run_to_center）", ok: false, hint: "题目说了现在在安全圈内，所以 in_storm 是 False，会继续往下查！" },
          { text: "先吃草莓（eat_berry）", ok: true },
          { text: "同时吃草莓并攻击敌人", ok: false, hint: "if / elif 一旦命中第 1 个 True 就会立刻 return，一回合只能执行一条分支！" }
        ],
        explain: "因为 near_berry 排在 enemy_near 前面且为 True，程序命中后直接 return，这就是条件分支的「短路机制」。",
        steps: [
          "① 逐项代入条件：in_storm=False（安全圈内）、near_berry=True、enemy_near=True。",
          "② 按从上往下顺序查：第 1 行 False 跳过，第 2 行 near_berry 命中 True。",
          "③ 遇到 return 立刻结束本回合决策，第 3 行不会再执行，排除「同时执行」误区。"
        ]
      },
      {
        tier: "★★ 进阶 · 调整优先级",
        prompt: "大橘猫在【涨潮圈外】且眼前正好有【超级烤鸡】，但它宁愿被淹晕也要去捡烤鸡。下面哪种改法能彻底修好？",
        code: "# 当前 Bug 代码：\nif near_chicken:    return grab_chicken()\nelif in_storm:      return run_to_center()",
        options: [
          { text: "把 in_storm 移到第 1 条", ok: true },
          { text: "把 elif in_storm 改成 else", ok: false, hint: "改成 else 后，只要 near_chicken 还排在上面，看到烤鸡照样不会进 else！" },
          { text: "在最下面再加一行 in_storm", ok: false, hint: "排在下面的分支永远抢不过上面已经成立的 if 哦！" }
        ],
        explain: "保命规则的优先级必须高于资源收集规则，否则高价值食物会截断生存逻辑。",
        steps: [
          "① 定位冲突场景：near_chicken 和 in_storm 同时为 True。",
          "② 谁排第 1 行谁胜出：当前烤鸡在第 1 行，所以永远先抢烤鸡。",
          "③ 唯一根治法是调换顺序把 in_storm 放到最顶层，而不是改成 else 或在底部重复添加。"
        ]
      },
      {
        tier: "★★★ 挑战 · 定位隐藏截断",
        prompt: "某同学把规则顺序改成了下面这样，结果无论血量多低，小动物都从不逃跑。真正的原因是？",
        code: "1. if True:             return roam_around()\n2. elif hp_pct < 35:    return flee_edge()\n3. elif near_berry:     return eat_berry()",
        options: [
          { text: "第 2 条血量 35% 阈值设太低", ok: false, hint: "就算改成 99%，程序根本走不到第 2 行！" },
          { text: "第 1 条恒真截断了后续分支", ok: true },
          { text: "第 2 条逃跑必须放最后一行", ok: false, hint: "问题出在第 1 条无条件拦截了一切，而不是第 2、3 条的相对顺序。" }
        ],
        explain: "兜底条件（if True / else）必须永远放在最后，否则它会像一堵墙把后面的所有逻辑彻底遮死！",
        steps: [
          "① 审视第 1 行条件表达式：True 是恒真常量，任何时刻都成立。",
          "② 因为第 1 行每次都命中并 return，控制流永远不会进入第 2、3 行。",
          "③ 引出工程概念「死代码 / Dead Code」，强调兜底分支必须置于末尾。"
        ]
      }
    ]
  },

  2: {
    chapter: 2,
    badge: "🏅 量化工程师",
    title: "阶段二总结 · 变量、比较运算与主循环",
    keywords: ["变量赋值 =", "比较运算 < / >=", "边界值", "60Hz 游戏循环"],
    summary: "电脑听不懂「危险」「残血」这类模糊词，必须用【变量】存下具体数字，再用【比较运算符】做精准判断。游戏引擎每秒会循环调用 think() 几十次，实时重新扫描环境并决策！",
    animType: "loop_threshold",
    questions: [
      {
        tier: "★ 基础 · 边界判断",
        prompt: "代码写着 DANGER_HP = 35，条件是 if pet.hp_pct < DANGER_HP: flee()。当小动物体力【恰好等于 35%】时，它会逃跑吗？",
        code: "DANGER_HP = 35\nif pet.hp_pct < DANGER_HP:\n    return flee_along_edge()\nelse:\n    return eat_berry()",
        options: [
          { text: "触发逃跑，直接绕边溜", ok: false, hint: "注意符号是严格小于 < ，不是小于等于 <= ！35 < 35 是 False。" },
          { text: "不会逃跑，转去吃草莓", ok: true },
          { text: "比较出错，程序会卡死", ok: false, hint: "35 < 35 是合法的比较运算，结果会明确返回 False。" }
        ],
        explain: "编程中 < 和 <= 在边界点（正好 35%）结果完全相反，边界测试是工程师排查 Bug 的必修课！",
        steps: [
          "① 代入变量：DANGER_HP = 35，pet.hp_pct = 35。",
          "② 计算比较表达式：严格小于 35 < 35 的布尔结果为 False。",
          "③ 分支落入 else，执行 eat_berry()；顺带对比 <= 35 的差异。"
        ]
      },
      {
        tier: "★★ 进阶 · 循环计算",
        prompt: "假设小动物的思考函数每 0.2 秒循环执行一次。在一场 12 秒的对局里，它一共重新扫描环境并决策了多少次？",
        code: "# 每 0.2 秒触发 1 次决策循环\nwhile match_running:\n    think(pet)   # 扫描环境 -> 决策\n    wait(0.2)",
        options: [
          { text: "12 次", ok: false, hint: "每秒就能执行 1 / 0.2 = 5 次哦，12 秒可不止 12 次！" },
          { text: "24 次", ok: false, hint: "再算一下：12 ÷ 0.2 = ?" },
          { text: "60 次", ok: true }
        ],
        explain: "12 ÷ 0.2 = 60 次！正是靠高速循环（游戏里通常每秒 60 次），智能体才能对瞬息万变的战场做出连续反应。",
        steps: [
          "① 先算频率：每 0.2 秒 1 次，即每秒 1 ÷ 0.2 = 5 次（5 Hz）。",
          "② 再乘总时长：5 次/秒 × 12 秒 = 60 次。",
          "③ 联系课堂引擎：本项目实际以 60 Hz（每帧 1/60 秒）执行感知-决策循环。"
        ]
      },
      {
        tier: "★★★ 挑战 · 量化权衡推演",
        prompt: "在第 8 关的 3 次对照实验中：设逃跑线 92% 吃到 14 颗食物，设 45% 吃到 34 颗食物且同样活满 22 秒。造成巨大差异的根本原因是？",
        code: "Trial A: DANGER_HP = 92  -> 存活 22s, 食物 14\nTrial B: DANGER_HP = 45  -> 存活 22s, 食物 34",
        options: [
          { text: "92% 过高导致频繁逃跑，挤占觅食时间", ok: true },
          { text: "92% 配置使初始地图刷出的草莓变少", ok: false, hint: "我们锁定了同一个随机种子 MAP_SEED，两场起始地图布局完全一致（后续补给才会随采集动态补充）！" },
          { text: "92% 会让角色在场上的移动速度变慢", ok: false, hint: "阈值只决定分支切换，不会改变角色移动速度！" }
        ],
        explain: "阈值太高会错失发育机会（机会成本），太低会增加死亡风险——好参数是在生存与资源收益之间找到平衡点！",
        steps: [
          "① 先排除起始条件干扰：锁定同一种子后两场起始地图与对手完全一致（后续补给会受场上剩余食物数量动态影响）。",
          "② 分析时间分配：92% 导致几乎全程满足 hp < 92，程序反复 return flee，无法进入下方的吃草莓分支。",
          "③ 总结 Trade-off：不是越小越好，0% 会丧失保命能力，要在安全与发育间权衡。"
        ]
      }
    ]
  },

  3: {
    chapter: 3,
    badge: "🏅 逻辑大师",
    title: "阶段三总结 · 布尔逻辑与默认动作",
    keywords: ["and 并且", "or 或者", "not 取反", "物理约束守卫"],
    summary: "用布尔逻辑可以把多个简单条件组合成精准守卫：and 像双钥匙保险箱（全 True 才成立），or 像双通道任意门（有 1 个 True 就成立），not 则把真假彻底反转！",
    animType: "bool_gates",
    questions: [
      {
        tier: "★ 基础 · 真值表判断",
        prompt: "当前 skill_ready = True，enemy_dist = 420（大巴掌射程只有 260）。下面两行代码分别会返回 True 还是 False？",
        code: "A: skill_ready and enemy_dist < 260\nB: skill_ready or  enemy_dist < 260",
        options: [
          { text: "A 为 True，B 为 False", ok: false, hint: "enemy_dist < 260 是 420 < 260，为 False。True and False 是 False！" },
          { text: "A 为 False，B 为 True", ok: true },
          { text: "A 和 B 都是 False", ok: false, hint: "B 用的是 or，只要左边 skill_ready 为 True，整体就是 True！" }
        ],
        explain: "True and False = False（阻止空放），True or False = True（照样空放！）。这就是第 14 关为什么写错 or 会挥空巴掌。",
        steps: [
          "① 分别算左右两边：左 skill_ready = True；右 420 < 260 = False。",
          "② 查真值表：True and False = False；True or False = True。",
          "③ 对应实战：用 and 才能把技能锁在有效物理射程内。"
        ]
      },
      {
        tier: "★★ 进阶 · 复合布尔推演",
        prompt: "已知 pet.level = 3，strong_enemy_near = False，hp_pct = 55。下面这条复合条件是否成立？",
        code: "if pet.level >= 3 and (not strong_enemy_near) and hp_pct > 50:\n    return charge_attack()",
        options: [
          { text: "成立（True），会发起强攻", ok: true },
          { text: "不成立，强敌项为 False", ok: false, hint: "注意前面有 not！not False 反转之后变成了 True！" },
          { text: "不成立，血量未超过阈值", ok: false, hint: "仔细看代码：条件是 hp_pct > 50，55 > 50 是成立的哦！" }
        ],
        explain: "三项分别求值为 True、not False (= True)、True，用 and 连接后整体为 True！",
        steps: [
          "① 拆成 3 个原子条件：3 >= 3 (True)、strong_enemy_near (False)、55 > 50 (True)。",
          "② 处理括号内一元运算 not：not False 翻转为 True。",
          "③ 合并：True and True and True = True，因此执行 charge_attack()。"
        ]
      },
      {
        tier: "★★★ 挑战 · 构造反例",
        prompt: "一位同学为大橘猫的回血绝招写了如下条件，但在实战中却经常【满血乱放】。请问是哪个输入组合触发了这个漏洞？",
        code: "if skill_ready and (hp_pct < 65 or enemy_near):\n    eat_dried_fish()   # 回复 28% 体力",
        options: [
          { text: "hp_pct = 40，且附近没敌人", ok: false, hint: "血量 40% 时回血很赚，不是满血乱放哦！" },
          { text: "hp_pct = 100，且附近有敌人", ok: true },
          { text: "hp_pct = 100，且技能冷却中", ok: false, hint: "技能在冷却时 skill_ready 为 False，根本不会触发。" }
        ],
        explain: "括号里用了 or：只要 enemy_near 为 True，即使满血 100% 也会触发回血白白浪费冷却！写复合条件时一定要验证极端反例。",
        steps: [
          "① 要触发「满血乱放」，需要 hp_pct = 100 但整个 if 仍为 True。",
          "② 此时 hp_pct < 65 为 False；由于括号里是 or，只需另一侧 enemy_near = True 即可让括号整体为 True。",
          "③ 教学生「构造反例法」：看到 or 立刻问自己“如果左边为假、右边为真会出什么怪事？”。"
        ]
      }
    ]
  },

  4: {
    chapter: 4,
    badge: "🏅 Debug 侦探",
    title: "阶段四总结 · 组合条件、成本收益与调试",
    keywords: ["死代码排查", "单步追踪 Trace", "成本收益分析", "回归测试"],
    summary: "优秀程序员 70% 的时间都在 Debug！通过观察规则执行日志（哪条 ✅ 执行、哪条 ⚠️ 被截断、哪条 ⬜ 未成立），配合成本收益计算，就能迅速把混乱的策略变成精密机器。",
    animType: "debug_trace",
    questions: [
      {
        tier: "★ 基础 · 风险与收益比较",
        prompt: "小动物当前体力 50%，吃 1 颗烤鸡可直接回复 +44 体力并增加经验；去硬刚满血棕熊则大概率掉大量血甚至淘汰。若目标是「降低短期淘汰风险」，哪个选择更稳妥？",
        code: "方案A（抢烤鸡）：体力 +44，经验 +28，几乎无掉血风险\n方案B（硬刚满血熊）：大概率掉血 -60，淘汰风险高",
        options: [
          { text: "方案 A（抢烤鸡），收益稳定风险低", ok: true },
          { text: "方案 B（硬刚熊），打架收益更稳妥", ok: false, hint: "目标是降低短期淘汰风险，掉 60 血很可能直接出局，远不如先吃烤鸡发育！" },
          { text: "两者风险与收益相当，可以任选其一", ok: false, hint: "一个稳赚血量和经验，一个面临高额掉血出局风险，差距非常大！" }
        ],
        explain: "把「抢烤鸡」排在普通硬刚前面，是在明确「降风险、稳发育」目标后做出的高优先级排序。",
        steps: [
          "① 明确优化目标：当前目标是「降低短期淘汰风险」，而不是盲目赌击杀。",
          "② 对比两方案后果：方案 A 稳定回血加经验；方案 B 面临高掉血与被反杀风险。",
          "③ 映射到编程：把低风险高回报动作排在更高优先级。"
        ]
      },
      {
        tier: "★★ 进阶 · 调试规则顺序",
        prompt: "当前体力 23%，附近有食物。第 #1 条是「有食物就吃」，第 #2 条是「体力 < 30% 撤退」。只允许交换一次顺序，怎样让它在 23% 时撤退，同时在体力 80% 时仍然吃食物？",
        code: "# 当前规则顺序：\n#1 如果 附近有食物   → 寻找食物\n#2 如果 生命值 < 30% → 撤退开溜",
        options: [
          { text: "保持顺序不变，把 30% 改为 50%", ok: false, hint: "只要 #1「附近有食物」还排在前面，看到食物就会截断 #2，改成 99% 也照样不会撤退！" },
          { text: "把 #2 撤退调到 #1，保留两条规则", ok: true },
          { text: "直接删掉 #1 觅食，只保留 #2 撤退", ok: false, hint: "删掉后体力 80% 时也不会去吃食物了，不符合题目要求哦！" }
        ],
        explain: "调换后：23% 有食物时命中 #1 撤退；80% 有食物时 #1 为 False 落入 #2 吃食物；边界 30% 时 30 < 30 为 False 也会吃食物！",
        steps: [
          "① 定位故障原因：23% 且有食物时两条件同时为 True，#1 排在前面截断了 #2。",
          "② 交换顺序：把保命规则 #2 调到 #1。",
          "③ 回归验证：分别代入「23%+有食物」「80%+有食物」及边界「30%+有食物」验证是否全符合预期。"
        ]
      },
      {
        tier: "★★★ 挑战 · 回归测试思维",
        prompt: "你修好了一个 Bug，想确认这次修改真的让策略变强，而不是「刚好碰上一张简单地图」。最科学的验证做法是？",
        code: "# 修改前：v1 规则（随机种子 #202620 存活 14s）\n# 修改后：v2 规则",
        options: [
          { text: "随便开一局新地图，赢了即说明变强", ok: false, hint: "新地图刷出烤鸡在你脚下也能赢，无法证明是代码修改带来的提升！" },
          { text: "先同种子回归对比，再跑多种子检验", ok: true },
          { text: "对比修改前后代码，行数更多即更强", ok: false, hint: "代码行数多不等于逻辑更优，冗余规则甚至可能互相冲突！" }
        ],
        explain: "先「同种子回归测试」验证 Bug 确实修好，再「多种子批量测试」防止过拟合单张地图——这是软件工程黄金标准！",
        steps: [
          "① 第一步（回归测试）：锁死旧种子 #202620，验证原先翻车的场景是否确实修复。",
          "② 第二步（泛化检验）：防止只针对 #202620 调参过拟合，需在多组新种子批量跑统计。",
          "③ 引导学生体会“单次赢 ≠ 策略强”的工程严谨性。"
        ]
      }
    ]
  },

  5: {
    chapter: 5,
    badge: "🏅 算法策略师",
    title: "阶段五总结 · 状态决策、权衡与高阶策略",
    keywords: ["向量走位", "实力评估", "多目标 Trade-off", "阶段化策略"],
    summary: "高阶智能体会结合【时间阶段、剩余人数、自身等级、相对战力】动态切换打法：前期发育避战、中期精准收割、决赛圈全力冲冠，在不同目标之间做精妙权衡。",
    animType: "tradeoff_balance",
    questions: [
      {
        tier: "★ 基础 · 实力评估公式",
        prompt: "代码规定当 enemy.power > my.power * 1.15 时躲开强敌。若你的战力是 100，下面哪位对手会触发你的「躲避」规则？",
        code: "if enemy.power > my.power * 1.15:\n    return flee_from_enemy()",
        options: [
          { text: "战力 110 的对手", ok: false, hint: "100 * 1.15 = 115，110 还没超过 115 哦！" },
          { text: "战力 115 的对手", ok: false, hint: "又是边界判断！115 > 115 是 False 哦！" },
          { text: "战力 125 的对手", ok: true }
        ],
        explain: "100 × 1.15 = 115，只有严格大于 115（如 125）才会判定为惹不起的强敌。",
        steps: [
          "① 计算阈值：100 × 1.15 = 115。",
          "② 检查符号：严格大于 >，因此 110 和 115 均为 False。",
          "③ 仅 125 > 115 为 True；顺带讲解为何乘 1.15（留出滞回缓冲区，避免实力相近时来回抖动）。"
        ]
      },
      {
        tier: "★★ 进阶 · 多参数冲突分析",
        prompt: "某同学同时把 FLEE_HP 设成 65%（高于一半血就跑），又把 CHASE_HP 设成 80%（敌人掉点血就追），且逃跑排在追击前面。对局中会出现什么现象？",
        code: "elif pet.hp_pct < 65:    return flee_edge()\nelif enemy.hp_pct < 80:  return chase_weak()",
        options: [
          { text: "血量跌破 65% 就中断追击并撤退", ok: true },
          { text: "锁定残血后一直追到淘汰绝不撤退", ok: false, hint: "逃跑排在追击前面，一旦自己血量降到 65% 以下，逃跑就会接管控制权！" },
          { text: "两个条件互相抵消导致角色原地发呆", ok: false, hint: "不会不动，而是刚冲上去挨两下打就触发 65% 逃跑线撤退了！" }
        ],
        explain: "参数不是孤立存在的：过高的逃跑线会打断激进的追击线，导致「敢追但不敢收尾」的策略内耗。",
        steps: [
          "① 模拟对拼过程：初始满血时命中 chase_weak 冲上去交换伤害。",
          "② 自己很快掉血到 64%，立刻命中更高优先级的 pet.hp_pct < 65 转为逃跑。",
          "③ 引导结论：进攻参数和撤退参数必须协同设计，避免相互打架。"
        ]
      },
      {
        tier: "★★★ 挑战 · 阶段化复合策略推演",
        prompt: "观察下面这套高阶积木策略：在【比赛第 15 秒、场上剩 18 人、附近有 2 个敌人、自身满血】时，小动物会执行哪条动作？",
        code: "1. 如果 附近敌人 >= 2 个 → 远离撤退\n2. 如果 开局前 20 秒     → 寻找食物发育\n3. 如果 剩余动物 <= 5 只 → 追击残血",
        options: [
          { text: "寻找食物发育", ok: false, hint: "别忘了先查第 1 条！附近有 2 个敌人已经满足 >= 2 个了！" },
          { text: "远离敌人撤退", ok: true },
          { text: "追击残血对手", ok: false, hint: "场上还剩 18 人，不满足 <= 5 只的条件。" }
        ],
        explain: "虽然处于前 20 秒发育期，但第 1 条「防被多人包夹」优先级更高，避免了前期被集火淘汰——这正是高阶智能体的精细分层！",
        steps: [
          "① 列出全部状态变量：time=15, alive=18, enemies_near=2, hp=100%。",
          "② 逐行核对：第 1 条 2 >= 2 (True)；第 2 条 15 < 20 (True)；第 3 条 18 <= 5 (False)。",
          "③ 两条同时为 True 时取优先级最高的第 1 条 → 远离撤退。"
        ]
      }
    ]
  },

  6: {
    chapter: 6,
    badge: "🏅 科学探究大师",
    title: "阶段六总结 · 算法适应性、对照实验与证据推理",
    keywords: ["控制变量", "统计均值与方差", "跨环境泛化", "自然选择演化"],
    summary: "单场输赢包含大量随机噪声，科学结论必须建立在【控制变量 + 多轮重复实验统计】之上。没有在所有环境通吃的无敌参数——理解环境分布、检验鲁棒性，才是科学家与 AI 工程师的核心思维！",
    animType: "stat_convergence",
    questions: [
      {
        tier: "★ 基础 · 公平测试判断",
        prompt: "为了研究「大橘猫」和「小狐狸」谁更适合火山岛，小明用大橘猫配【苟活策略】跑草坪，用小狐狸配【强攻策略】跑火山岛。这个对比实验公平吗？",
        code: "实验组 A：大橘猫 + 苟活策略 + 阳光草坪\n实验组 B：小狐狸 + 强攻策略 + 甜甜火山岛",
        options: [
          { text: "公平，最终谁名次高就说明谁更适合", ok: false, hint: "这里同时改变了物种、策略、地图 3 个变量，根本分不清是谁起了作用！" },
          { text: "不公平，同时改了物种、策略与场地", ok: true },
          { text: "多跑满 100 场取平均就能消除差异", ok: false, hint: "实验设计本身存在混杂变量，跑再多场也无法剥离物种与场地的各自影响！" }
        ],
        explain: "控制变量是科学实验的底线：每次只改变你想研究的自变量，其余条件严格保持一致。",
        steps: [
          "① 找出研究目标：比较「物种」（自变量）在火山岛上的表现。",
          "② 盘点实验差异：同时改了物种、策略、场地 3 个变量，存在严重混杂。",
          "③ 给出修正方案：固定场地=火山岛、策略一致、随机种子配对，仅替换物种。"
        ]
      },
      {
        tier: "★★ 进阶 · 平均值与稳定性计算",
        prompt: "两位同学在【AI 策略实验室】各跑了 5 场 16 人对局，名次如下。请算出平均排名，并判断哪个结论有数据支持？",
        code: "策略甲（高风险强攻）名次：[1, 16, 2, 16, 15]\n策略乙（稳健运营）  名次：[5,  6, 7,  6,  6]",
        options: [
          { text: "甲均第 10、乙均第 6；稳进前八乙更稳", ok: true },
          { text: "甲均第 6、乙均第 10；甲拿过第一更稳", ok: false, hint: "算一下均值：甲 = (1+16+2+16+15)/5 = 10；乙 = (5+6+7+6+6)/5 = 6！" },
          { text: "甲乙平均排名相同，五场表现没有差异", ok: false, hint: "均值不同（10 vs 6），波动幅度也天差地别！" }
        ],
        explain: "均值看整体期望，波动看风险，且 5 场小样本不能直接外推长期夺冠概率——评价算法既要明确优化目标，也要看样本量！",
        steps: [
          "① 算均值：甲 = (1+16+2+16+15) ÷ 5 = 50 ÷ 5 = 10；乙 = (5+6+7+6+6) ÷ 5 = 30 ÷ 5 = 6。",
          "② 看波动：甲大起大落（2 次前二但 3 次垫底），乙 5 场稳定在第 5~7 名。",
          "③ 强调样本边界：不能只因为甲在 5 场里拿过 1 次第 1，就断定甲长期夺冠率必然更高，需在实验室扩大样本量检验。"
        ]
      },
      {
        tier: "★★★ 挑战 · 过程与结果证据推理",
        prompt: "在第 28 关同一张迷雾地图下，柯基调高逃跑线后，撤退规则被选中的步数从 0 步增加到 171 步，但名次仍为第 4。下列哪项结论有数据支持？",
        code: "Seed #202628（迷雾林 · 柯基）：\n逃跑线 15% -> 撤退执行   0 步，本局第 4 名\n逃跑线 95% -> 撤退执行 171 步，本局第 4 名",
        options: [
          { text: "修改改变了内部执行过程，单局名次未变", ok: true },
          { text: "两次名次都是第 4，说明修改没有任何作用", ok: false, hint: "执行步数从 0 步变成了 171 步！程序内部行为已经明显改变，不能只看名次！" },
          { text: "说明这套参数在所有地图都能稳定拿第 4", ok: false, hint: "这里只有单张地图单次种子的数据，不能过度推断到所有地图！" }
        ],
        explain: "名次没变 ≠ 程序没变！学会区分「内部执行过程」和「外部单次结果」，并在多组新种子上对比两版策略，才是真正的科学实证！",
        steps: [
          "① 看过程指标：撤退从 0 步 → 171 步，直接证明参数修改改变了执行行为（排除 B）。",
          "② 看证据边界：仅 1 个种子下的单次排名，绝不能推广到所有地图（排除 C）。",
          "③ 课堂追问：若想验证哪版平均排名更高，应固定其他设置，在相同一批新种子上跑 10~30 场批量对比！"
        ]
      }
    ]
  }
};

// Interactive mini-animation HTML + lightweight tick updater for each chapter!
let stageAnimTimer = null;
let stageQuizCooldownTimer = null;
function clearStageQuizCooldown() {
  if (stageQuizCooldownTimer) {
    clearInterval(stageQuizCooldownTimer);
    stageQuizCooldownTimer = null;
  }
}

function buildStageAnimationHTML(animType) {
  if (animType === "flow_priority") {
    return `
      <div id="sr-anim-box" style="background:#1e1b2e;color:#f8fafc;border-radius:14px;padding:12px 14px;font-family:var(--mono);font-size:13px;">
        <div style="font-size:12px;color:#a5b4fc;margin-bottom:6px;font-family:inherit;font-weight:800;">🎬 动画演示：程序从上往下逐行扫描（命中即 return 截断！）</div>
        <div id="sr-f1" style="padding:5px 8px;border-radius:8px;transition:all 0.25s;">1. if in_storm:       return run_to_center()  <span class="sr-tag"></span></div>
        <div id="sr-f2" style="padding:5px 8px;border-radius:8px;transition:all 0.25s;">2. elif hp_pct < 35:  return flee_edge()      <span class="sr-tag"></span></div>
        <div id="sr-f3" style="padding:5px 8px;border-radius:8px;transition:all 0.25s;">3. elif near_berry:   return eat_berry()      <span class="sr-tag"></span></div>
      </div>
    `;
  }
  if (animType === "loop_threshold") {
    return `
      <div id="sr-anim-box" style="background:#fffaf1;border:2px solid #ecd9be;border-radius:14px;padding:12px 14px;">
        <div style="font-size:12.5px;color:#7a5a30;font-weight:900;margin-bottom:6px;">🎬 动画演示：主循环持续扫描血量，跨过阈值 35% 瞬间切换分支！</div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="flex:1;height:18px;background:#efe2ce;border-radius:999px;position:relative;overflow:hidden;">
            <div style="position:absolute;left:35%;top:0;bottom:0;width:3px;background:#dc2626;z-index:2;" title="阈值 35%"></div>
            <div id="sr-hp-bar" style="height:100%;width:75%;background:#22c55e;transition:all 0.3s;"></div>
          </div>
          <span id="sr-hp-txt" style="font-family:var(--mono);font-weight:900;font-size:13.5px;min-width:165px;">HP 75% → 🍓 吃草莓</span>
        </div>
      </div>
    `;
  }
  if (animType === "bool_gates") {
    return `
      <div id="sr-anim-box" style="background:#1e1b2e;color:#f8fafc;border-radius:14px;padding:12px 14px;font-size:13px;">
        <div style="font-size:12px;color:#a5b4fc;margin-bottom:6px;font-weight:800;">🎬 动画演示：双条件真值对比（and 全真才亮 vs or 一真就亮）</div>
        <div id="sr-bool-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-family:var(--mono);font-weight:800;"></div>
      </div>
    `;
  }
  if (animType === "debug_trace") {
    return `
      <div id="sr-anim-box" style="background:#fffaf1;border:2px solid #ddd6fe;border-radius:14px;padding:12px 14px;font-size:13px;">
        <div style="font-size:12.5px;color:#6d28d9;font-weight:900;margin-bottom:6px;">🎬 动画演示：单步调试发现「截断 Bug」→ 调序修复对比</div>
        <div id="sr-dbg-row" style="font-weight:800;line-height:1.6;"></div>
      </div>
    `;
  }
  if (animType === "tradeoff_balance") {
    return `
      <div id="sr-anim-box" style="background:#fffaf1;border:2px solid #ecd9be;border-radius:14px;padding:12px 14px;font-size:13px;">
        <div style="font-size:12.5px;color:#7a5a30;font-weight:900;margin-bottom:6px;">🎬 动画演示：多目标权衡（保命生存 ↔ 资源与击杀收益）</div>
        <div id="sr-bal-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-weight:800;"></div>
      </div>
    `;
  }
  return `
    <div id="sr-anim-box" style="background:#fffaf1;border:2px solid #9ce4c8;border-radius:14px;padding:12px 14px;font-size:13px;">
      <div style="font-size:12.5px;color:#15803d;font-weight:900;margin-bottom:6px;">🎬 动画演示：大数定律——实验次数越多，平均成绩越稳定可靠！</div>
      <div id="sr-stat-row" style="font-family:var(--mono);font-weight:900;"></div>
    </div>
  `;
}

function startStageAnimation(animType) {
  clearInterval(stageAnimTimer);
  let frame = 0;
  const tick = () => {
    frame++;
    if (animType === "flow_priority") {
      const f1 = document.getElementById("sr-f1"), f2 = document.getElementById("sr-f2"), f3 = document.getElementById("sr-f3");
      if (!f1) { clearInterval(stageAnimTimer); return; }
      const phase = frame % 3;
      const paint = (el, bg, txt) => { el.style.background = bg; const t = el.querySelector(".sr-tag"); if (t) t.textContent = txt; };
      if (phase === 0) {
        paint(f1, "rgba(248,113,113,0.22)", "⬜ False（跳过）");
        paint(f2, "transparent", ""); paint(f3, "transparent", "");
      } else if (phase === 1) {
        paint(f1, "transparent", "⬜ False");
        paint(f2, "rgba(34,197,94,0.28)", "✅ True → 立刻 return！");
        paint(f3, "transparent", "");
      } else {
        paint(f1, "transparent", "⬜ False");
        paint(f2, "rgba(34,197,94,0.28)", "✅ 已执行");
        paint(f3, "rgba(250,204,21,0.22)", "⏸ 虽为 True 但被截断！");
      }
    } else if (animType === "loop_threshold") {
      const bar = document.getElementById("sr-hp-bar"), txt = document.getElementById("sr-hp-txt");
      if (!bar) { clearInterval(stageAnimTimer); return; }
      const seq = [80, 52, 35, 28, 18, 42];
      const hp = seq[frame % seq.length];
      const flee = hp < 35;
      bar.style.width = `${hp}%`;
      bar.style.background = flee ? "#ef4444" : "#22c55e";
      txt.textContent = `HP ${hp}% (${hp}<35:${flee}) → ${flee ? "💨 开溜!" : "🍓 吃草莓"}`;
    } else if (animType === "bool_gates") {
      const row = document.getElementById("sr-bool-row");
      if (!row) { clearInterval(stageAnimTimer); return; }
      const cases = [
        { a: true, b: false, desc: "冷却好 + 敌人太远(450px)" },
        { a: true, b: true, desc: "冷却好 + 敌人贴近(180px)" },
        { a: false, b: true, desc: "冷却中 + 敌人贴近(180px)" }
      ];
      const c = cases[frame % cases.length];
      row.innerHTML = `
        <span style="color:#fde68a;">状态：${c.desc}</span>
        <span style="padding:3px 9px;border-radius:8px;background:${(c.a && c.b) ? "#166534" : "#7f1d1d"};">and → ${(c.a && c.b) ? "✅ 命中释放" : "❌ 不放"}</span>
        <span style="padding:3px 9px;border-radius:8px;background:${(c.a || c.b) ? "#92400e" : "#374151"};">or → ${(c.a || c.b) ? "⚠️ 触发(可能空放!)" : "❌ 不放"}</span>
      `;
    } else if (animType === "debug_trace") {
      const row = document.getElementById("sr-dbg-row");
      if (!row) { clearInterval(stageAnimTimer); return; }
      if (frame % 2 === 1) {
        row.innerHTML = `<span style="color:#be123c;">❌ 修复前：</span> #1 吃食物(✅执行) → #2 血量<30%逃跑(<span style="color:#b45309;">⚠️被截断！</span>)`;
      } else {
        row.innerHTML = `<span style="color:#15803d;">✅ 修复后：</span> #1 血量<30%逃跑(✅优先保命) → #2 吃食物(安全时发育)`;
      }
    } else if (animType === "tradeoff_balance") {
      const row = document.getElementById("sr-bal-row");
      if (!row) { clearInterval(stageAnimTimer); return; }
      const modes = [
        { name: "过早逃跑 (85%)", surv: "生存中 ⭐⭐⭐", res: "资源低 ⭐" },
        { name: "极限贪吃 (10%)", surv: "易暴毙 ⭐", res: "高波动 ⭐⭐⭐" },
        { name: "动态均衡 (35%)", surv: "高生存 ⭐⭐⭐⭐", res: "稳发育 ⭐⭐⭐⭐" }
      ];
      const m = modes[frame % modes.length];
      row.innerHTML = `
        <div style="background:#e0f2fe;padding:7px 10px;border-radius:10px;color:#0369a1;">当前策略：<b>${m.name}</b></div>
        <div style="background:#fef3c7;padding:7px 10px;border-radius:10px;color:#b45309;">${m.surv} ｜ ${m.res}</div>
      `;
    } else {
      const row = document.getElementById("sr-stat-row");
      if (!row) { clearInterval(stageAnimTimer); return; }
      const samples = [
        "样本 N = 1 次  → 存活 31s（偶然波动大 ⚠️）",
        "样本 N = 10 次 → 平均 54.2s ± 11.4s（初现趋势）",
        "样本 N = 100次 → 平均 58.1s ± 1.8s（统计收敛 ✅）"
      ];
      row.textContent = samples[frame % samples.length];
    }
  };
  tick();
  stageAnimTimer = setInterval(tick, 1700);
}

let activeStageReviewSession = null;
let pausedStageReviewSession = null;

function openStageReviewModal(chapterId, onComplete = null, resumeFrom = null) {
  const rev = STAGE_REVIEWS[chapterId];
  const modal = document.getElementById("stage-review-modal");
  const body = document.getElementById("stage-review-body");
  if (!rev || !modal || !body) {
    if (onComplete) onComplete();
    return;
  }

  let qIdx = resumeFrom ? (resumeFrom.qIdx || 0) : 0;
  let firstTryCorrect = resumeFrom ? (resumeFrom.firstTryCorrect || 0) : 0;
  let hadWrongOnCurrent = resumeFrom ? Boolean(resumeFrom.hadWrongOnCurrent) : false;

  const syncSession = () => {
    activeStageReviewSession = { chapterId, onComplete, qIdx, firstTryCorrect, hadWrongOnCurrent };
  };
  syncSession();

  const closeBtn = document.getElementById("btn-sr-close");
  if (closeBtn) {
    closeBtn.textContent = onComplete ? "⏭ 跳过小结直接继续" : "✕ 返回地图";
  }

  const renderStep = () => {
    syncSession();
    const q = rev.questions[qIdx];
    const isDone = qIdx >= rev.questions.length;

    if (isDone) {
      clearInterval(stageAnimTimer);
      activeStageReviewSession = null;
      pausedStageReviewSession = null;
      state.stageQuizScores = state.stageQuizScores || {};
      state.stageQuizScores[chapterId] = Math.max(state.stageQuizScores[chapterId] || 0, firstTryCorrect);
      saveProgress();
      body.innerHTML = `
        <div style="text-align:center;padding:10px 4px;">
          <div style="font-size:52px;">🎓</div>
          <h3 style="font-size:23px;margin:6px 0;">${rev.badge} · 阶段知识验收通过！</h3>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin:10px 0;">
            ${rev.keywords.map(k => `<span class="concept-chip unlocked">✅ ${k}</span>`).join("")}
          </div>
          <div class="modal-msg good" style="text-align:left;margin:10px 0;">
            你在本阶段 3 道阶梯随堂题（基础 → 进阶 → 挑战）全部答对！首次命中：<b>${firstTryCorrect} / 3 题</b>。<br/>
            <b>核心 takeaway：</b>${rev.summary}
          </div>
          <button class="btn btn-primary btn-xl" id="btn-sr-finish" style="margin-top:8px;">🚀 带着新思维进入下一阶段 →</button>
        </div>
      `;
      document.getElementById("btn-sr-finish").onclick = () => {
        modal.classList.remove("open");
        if (onComplete) onComplete();
      };
      sfx.win();
      return;
    }

    clearStageQuizCooldown();
    const shuffledStageOpts = typeof shuffleQuizOptions === "function"
      ? shuffleQuizOptions(q.options)
      : q.options.map((o, idx) => ({ ...o, _origIdx: idx }));
    let wrongClicksOnCurrent = 0;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="stage-tag">${rev.badge}</span>
        <span style="font-size:13.5px;font-weight:900;color:#6d28d9;">随堂进阶题 ${qIdx + 1} / ${rev.questions.length}（${q.tier}）</span>
      </div>
      <h3 style="font-size:20px;margin:6px 0 4px;">${rev.title}</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        ${rev.keywords.map(k => `<span style="background:#ede9fe;color:#5b21b6;padding:3px 9px;border-radius:999px;font-size:12.5px;font-weight:900;">#${k}</span>`).join("")}
      </div>
      <div style="font-size:13.8px;line-height:1.55;color:#4a3d38;background:#fff;border:1.5px solid #ecd9be;border-radius:12px;padding:9px 12px;margin-bottom:9px;">
        <b>💡 阶段知识点回顾：</b>${rev.summary}
      </div>
      ${buildStageAnimationHTML(rev.animType)}
      <div style="margin-top:12px;padding-top:10px;border-top:2px dashed #ead8bf;">
        <div style="font-size:15px;font-weight:900;color:#2b2122;margin-bottom:7px;">${q.tier}：${q.prompt}</div>
        <pre style="background:#1e1b2e;color:#e2e8f0;padding:10px 12px;border-radius:11px;font-family:var(--mono);font-size:12.8px;overflow-x:auto;margin:0 0 9px;white-space:pre-wrap;">${escapeHtml(q.code)}</pre>
        <div id="sr-fb" style="display:none;margin-bottom:8px;" class="mission-banner"></div>
        <div class="choice-stack" id="sr-opts">
          ${shuffledStageOpts.map((o, i) => `
            <button class="choice-card" data-oi="${i}" style="padding:10px 13px;font-size:14px;">
              <span class="choice-icon">${["A", "B", "C"][i]}</span>
              <span>${escapeHtml(o.text)}</span>
            </button>
          `).join("")}
        </div>
        ${(typeof platformSession !== "undefined" && platformSession.isTeacher) ? (() => {
          const okIdx = shuffledStageOpts.findIndex(o => o.ok);
          const ansLetter = ["A", "B", "C"][okIdx] || "";
          const ansText = shuffledStageOpts[okIdx]?.text || "";
          return `
            <details style="margin-top:10px;background:#fefce8;border:1.5px dashed #eab308;border-radius:12px;padding:8px 12px;font-size:13px;">
              <summary style="cursor:pointer;font-weight:900;color:#854d0e;">👨‍🏫 教师备课提示（仅教师可见，自动对齐当前乱序字母）</summary>
              <div style="margin-top:6px;line-height:1.65;color:#422006;">
                <div><b>✅ 正确答案：${ansLetter}.</b> ${escapeHtml(ansText)}</div>
                <div style="margin-top:4px;"><b>🧭 讲题思考步骤：</b><br/>${(q.steps || []).map(s => escapeHtml(s)).join("<br/>")}</div>
              </div>
            </details>
          `;
        })() : ""}
        <div id="sr-next-wrap" style="display:none;text-align:center;margin-top:10px;">
          <button class="btn btn-green btn-xl" id="btn-sr-next">${qIdx === rev.questions.length - 1 ? "🏅 领取本阶段知识勋章 →" : "下一题（难度升级！）→"}</button>
        </div>
      </div>
    `;

    startStageAnimation(rev.animType);

    const optBtns = [...body.querySelectorAll("#sr-opts button")];
    optBtns.forEach(btn => {
      btn.onclick = () => {
        if (btn.disabled) return;
        const opt = shuffledStageOpts[parseInt(btn.dataset.oi, 10)];
        const fb = document.getElementById("sr-fb");
        if (opt.ok) {
          clearStageQuizCooldown();
          if (!hadWrongOnCurrent) firstTryCorrect++;
          btn.classList.add("selected");
          optBtns.forEach(b => { b.disabled = true; });
          fb.style.display = "block";
          fb.className = "mission-banner info";
          fb.innerHTML = `✅ <b>答对啦！</b>${q.explain}`;
          document.getElementById("sr-next-wrap").style.display = "block";
          document.getElementById("btn-sr-next").onclick = () => {
            clearStageQuizCooldown();
            qIdx++; hadWrongOnCurrent = false; renderStep();
          };
          sfx.win();
        } else {
          hadWrongOnCurrent = true;
          wrongClicksOnCurrent++;
          btn.classList.add("wrong");
          btn.dataset.pickedWrong = "1";
          const coolSec = wrongClicksOnCurrent >= 2 ? 7 : 4;
          optBtns.forEach(b => { b.disabled = true; });
          let left = coolSec;
          const renderCoolMsg = () => {
            fb.style.display = "block";
            fb.className = "mission-banner feedback-err";
            fb.innerHTML = left > 0
              ? `🤔 再推演一下：${escapeHtml(opt.hint || "")}<br/><span style="color:#92400e;">⏳ 请先读懂错因，<b>${left} 秒</b>后可重新选择…</span>`
              : `🤔 提示回顾：${escapeHtml(opt.hint || "")}<br/><span style="color:#15803d;">✅ 冷静期结束，现在可以重新选择！</span>`;
          };
          renderCoolMsg();
          clearStageQuizCooldown();
          stageQuizCooldownTimer = setInterval(() => {
            left--;
            renderCoolMsg();
            if (left <= 0) {
              clearStageQuizCooldown();
              optBtns.forEach(b => { if (b.dataset.pickedWrong !== "1") b.disabled = false; });
            }
          }, 1000);
          sfx.oops();
        }
      };
    });
  };

  modal.classList.add("open");
  renderStep();
}

// =========================================================================
// TEACHER-ONLY COMPLETE ANSWER KEY & THINKING STEPS HANDBOOK
// Strictly visible ONLY when platformSession.isTeacher === true!
// =========================================================================
function openTeacherAnswerKeyModal(filterCh = 0) {
  if (typeof platformSession === "undefined" || !platformSession.isTeacher) return;
  const modal = document.getElementById("teacher-key-modal");
  const body = document.getElementById("teacher-key-body");
  if (!modal || !body) return;

  const paintKey = (chFilter) => {
    const chaptersToShow = chFilter === 0 ? [1, 2, 3, 4, 5, 6] : [chFilter];
    const tabsHtml = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button class="btn btn-sm ${chFilter === 0 ? "btn-green" : ""} tk-tab" data-ch="0">📚 全部 26 题</button>
        ${[1, 2, 3, 4, 5, 6].map(c => `<button class="btn btn-sm ${chFilter === c ? "btn-green" : ""} tk-tab" data-ch="${c}">第 ${c} 章</button>`).join("")}
      </div>
    `;

    const sectionsHtml = chaptersToShow.map(chId => {
      const chInfo = CHAPTERS.find(c => c.id === chId);
      const rev = STAGE_REVIEWS[chId];
      const campQuizzes = LEVELS_30.filter(l => l.chapter === chId && l.type === "quiz_unlock");
      const labLevels = LEVELS_30.filter(l => l.chapter === chId && (l.type === "param_lab" || l.type === "experiment_ab" || l.type === "code_edit"));

      const campHtml = campQuizzes.map(l => {
        const okIdx = l.options.findIndex(o => o.ok);
        const ans = l.options[okIdx];
        const wrongs = l.options.filter(o => !o.ok);
        return `
          <div style="background:#fff;border:1.5px solid #e5d8c5;border-radius:12px;padding:10px 12px;margin-bottom:8px;">
            <div style="font-weight:900;font-size:14px;color:#b45309;">【第 ${l.id} 关 · 闯关问答】${escapeHtml(l.title)}</div>
            ${l.promptCodeEn ? `<pre style="background:#1e1b2e;color:#e2e8f0;padding:7px 10px;border-radius:8px;font-size:12px;margin:6px 0;white-space:pre-wrap;">${escapeHtml(l.promptCodeEn.join("\n"))}</pre>` : ""}
            <div style="font-size:13.2px;color:#15803d;font-weight:900;">✅ 正确答案：选项 ${["A", "B", "C"][okIdx]} · ${escapeHtml(ans ? ans.text : "")}</div>
            <div style="font-size:12.8px;color:#4a3d38;margin-top:4px;line-height:1.6;">
              <b>🧭 思考与讲解步骤：</b><br/>
              ① 引导读题：让学生先读代码片段中的变量值或条件顺序，再预测输出。<br/>
              ② 核心知识点：${escapeHtml(l.takeaway || "")}<br/>
              ③ 常见误区点拨：${wrongs.map(w => `选「${escapeHtml(w.text.slice(0, 18))}…」→ ${escapeHtml(w.hint || "")}`).join("；")}
            </div>
          </div>
        `;
      }).join("");

      const labGuideHtml = labLevels.map(l => `
        <div style="background:#f5f3ff;border:1.5px solid #ddd6fe;border-radius:12px;padding:9px 12px;margin-bottom:8px;font-size:13px;line-height:1.55;">
          <div style="font-weight:900;color:#5b21b6;">【第 ${l.id} 关 · 探究/调参】${escapeHtml(l.title)}</div>
          <div style="color:#4c1d95;margin-top:3px;">
            <b>🧭 课堂引导要点：</b>允许学生先填极端错误参数看真实物理后果，再结合数据收敛。本关核心概念：<b>${escapeHtml(l.codeConcept || "")}</b>。
          </div>
        </div>
      `).join("");

      const stageHtml = rev ? rev.questions.map((q, qi) => {
        const okIdx = q.options.findIndex(o => o.ok);
        return `
          <div style="background:#fefce8;border:1.5px solid #fde047;border-radius:12px;padding:10px 12px;margin-bottom:8px;">
            <div style="font-weight:900;font-size:14px;color:#854d0e;">【阶段 ${chId} 随堂题 ${qi + 1}/3 · ${q.tier}】${escapeHtml(q.prompt)}</div>
            <pre style="background:#1e1b2e;color:#e2e8f0;padding:7px 10px;border-radius:8px;font-size:12px;margin:6px 0;white-space:pre-wrap;">${escapeHtml(q.code)}</pre>
            <div style="font-size:13.2px;color:#15803d;font-weight:900;">✅ 正确答案：${["A", "B", "C"][okIdx]}. ${escapeHtml(q.options[okIdx]?.text || "")}</div>
            <div style="font-size:12.8px;color:#422006;margin-top:4px;line-height:1.6;">
              <b>🧭 三步思考引导：</b><br/>
              ${(q.steps || []).map(s => escapeHtml(s)).join("<br/>")}
            </div>
          </div>
        `;
      }).join("") : "";

      return `
        <div style="margin-bottom:16px;">
          <div style="font-size:16px;font-weight:900;color:#2b2122;padding:6px 10px;background:#f5ead6;border-radius:10px;margin-bottom:8px;">
            ${chInfo ? `${chInfo.icon} ${chInfo.title}` : `第 ${chId} 章`}
          </div>
          ${campHtml}${labGuideHtml}${stageHtml}
        </div>
      `;
    }).join("");

    body.innerHTML = tabsHtml + sectionsHtml;
    body.querySelectorAll(".tk-tab").forEach(btn => {
      btn.onclick = () => paintKey(parseInt(btn.dataset.ch, 10));
    });
  };

  paintKey(filterCh);
  modal.classList.add("open");
}

function pauseStageReviewForMatch() {
  const modal = document.getElementById("stage-review-modal");
  if (modal && modal.classList.contains("open") && activeStageReviewSession) {
    pausedStageReviewSession = { ...activeStageReviewSession };
    clearInterval(stageAnimTimer);
    clearStageQuizCooldown();
    modal.classList.remove("open");
  }
}

function resumePausedStageReview() {
  if (!pausedStageReviewSession) return false;
  const s = pausedStageReviewSession;
  pausedStageReviewSession = null;
  openStageReviewModal(s.chapterId, s.onComplete, s);
  return true;
}

function bindStageReviewControls() {
  const closeBtn = document.getElementById("btn-sr-close");
  if (closeBtn) {
    closeBtn.onclick = () => {
      clearInterval(stageAnimTimer);
      clearStageQuizCooldown();
      document.getElementById("stage-review-modal").classList.remove("open");
      const sess = activeStageReviewSession;
      activeStageReviewSession = null;
      if (sess && typeof sess.onComplete === "function") {
        sess.onComplete();
      } else if (typeof openMapModal === "function") {
        openMapModal();
      }
    };
  }
  const tkClose = document.getElementById("btn-tk-close");
  if (tkClose) {
    tkClose.onclick = () => document.getElementById("teacher-key-modal").classList.remove("open");
  }
  const tkOpen = document.getElementById("btn-teacher-answer-key");
  if (tkOpen) {
    tkOpen.onclick = () => openTeacherAnswerKeyModal(0);
  }
}
