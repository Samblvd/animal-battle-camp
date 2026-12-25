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
  const skMapEn = {
    spam: "skill_ready",
    hp_65: "skill_ready and pet.hp_pct < 65",
    enemy_close: "skill_ready and enemy_dist < 250",
    snack_near: "skill_ready and snacks_near >= 2"
  };
  const skMapZh = {
    spam: "绝招冷却好了",
    hp_65: "绝招冷却好了 and 体力百分比 < 65",
    enemy_close: "绝招冷却好了 and 对手距离 < 250",
    snack_near: "绝招冷却好了 and 附近美食 >= 2"
  };

  lines.push(isZh ? `MAP_SEED = ${state.lastWarmupSeed}  # 锁定地图种子，做控制变量对比` : `MAP_SEED = ${state.lastWarmupSeed}  # 锁定随机种子，做控制变量测试`);
  lines.push(isZh ? `def 思考(${sp.name}):` : `def think(pet):  # ${sp.emoji} ${sp.name}`);

  const skCond = (isZh ? skMapZh : skMapEn)[skillTrigger] || (isZh ? "绝招冷却好了" : "skill_ready");
  lines.push(`    if ${skCond}:`);
  lines.push(isZh ? `        释放_${sp.skill.name}()` : `        use_skill()  # ${sp.skill.icon} ${sp.skill.name}`);

  const condMapEn = {
    in_storm: () => "in_storm",
    hp_below: (v) => `pet.hp_pct < ${v || 35}`,
    strong_enemy_near: () => "strong_enemy_near",
    super_orb_near: () => "roast_chicken_near",
    weak_enemy_near: (v) => `enemy.hp_pct < ${v || 45}`,
    enemy_near: () => "enemy_near",
    orb_near: () => "near_berry",
    always: () => null
  };
  const condMapZh = {
    in_storm: () => "在涨潮圈外",
    hp_below: (v) => `体力百分比 < ${v || 35}`,
    strong_enemy_near: () => "附近有大佬",
    super_orb_near: () => "附近有烤鸡",
    weak_enemy_near: (v) => `对手体力 < ${v || 45}`,
    enemy_near: () => "附近有对手",
    orb_near: () => "附近有草莓",
    always: () => null
  };
  const actMapEn = {
    move_center: "run_to_center()     # 往中间跑",
    flee_edge: "flee_along_edge()   # 绕边开溜",
    flee_enemy: "flee_from_enemy()   # 撒腿快跑",
    collect_super: "grab_chicken()      # 飞奔抢烤鸡",
    collect_orb: "eat_berry()         # 吃草莓长大",
    chase_weak: "chase_weak_enemy()  # 追拍残血",
    kite_enemy: "kite_and_shoot()    # 边退边丢球",
    attack_nearest: "charge_attack()     # 冲上去拍晕",
    patrol_edge: "hide_in_bush()      # 贴边躲草丛",
    roam_center: "roam_around()       # 四处逛逛",
    idle_daze: "spin_in_place()     # 原地发呆"
  };
  const actMapZh = {
    move_center: "往中间跑()", flee_edge: "绕边开溜()", flee_enemy: "撒腿快跑()",
    collect_super: "飞奔抢烤鸡()", collect_orb: "吃草莓长大()", chase_weak: "追拍残血()",
    kite_enemy: "边退边丢球()", attack_nearest: "冲上去拍晕()", patrol_edge: "贴边躲草丛()",
    roam_center: "四处逛逛()", idle_daze: "原地发呆()"
  };

  let firstIf = true;
  for (const r of rules) {
    const cFn = (isZh ? condMapZh : condMapEn)[r.condition?.type];
    const condExpr = cFn ? cFn(r.condition?.value) : null;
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
