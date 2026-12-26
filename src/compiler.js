// =========================================================================
// 2. VISUAL BLOCK SCHEMA & CHINESE STRATEGY COMPILER (10+ ADVANCED CONDITIONS)
// =========================================================================
const MAX_STRATEGY_RULES = 14;

function getAnimal(id) {
  return ANIMALS.find(a => a.id === id) || ANIMALS[0];
}

const BLOCK_CONDITIONS = [
  { type: "in_storm",          label: "🌊 在涨潮圈外",               hasVal: false },
  { type: "hp_below",          label: "❤️ 生命值低于 (< %)",        hasVal: true, def: 35, min: 5, max: 95, unit: "%" },
  { type: "hp_above",          label: "💚 生命值 ≥ (%)",            hasVal: true, def: 70, min: 10, max: 95, unit: "%" },
  { type: "time_below",        label: "⏱️ 开局前 N 秒内 (<)",       hasVal: true, def: 20, min: 5, max: 120, unit: "秒" },
  { type: "time_above",        label: "⏳ 比赛时间 ≥ N 秒",         hasVal: true, def: 40, min: 10, max: 180, unit: "秒" },
  { type: "enemies_near_gte",  label: "👾 附近敌人数 ≥",            hasVal: true, def: 2, min: 1, max: 10, unit: "个" },
  { type: "alive_lte",         label: "🏆 场上剩余动物 ≤",          hasVal: true, def: 5, min: 2, max: 30, unit: "只" },
  { type: "level_gte",         label: "⭐ 自身等级 ≥",              hasVal: true, def: 3, min: 2, max: 30, unit: "级" },
  { type: "enemy_dist_lt",     label: "📏 最近敌人距离 <",          hasVal: true, def: 200, min: 60, max: 450, unit: "px" },
  { type: "orbs_near_gte",     label: "🍓 附近食物数 ≥",            hasVal: true, def: 3, min: 1, max: 10, unit: "颗" },
  { type: "skill_ready",       label: "⚡ 专属绝招冷却完毕",         hasVal: false },
  { type: "weaker_enemy_near", label: "👀 发现比自己弱的敌人",       hasVal: false },
  { type: "strong_enemy_near", label: "😱 附近有更强的强敌",         hasVal: false },
  { type: "no_strong_enemy",   label: "🛡️ 附近没有强敌（否定）",     hasVal: false },
  { type: "weak_enemy_near",   label: "🎯 发现残血对手 (< %)",      hasVal: true, def: 45, min: 5, max: 95, unit: "%" },
  { type: "super_orb_near",    label: "🍗 附近有超级烤鸡",           hasVal: false },
  { type: "enemy_near",        label: "⚔️ 附近有任意敌人",           hasVal: false },
  { type: "orb_near",          label: "🍓 附近有普通食物",           hasVal: false },
  { type: "always",            label: "🐾 其他情况（兜底）",         hasVal: false }
];

const BLOCK_ACTIONS = [
  { type: "move_center",    label: "往中心安全区跑" },
  { type: "flee_edge",      label: "绕边撤退开溜" },
  { type: "flee_enemy",     label: "远离威胁撤退" },
  { type: "collect_super",  label: "飞奔抢烤鸡" },
  { type: "collect_orb",    label: "寻找食物发育" },
  { type: "chase_weak",     label: "追击残血/弱敌" },
  { type: "kite_enemy",     label: "边退边打放风筝" },
  { type: "attack_nearest", label: "主动贴脸强攻" },
  { type: "patrol_edge",    label: "贴边隐蔽巡逻" },
  { type: "roam_center",    label: "随机探索" }
];

function formatSingleConditionLabel(c) {
  if (!c) return "其他情况";
  const def = BLOCK_CONDITIONS.find(x => x.type === c.type);
  if (c.type === "hp_below") return `生命值 < ${c.value ?? 35}%`;
  if (c.type === "hp_above") return `生命值 ≥ ${c.value ?? 70}%`;
  if (c.type === "time_below") return `开局前 ${c.value ?? 20} 秒`;
  if (c.type === "time_above") return `比赛超过 ${c.value ?? 40} 秒`;
  if (c.type === "enemies_near_gte") return `附近敌人 ≥ ${c.value ?? 2} 个`;
  if (c.type === "alive_lte") return `剩余动物 ≤ ${c.value ?? 5} 只`;
  if (c.type === "level_gte") return `等级 ≥ Lv.${c.value ?? 3}`;
  if (c.type === "enemy_dist_lt") return `敌人距离 < ${c.value ?? 200}`;
  if (c.type === "orbs_near_gte") return `附近食物 ≥ ${c.value ?? 3} 颗`;
  if (c.type === "weak_enemy_near") return `发现残血 (<${c.value ?? 45}%)`;
  if (c.type === "not") return `非(${formatSingleConditionLabel(c.item)})`;
  if (c.type === "and") return (c.items || []).map(formatSingleConditionLabel).join(" 且 ");
  return def ? def.label.replace(/^[^\s]+\s/, "") : c.type;
}

