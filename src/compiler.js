// =========================================================================
// 2. SIMPLE & CLEAR CHINESE STRATEGY COMPILER (WITH FUZZY-TRAP REVEAL)
// =========================================================================
function getAnimal(id) {
  return ANIMALS.find(a => a.id === id) || ANIMALS[0];
}

function extractExplicitPercent(clause) {
  const m = clause.match(/(\d{1,2})\s*[%％]/);
  if (m) return Math.min(95, Math.max(5, parseInt(m[1], 10)));
  if (/一半|半血/.test(clause)) return 50;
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
    .split(/[，,。；;、\n]+|(?:\s+并且\s+)|(?:\s+然后\s+)/)
    .map(s => s.trim())
    .filter(Boolean);

  const rules = [];
  const guesses = [];
  let hasAlways = false;

  clauses.forEach((clause, idx) => {
    let rule = null;

    if (/涨潮|大圈|毒圈|缩圈|安全区|水圈|圈外/.test(clause) && /中心|中间|安全|躲|撤|进圈|跑|回/.test(clause)) {
      rule = { condition: { type: "in_storm" }, action: { type: "move_center" }, label: "🌊 涨潮来了 → 往中间跑" };
    } else if (/(危险|受伤|挨打|被打|快晕|没力气|半血|(?:体力|血).*(?:少|低|不到|不足|小于|低于|残))/.test(clause) && /逃|跑|撤|避|躲|绕边|溜|远离/.test(clause)) {
      const explicitPct = extractExplicitPercent(clause);
      const edge = /绕边|边缘|贴边/.test(clause);
      if (strictFuzzy && explicitPct === null) {
        rule = {
          condition: { type: "hp_below", value: 96 },
          action: { type: edge ? "flee_edge" : "flee_enemy" },
          label: "⚠️ 掉 1 滴血就满场乱跑！（AI 瞎猜）",
          guessed: true
        };
        guesses.push({ sourceText: clause, guessText: "只要掉 1 滴血（<96%）就吓得满场狂奔！" });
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
          label: "⚠️ 只追快晕(<10%)的对手！（AI 瞎猜）",
          guessed: true
        };
        guesses.push({ sourceText: clause, guessText: "只追体力不到 10% 的，平时干瞪眼！" });
      } else {
        const pct = explicitPct !== null ? explicitPct : 45;
        rule = { condition: { type: "weak_enemy_near", value: pct }, action: { type: "chase_weak" }, label: `🦊 发现残血(<${pct}%) → 追着拍` };
      }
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

    if (rule) {
      rule.id = `r_${idx}_${rules.length}`;
      rule.priority = rules.length + 1;
      rule.sourceText = clause;
      rules.push(rule);
    }
  });

  if (!hasAlways) {
    rules.push({
      id: "r_fallback", priority: rules.length + 1,
      condition: { type: "always" }, action: { type: "roam_center" },
      label: "🐾 没事做时 → 四处逛逛", sourceText: "", isFallback: true
    });
  }

  return { rules, guesses };
}
