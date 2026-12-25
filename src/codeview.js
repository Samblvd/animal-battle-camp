// =========================================================================
// CODE & ENGINEERING VIEWER (Style B: Standard Python + Chinese comments,
// with 1-click toggle to Style A Chinese identifiers!)
// =========================================================================
let codeLangMode = "en";

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderDiffLines(lines) {
  return lines.map(line => {
    let cls = "cl-ctx";
    if (line.startsWith("+ ")) cls = "cl-add";
    else if (line.startsWith("- ")) cls = "cl-del";
    else if (line.trim().startsWith("#")) cls = "cl-cmt";
    return `<div class="code-line ${cls}">${escapeHtml(line)}</div>`;
  }).join("");
}

function buildCodeCardHTML({ concept, title, linesEn, linesZh, takeaway }) {
  const lines = codeLangMode === "zh" && linesZh ? linesZh : linesEn;
  const toggleLabel = codeLangMode === "zh" ? "切英文 Python" : "切中文对照";
  return `
    <div class="code-card">
      <div class="code-card-head">
        <div class="code-card-meta">
          <span class="code-concept-pill">💻 ${escapeHtml(concept)}</span>
          <span class="code-card-title">${escapeHtml(title)}</span>
        </div>
        <button class="code-lang-btn" data-code-toggle="1">${toggleLabel}</button>
      </div>
      <div class="code-body">${renderDiffLines(lines)}</div>
      <div class="code-takeaway">💡 ${escapeHtml(takeaway)}</div>
    </div>
  `;
}

function getLevelCodeCard(lvl, dynVals = null) {
  if (!lvl || (!lvl.codeEn && !lvl.buildCodeCard)) return "";
  if (typeof lvl.buildCodeCard === "function") {
    const built = lvl.buildCodeCard(dynVals || state.levelDraftEditVals || {});
    return buildCodeCardHTML({
      concept: built.concept || lvl.codeConcept || "Python 风格策略逻辑视图",
      title: built.title || "Python 风格逻辑视图（由确定性引擎实时执行）：",
      linesEn: built.codeEn,
      linesZh: built.codeZh || built.codeEn,
      takeaway: built.takeaway || lvl.takeaway || ""
    });
  }
  return buildCodeCardHTML({
    concept: lvl.codeConcept || "Python 风格策略逻辑视图",
    title: "Python 风格逻辑视图（由确定性引擎实时执行）：",
    linesEn: lvl.codeEn,
    linesZh: lvl.codeZh || lvl.codeEn,
    takeaway: lvl.takeaway || ""
  });
}

function getPromptCodeCard(lvl) {
  if (!lvl || !lvl.promptCodeEn) return "";
  return buildCodeCardHTML({
    concept: "请先读这几行 Python 代码",
    title: "看看电脑会怎么执行：",
    linesEn: lvl.promptCodeEn,
    linesZh: lvl.promptCodeZh || lvl.promptCodeEn,
    takeaway: "读完后，在下面选出你的答案（答对立刻解锁新能力！）"
  });
}