function formatBlockRuleLabel(condition, action) {
  const actDef = BLOCK_ACTIONS.find(a => a.type === action?.type);
  const actTxt = actDef ? actDef.label : (action?.type || "行动");
  return `如果 ${formatSingleConditionLabel(condition)} → ${actTxt}`;
}

function canExpressRulesAsBlocks(rules) {
  if (!Array.isArray(rules) || !rules.length) return { ok: true, reasons: [] };
  const validConds = new Set(BLOCK_CONDITIONS.map(c => c.type));
  const validActs = new Set(BLOCK_ACTIONS.map(a => a.type));
  const reasons = [];
  rules.forEach((r, idx) => {
    const cond = r?.condition;
    const actType = r?.action?.type;
    if (!validActs.has(actType)) {
      reasons.push(`第 ${idx + 1} 条动作「${actType || "未知"}」暂不支持积木表示`);
    }
    if (!cond || typeof cond !== "object") {
      reasons.push(`第 ${idx + 1} 条缺少条件`);
      return;
    }
    if (cond.type === "and") {
      if (!Array.isArray(cond.items) || cond.items.length < 1 || cond.items.length > 2) {
        reasons.push(`第 ${idx + 1} 条复合条件超过 2 项，积木仅支持两项「且」`);
      } else {
        for (const sub of cond.items) {
          if (!sub || !validConds.has(sub.type) || sub.type === "always") {
            reasons.push(`第 ${idx + 1} 条子条件「${sub?.type || "未知"}」暂不支持积木表示`);
          }
        }
      }
    } else if (!validConds.has(cond.type)) {
      reasons.push(`第 ${idx + 1} 条条件「${cond.type || "未知"}」暂不支持积木表示`);
    }
  });
  return { ok: reasons.length === 0, reasons };
}

function singleConditionToChineseClause(c) {
  if (!c) return "平时";
  switch (c.type) {
    case "in_storm": return "涨潮圈外";
    case "hp_below": return `体力不到 ${c.value ?? 35}%`;
    case "hp_above": return `体力高于 ${c.value ?? 70}%`;
    case "time_below": return `开局前 ${c.value ?? 20} 秒`;
    case "time_above": return `超过 ${c.value ?? 40} 秒`;
    case "enemies_near_gte": return `附近有 ${c.value ?? 2} 个敌人`;
    case "alive_lte": return `剩余不到 ${c.value ?? 5} 只`;
    case "level_gte": return `达到 ${c.value ?? 3} 级`;
    case "enemy_dist_lt": return `敌人距离小于 ${c.value ?? 200}`;
    case "orbs_near_gte": return `附近有 ${c.value ?? 3} 颗草莓`;
    case "skill_ready": return "技能冷却完";
    case "weaker_enemy_near": return "发现比我弱的敌人";
    case "strong_enemy_near": return "遇到强敌";
    case "no_strong_enemy": return "附近没有强敌";
    case "weak_enemy_near": return `专挑体力不到 ${c.value ?? 45}% 的残血`;
    case "super_orb_near": return "看到烤鸡";
    case "enemy_near": return "遇到对手";
    case "orb_near": return "看到草莓";
    case "always": return "平时";
    case "and": return (c.items || []).map(singleConditionToChineseClause).join(" 且 ");
    default: return formatSingleConditionLabel(c);
  }
}

function actionToChineseClause(actType) {
  switch (actType) {
    case "move_center": return "往中间安全区跑";
    case "flee_edge": return "绕边开溜";
    case "flee_enemy": return "远离撤退";
    case "collect_super": return "优先抢烤鸡";
    case "collect_orb": return "吃草莓长大";
    case "chase_weak": return "追着拍";
    case "kite_enemy": return "边退边丢球放风筝";
    case "attack_nearest": return "冲上去贴脸拍";
    case "patrol_edge": return "贴边躲草丛";
    case "roam_center": return "随机探索";
    default: return "随机探索";
  }
}

function compiledRulesToChineseText(rules) {
  if (!Array.isArray(rules) || !rules.length) return "";
  const clauses = [];
  for (const r of rules) {
    if (r.condition?.type === "always" && r.action?.type === "roam_center" && r.isFallback) continue;
    const cTxt = singleConditionToChineseClause(r.condition);
    const aTxt = actionToChineseClause(r.action?.type);
    clauses.push(`${cTxt}就${aTxt}`);
  }
  return clauses.join("，");
}

function extractExplicitPercent(clause) {
  const m = clause.match(/(\d{1,2})\s*[%％]/);
  if (m) return Math.min(95, Math.max(5, parseInt(m[1], 10)));
  if (/一半|半血/.test(clause)) return 50;
  return null;
}

function parseSingleChineseCondition(clause, strictFuzzy, guesses) {
  // Check 10 advanced conditions first
  const mTimeB = clause.match(/(?:开局|前)\s*(\d{1,3})\s*秒/);
  if (mTimeB) return { type: "time_below", value: Math.min(180, Math.max(3, parseInt(mTimeB[1], 10))) };

  const mTimeA = clause.match(/(?:超过|大于|过了)\s*(\d{1,3})\s*秒/);
  if (mTimeA) return { type: "time_above", value: Math.min(180, Math.max(5, parseInt(mTimeA[1], 10))) };

  const mEnCnt = clause.match(/(?:附近|周围).*(?:有|出现|超过|大于|至少)\s*(\d{1,2})\s*(?:个|只|名)?.*(?:敌人|对手|动物)/);
  if (mEnCnt) return { type: "enemies_near_gte", value: Math.min(10, Math.max(1, parseInt(mEnCnt[1], 10))) };

  const mAlive = clause.match(/(?:剩余|剩下|最后|进入前|决赛圈)\s*(?:不到|不足|少于|小于|低于|≤|<=)?\s*(\d{1,2})\s*(?:名|只|个|人)?/);
  if (mAlive) return { type: "alive_lte", value: Math.min(30, Math.max(2, parseInt(mAlive[1], 10))) };

  const mLv = clause.match(/(?:达到|升到|等级[≥>=]*|满)\s*(\d+)\s*级/);
  if (mLv) return { type: "level_gte", value: Math.min(99, Math.max(2, parseInt(mLv[1], 10))) };

  const mDist = clause.match(/(?:距离|靠近).*(?:小于|不到|低于|<)\s*(\d{2,3})/);
  if (mDist) return { type: "enemy_dist_lt", value: Math.min(450, Math.max(60, parseInt(mDist[1], 10))) };

  const mOrbs = clause.match(/(?:附近|周围).*(?:有|超过|至少)\s*(\d{1,2})\s*(?:个|颗|份)?.*(?:食物|草莓|零食)/);
  if (mOrbs) return { type: "orbs_near_gte", value: Math.min(10, Math.max(1, parseInt(mOrbs[1], 10))) };

  if (/没有强敌|无强敌|没有大佬/.test(clause)) return { type: "no_strong_enemy" };
  if (/技能.*(?:好了|就绪|冷却完)|绝招.*(?:好了|就绪)/.test(clause)) return { type: "skill_ready" };
  if (/比我弱|比自己弱|更弱|战力低于我/.test(clause)) return { type: "weaker_enemy_near" };
  if (/涨潮|大圈|毒圈|缩圈|安全区|水圈|圈外/.test(clause)) return { type: "in_storm" };
  if (/(比我胖|比我强|大佬|强敌|打不过)/.test(clause)) return { type: "strong_enemy_near" };
  if (/(烤鸡|大餐|金色|大球|超级|掉落|补给)/.test(clause)) return { type: "super_orb_near" };
  if (/(体力|生命|血).*(?:高于|大于|超过|以上)/.test(clause)) {
    const pct = extractExplicitPercent(clause) ?? 70;
    return { type: "hp_above", value: pct };
  }
  if (/(残血|没力气|体力低|体力少|血少|低于|小于|不到|不足|弱)/.test(clause) && /(追|拍|杀|收割|补刀|偷袭|打|揍|冲)/.test(clause)) {
    const explicitPct = extractExplicitPercent(clause);
    if (strictFuzzy && explicitPct === null) {
      guesses.push({ sourceText: clause, guessText: "本地解析器默认预设为体力低于 10% 才追击！" });
      return { type: "weak_enemy_near", value: 10, _guessed: true };
    }
    return { type: "weak_enemy_near", value: explicitPct ?? 45 };
  }
  if (/(危险|受伤|挨打|被打|快晕|没力气|半血|(?:体力|生命|血).*(?:少|低|不到|不足|小于|低于|残))/.test(clause)) {
    const explicitPct = extractExplicitPercent(clause);
    if (strictFuzzy && explicitPct === null) {
      guesses.push({ sourceText: clause, guessText: "本地解析器默认预设为体力低于 96% 时立即逃跑！" });
      return { type: "hp_below", value: 96, _guessed: true };
    }
    return { type: "hp_below", value: explicitPct ?? 35 };
  }
  if (/(敌人|对手)/.test(clause)) return { type: "enemy_near" };
  if (/(草莓|零食|食物|干饭|吃球|发育|长大|升级)/.test(clause)) return { type: "orb_near" };
  return null;
}