function generatePlayerPythonLines(rules, skillTrigger, speciesId, lang = "en") {
  const sp = getAnimal(speciesId);
  const lines = [];
  const isZh = lang === "zh";
  const effDist = state.playerSkillRange || (typeof getSpeciesDefaultSkillRange === "function" ? getSpeciesDefaultSkillRange(speciesId) : 250);
  const skMapEn = {
    spam: "skill_ready",
    hp_65: "skill_ready and pet.hp_pct < 65",
    enemy_close: `skill_ready and enemy_dist < ${effDist}`,
    snack_near: "skill_ready and snacks_near >= 2"
  };
  const skMapZh = {
    spam: "绝招冷却好了",
    hp_65: "绝招冷却好了 and 体力百分比 < 65",
    enemy_close: `绝招冷却好了 and 对手距离 < ${effDist}`,
    snack_near: "绝招冷却好了 and 附近美食 >= 2"
  };

  lines.push(isZh ? `MAP_SEED = ${state.lastWarmupSeed}  # 锁定地图种子，做控制变量对比` : `MAP_SEED = ${state.lastWarmupSeed}  # 锁定随机种子，做控制变量测试`);
  lines.push(isZh ? `def 思考(${sp.name}):` : `def think(pet):  # ${sp.emoji} ${sp.name}`);

  const skCond = (isZh ? skMapZh : skMapEn)[skillTrigger] || (isZh ? "绝招冷却好了" : "skill_ready");
  lines.push(`    if ${skCond}:`);
  lines.push(isZh ? `        释放_${sp.skill.name}()` : `        use_skill()  # ${sp.skill.icon} ${sp.skill.name}`);

  const condToExpr = (c, zh) => {
    if (!c || !c.type || c.type === "always") return null;
    if (c.type === "and") {
      const parts = (c.items || []).map(it => condToExpr(it, zh)).filter(Boolean);
      return parts.length ? parts.join(" and ") : null;
    }
    if (c.type === "not") {
      const sub = condToExpr(c.item, zh);
      return sub ? `not (${sub})` : null;
    }
    const enMap = {
      in_storm: () => "in_storm",
      hp_below: (v) => `pet.hp_pct < ${v ?? 35}`,
      hp_above: (v) => `pet.hp_pct >= ${v ?? 70}`,
      time_below: (v) => `match.time < ${v ?? 20}`,
      time_above: (v) => `match.time >= ${v ?? 40}`,
      enemies_near_gte: (v) => `enemies_near >= ${v ?? 2}`,
      alive_lte: (v) => `alive_count <= ${v ?? 5}`,
      level_gte: (v) => `pet.level >= ${v ?? 3}`,
      enemy_dist_lt: (v) => `enemy.dist < ${v ?? 200}`,
      orbs_near_gte: (v) => `food_near >= ${v ?? 3}`,
      skill_ready: () => "skill_ready",
      weaker_enemy_near: () => "weaker_enemy_near",
      strong_enemy_near: () => "strong_enemy_near",
      no_strong_enemy: () => "not strong_enemy_near",
      super_orb_near: () => "roast_chicken_near",
      weak_enemy_near: (v) => `enemy.hp_pct < ${v ?? 45}`,
      enemy_near: () => "enemy_near",
      orb_near: () => "near_berry"
    };
    const zhMap = {
      in_storm: () => "在涨潮圈外",
      hp_below: (v) => `生命值 < ${v ?? 35}`,
      hp_above: (v) => `生命值 >= ${v ?? 70}`,
      time_below: (v) => `开局时间 < ${v ?? 20}秒`,
      time_above: (v) => `比赛时间 >= ${v ?? 40}秒`,
      enemies_near_gte: (v) => `附近敌人数 >= ${v ?? 2}`,
      alive_lte: (v) => `剩余动物数 <= ${v ?? 5}`,
      level_gte: (v) => `自身等级 >= ${v ?? 3}`,
      enemy_dist_lt: (v) => `最近敌人距离 < ${v ?? 200}`,
      orbs_near_gte: (v) => `附近食物数 >= ${v ?? 3}`,
      skill_ready: () => "绝招已就绪",
      weaker_enemy_near: () => "发现比自己弱的敌人",
      strong_enemy_near: () => "附近有强敌",
      no_strong_enemy: () => "附近没有强敌",
      super_orb_near: () => "附近有烤鸡",
      weak_enemy_near: (v) => `对手生命值 < ${v ?? 45}`,
      enemy_near: () => "附近有敌人",
      orb_near: () => "附近有食物"
    };
    const fn = (zh ? zhMap : enMap)[c.type];
    return fn ? fn(c.value) : null;
  };
  const actMapEn = {
    move_center: "run_to_center()     # 往中间跑",
    flee_edge: "flee_along_edge()   # 绕边开溜",
    flee_enemy: "flee_from_enemy()   # 撒腿快跑",
    collect_super: "grab_chicken()      # 飞奔抢烤鸡",
    collect_orb: "eat_berry()         # 吃草莓长大",
    chase_weak: "chase_weak_enemy()  # 追拍残血/弱敌",
    kite_enemy: "kite_and_shoot()    # 边退边丢球",
    attack_nearest: "charge_attack()     # 冲上去拍晕",
    patrol_edge: "hide_in_bush()      # 贴边躲草丛",
    roam_center: "roam_around()       # 随机探索",
    idle_daze: "spin_in_place()     # 原地发呆"
  };
  const actMapZh = {
    move_center: "往中间跑()", flee_edge: "绕边开溜()", flee_enemy: "撒腿快跑()",
    collect_super: "飞奔抢烤鸡()", collect_orb: "寻找食物()", chase_weak: "追击残血弱敌()",
    kite_enemy: "边退边放风筝()", attack_nearest: "主动强攻()", patrol_edge: "贴边巡逻()",
    roam_center: "随机探索()", idle_daze: "原地发呆()"
  };

  let firstIf = true;
  for (const r of rules) {
    const condExpr = condToExpr(r.condition, isZh);
    const actCall = (isZh ? actMapZh : actMapEn)[r.action?.type] || "roam_around()";
    if (condExpr) {
      lines.push(`    ${firstIf ? "if" : "elif"} ${condExpr}:`);
      lines.push(`        return ${actCall}`);
      firstIf = false;
    } else {
      lines.push(firstIf ? `    return ${actCall}` : `    else:\n        return ${actCall}`);
      break;
    }
  }
  return lines;
}