function parseChineseAction(clause) {
  if (/中心|中间|安全区|进圈/.test(clause)) return { type: "move_center" };
  if (/绕边|边缘|贴边/.test(clause) && /逃|跑|撤|避|躲|溜/.test(clause)) return { type: "flee_edge" };
  if (/风筝|拉扯|边退边|保持距离|远距离|丢球/.test(clause)) return { type: "kite_enemy" };
  if (/逃|撤退|避开|躲开|远离|开溜|不打|跑路|先溜/.test(clause)) return { type: "flee_enemy" };
  if (/烤鸡|大餐|补给/.test(clause)) return { type: "collect_super" };
  if (/追|收割|补刀|偷袭/.test(clause)) return { type: "chase_weak" };
  if (/贴贴|贴脸|硬刚|莽|直接打|冲上去|拍晕|拍人|打架|揍|攻击|强攻/.test(clause)) return { type: "attack_nearest" };
  if (/潜伏|老六|苟|草丛|贴边/.test(clause)) return { type: "patrol_edge" };
  if (/草莓|零食|食物|干饭|吃球|发育|长大|升级|觅食/.test(clause)) return { type: "collect_orb" };
  return null;
}

function compileChineseStrategy(rawText, opts = {}) {
  const { strictFuzzy = false } = opts;
  const trimmed = (rawText || "").trim();

  if (!trimmed) {
    return {
      rules: [{
        id: "r_daze", priority: 1,
        condition: { type: "always" }, action: { type: "idle_daze" },
        label: "❓ 脑子空空 → 原地转圈发呆",
        sourceText: "", guessed: true
      }],
      guesses: [{ sourceText: "（什么都没写）", guessText: "原地发呆不动" }]
    };
  }

  const clauses = trimmed
    .split(/[，,。；;、\n]+|(?:\s+然后\s+)/)
    .map(s => s.trim())
    .filter(Boolean);

  const rules = [];
  const guesses = [];
  let hasAlways = false;

  clauses.forEach((clause, idx) => {
    let rule = null;

    // Support compound "A 且/并且/同时 B 就 动作"
    if (/且|并且|同时/.test(clause)) {
      const parts = clause.split(/并且|同时|且/).map(s => s.trim()).filter(Boolean);
      const act = parseChineseAction(clause);
      if (parts.length >= 2 && act) {
        const subConds = parts.map(p => parseSingleChineseCondition(p, strictFuzzy, guesses)).filter(Boolean);
        if (subConds.length >= 2) {
          const cond = { type: "and", items: subConds.slice(0, 2) };
          rule = { condition: cond, action: act, label: formatBlockRuleLabel(cond, act) };
        }
      }
    }

    if (!rule) {
      // Prioritize explicit advanced conditions (time, count, alive, level, distance, skill, weaker, negation)
      const advCondFirst = parseSingleChineseCondition(clause, strictFuzzy, guesses);
      const isAdvSpecific = advCondFirst && ["time_below", "time_above", "enemies_near_gte", "alive_lte", "level_gte", "enemy_dist_lt", "orbs_near_gte", "skill_ready", "no_strong_enemy", "weaker_enemy_near", "hp_above"].includes(advCondFirst.type);
      const advActFirst = isAdvSpecific ? parseChineseAction(clause) : null;
      if (isAdvSpecific && advActFirst) {
        rule = { condition: advCondFirst, action: advActFirst, label: formatBlockRuleLabel(advCondFirst, advActFirst) };
      } else if (/涨潮|大圈|毒圈|缩圈|安全区|水圈|圈外/.test(clause) && /中心|中间|安全|躲|撤|进圈|跑|回/.test(clause)) {
        rule = { condition: { type: "in_storm" }, action: { type: "move_center" }, label: "🌊 涨潮来了 → 往中间跑" };
      } else if (/(危险|受伤|挨打|被打|快晕|没力气|半血|(?:体力|血).*(?:少|低|不到|不足|小于|低于|残))/.test(clause) && /逃|跑|撤|避|躲|绕边|溜|远离/.test(clause)) {
        const explicitPct = extractExplicitPercent(clause);
        const edge = /绕边|边缘|贴边/.test(clause);
        if (strictFuzzy && explicitPct === null) {
          rule = {
            condition: { type: "hp_below", value: 96 },
            action: { type: edge ? "flee_edge" : "flee_enemy" },
            label: "⚠️ 体力低于 96% 时逃跑（本地解析器默认预设）",
            guessed: true
          };
          guesses.push({ sourceText: clause, guessText: "本地解析器默认预设为体力低于 96% 时立即逃跑！" });
        } else {
          const pct = explicitPct !== null ? explicitPct : 35;
          rule = {
            condition: { type: "hp_below", value: pct },
            action: { type: edge ? "flee_edge" : "flee_enemy" },
            label: `💨 体力低于 ${pct}% → ${edge ? "绕边开溜" : "撒腿快跑"}`
          };
        }
      } else if (/(比我胖|比我强|大佬|强敌|打不过)/.test(clause) && /(远离|逃|跑|躲|避|不打|溜)/.test(clause)) {
        rule = { condition: { type: "strong_enemy_near" }, action: { type: "flee_enemy" }, label: "😱 遇到大佬 → 先躲远点" };
      } else if (/(烤鸡|大餐|金色|大球|超级|掉落|补给)/.test(clause)) {
        rule = { condition: { type: "super_orb_near" }, action: { type: "collect_super" }, label: "🍗 看到烤鸡 → 飞奔去抢" };
      } else if (/(残血|没力气|体力低|体力少|血少|低于|小于|不到|不足|弱)/.test(clause) && /(追|拍|杀|收割|补刀|偷袭|打|揍|冲)/.test(clause)) {
        const explicitPct = extractExplicitPercent(clause);
        if (strictFuzzy && explicitPct === null) {
          rule = {
            condition: { type: "weak_enemy_near", value: 10 },
            action: { type: "chase_weak" },
            label: "⚠️ 体力低于 10% 才追击（本地解析器默认预设）",
            guessed: true
          };
          guesses.push({ sourceText: clause, guessText: "本地解析器默认预设为体力低于 10% 才追击！" });
        } else {
          const pct = explicitPct !== null ? explicitPct : 45;
          rule = { condition: { type: "weak_enemy_near", value: pct }, action: { type: "chase_weak" }, label: `🦊 发现残血(<${pct}%) → 追着拍` };
        }
      } else {
        // Fallback to general 10-condition parser!
        const advCond = parseSingleChineseCondition(clause, strictFuzzy, guesses);
        const advAct = parseChineseAction(clause);
        if (advCond && advAct) {
          const isG = Boolean(advCond._guessed);
          if (isG) delete advCond._guessed;
          rule = { condition: advCond, action: advAct, label: formatBlockRuleLabel(advCond, advAct), guessed: isG };
        } else if (/(风筝|拉扯|边退边|保持距离|远距离|丢球)/.test(clause)) {
          rule = { condition: { type: "enemy_near" }, action: { type: "kite_enemy" }, label: "🎯 遇到对手 → 边退边丢球" };
        } else if (/(贴贴|贴脸|硬刚|莽|直接打|冲上去|拍晕|拍人|打架|揍|冲)/.test(clause)) {
          rule = { condition: { type: "enemy_near" }, action: { type: "attack_nearest" }, label: "🐻 遇到对手 → 冲上去拍晕" };
        } else if (/(边缘|绕边|潜伏|老六|苟|草丛)/.test(clause)) {
          hasAlways = true;
          rule = { condition: { type: "always" }, action: { type: "patrol_edge" }, label: "🌿 平时 → 贴边躲草丛" };
        } else if (/(草莓|零食|干饭|吃球|发育|长大|升级)/.test(clause)) {
          rule = { condition: { type: "orb_near" }, action: { type: "collect_orb" }, label: "🍓 看到草莓 → 干饭长大" };
        } else if (/逃跑|开溜|远离|不打架/.test(clause)) {
          rule = { condition: { type: "enemy_near" }, action: { type: "flee_enemy" }, label: "🐾 遇到对手 → 先溜为敬" };
        }
      }
    }

    if (rule) {
      rule.id = `r_${idx}_${rules.length}`;
      rule.priority = rules.length + 1;
      rule.sourceText = clause;
      if (rule.condition.type === "always") hasAlways = true;
      rules.push(rule);
    }
  });

  if (!hasAlways) {
    rules.push({
      id: "r_fallback", priority: rules.length + 1,
      condition: { type: "always" }, action: { type: "roam_center" },
      label: "🐾 其他情况 → 随机探索", sourceText: "", isFallback: true
    });
  }

  return { rules, guesses };
}