function getPlayerLiveCodeCard() {
  const en = generatePlayerPythonLines(state.playerRules, state.playerSkillTrigger, state.selectedAnimalId, "en");
  const zh = generatePlayerPythonLines(state.playerRules, state.playerSkillTrigger, state.selectedAnimalId, "zh");
  return buildCodeCardHTML({
    concept: "自然语言编译 · Python 风格逻辑视图",
    title: "你的策略已编译为结构化规则（下方为等价 Python 风格逻辑，由确定性引擎实时执行）：",
    linesEn: en, linesZh: zh,
    takeaway: "无论手写中文还是 AI 翻译，最终生效的都是这些精确的条件、顺序与数值阈值！"
  });
}

function getBiomeDiffCodeCard(prevBiome, nextBiome) {
  return buildCodeCardHTML({
    concept: "参数配置驱动 · Config",
    title: `换地图 = 改了环境参数（${prevBiome.name} → ${nextBiome.name}）：`,
    linesEn: [
      `# ${prevBiome.icon} ${prevBiome.name} -> ${nextBiome.icon} ${nextBiome.name}`,
      `- MOVE_SPEED   = ${prevBiome.speedMul.toFixed(2)}`,
      `+ MOVE_SPEED   = ${nextBiome.speedMul.toFixed(2)}`,
      `- ATTACK_POWER = ${prevBiome.dmgMul.toFixed(2)}`,
      `+ ATTACK_POWER = ${nextBiome.dmgMul.toFixed(2)}`,
      `- CENTER_FOOD  = ${Math.round(prevBiome.centerOrbBias * 100)}%`,
      `+ CENTER_FOOD  = ${Math.round(nextBiome.centerOrbBias * 100)}%`
    ],
    linesZh: [
      `# ${prevBiome.icon} ${prevBiome.name} -> ${nextBiome.icon} ${nextBiome.name}`,
      `- 移速倍率 = ${prevBiome.speedMul.toFixed(2)}`,
      `+ 移速倍率 = ${nextBiome.speedMul.toFixed(2)}`,
      `- 伤害倍率 = ${prevBiome.dmgMul.toFixed(2)}`,
      `+ 伤害倍率 = ${nextBiome.dmgMul.toFixed(2)}`,
      `- 中心美食集中度 = ${Math.round(prevBiome.centerOrbBias * 100)}%`,
      `+ 中心美食集中度 = ${Math.round(nextBiome.centerOrbBias * 100)}%`
    ],
    takeaway: "代码一行没动，只改了几个环境参数，原本无敌的策略就可能翻车——这就是自然选择！"
  });
}
