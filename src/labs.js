// =========================================================================
// ADVANCED LABS: SCRATCH BLOCK EDITOR, STEP DEBUGGER, MONTE CARLO LAB,
// AND DARWINIAN GENETIC EVOLUTION SANDBOX (100% LOCAL, ZERO AI TOKEN)
// =========================================================================

// -------------------------------------------------------------------------
// 0. 30-SECOND ONBOARDING TUTORIALS FOR UNLOCKED ADVANCED MODULES
// -------------------------------------------------------------------------
const LAB_GUIDES = {
  workshop: {
    boxId: "ws-guide-box",
    title: "🎉 恭喜毕业解锁【自由驯兽工坊】！30 秒上手指南：",
    steps: [
      { icon: "1️⃣", head: "双模式编策略", body: "可切换「✍️ 中文策略（支持开局时间/敌人数/决赛圈等 10 类高阶条件）」或「🧩 积木式编程（下拉选条件 + 复合 AND + 调顺序，零 AI 依赖）」。" },
      { icon: "2️⃣", head: "6 兽试跑快速对比", body: "点「🎈 6 兽试跑」在固定地图上快速验证改一句规则前后的存活时间差异，再决定是否提交！" },
      { icon: "3️⃣", head: "换隐藏彩蛋 + 全班开赛", body: "点「🐾 换一只宠物」可体验刚解锁的 6 只隐藏角色（皮卡丘/奥特曼等），调好后点「📤 提交进全班大战」准备 40 人同步决战！" }
    ],
    cta: "✅ 我懂了，开始打造我的冠军 AI！"
  },
  lab: {
    boxId: "lab-guide-box",
    title: "🔬 欢迎解锁【AI 策略实验室】！科学家 3 步做批量对照实验：",
    steps: [
      { icon: "1️⃣", head: "锁定对照变量", body: "先选定动物、实验场地与次数（单组测试支持 <b>100 场</b>；一键扫频每组最多 <b>30 场</b>、共 180 场，建议先选 <b>10 次</b>快速看趋势）。" },
      { icon: "2️⃣", head: "一键扫频对比", body: "点橙色「📊 一键扫频对比」，系统会自动用同一批随机种子同时测试 10%~60% 逃跑血线，直接生成柱线对比图！" },
      { icon: "3️⃣", head: "检验自己的积木策略", body: "勾选「单组测试直接使用我当前工坊的积木/策略规则」再点「▶ 运行当前配置 N 场」，用统计数据看你的创意打法到底有多强！" }
    ],
    cta: "🚀 明白了，开始跑我的第一组科学实验！"
  },
  evo: {
    boxId: "evo-guide-box",
    title: "🧬 欢迎解锁【AI 种群演化实验室】！3 步亲眼见证达尔文自然选择：",
    steps: [
      { icon: "1️⃣", head: "随机第 0 代起源", body: "一开始系统随机生成 30 只基因完全不同的萌兽（逃跑线、追击线、技能距离、流派全随机）。" },
      { icon: "2️⃣", head: "多代优胜劣汰", body: "点击「⏩ 连续演化 +5 代！」，每代自动打 2 轮淘汰后 70%，只留前 30% 精英繁殖并随机变异——看上方曲线如何自动向最优参数收敛！" },
      { icon: "3️⃣", head: "制造生态突变！", body: "演化到第 5~10 代时，突然点上方场地按钮切到「🌋 甜甜火山岛」或「❄️ 冰激凌雪原」再跑 5 代，观察红虚线「环境突变」后种群如何重新适应！" }
    ],
    cta: "🧬 明白了，启动自然选择演化！"
  }
};

function showLabGuide(key, forceShow = false) {
  const g = LAB_GUIDES[key];
  if (!g) return;
  const box = document.getElementById(g.boxId);
  if (!box) return;
  state.seenLabGuides = Array.isArray(state.seenLabGuides) ? state.seenLabGuides : [];
  if (!forceShow && state.seenLabGuides.includes(key)) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  box.innerHTML = `
    <div style="font-weight:900;font-size:15px;color:#4c1d95;margin-bottom:8px;">${g.title}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;margin-bottom:10px;">
      ${g.steps.map(s => `
        <div style="background:rgba(255,255,255,0.88);border:1.5px solid #e2d8f0;border-radius:11px;padding:8px 10px;">
          <div style="font-weight:900;color:#2b2122;margin-bottom:3px;">${s.icon} ${s.head}</div>
          <div style="font-size:12.6px;color:#524642;line-height:1.5;">${s.body}</div>
        </div>
      `).join("")}
    </div>
    <div style="text-align:right;">
      <button class="btn btn-sm btn-green" id="btn-dismiss-guide-${key}">${g.cta}</button>
    </div>
  `;
  const dismissBtn = document.getElementById(`btn-dismiss-guide-${key}`);
  if (dismissBtn) {
    dismissBtn.onclick = () => {
      if (!state.seenLabGuides.includes(key)) state.seenLabGuides.push(key);
      box.style.display = "none";
      saveProgress();
      sfx.eat(true);
    };
  }
}

// -------------------------------------------------------------------------
// 1. SCRATCH / GLADIABOTS VISUAL BLOCK RULE EDITOR (Zero AI Dependency)
// -------------------------------------------------------------------------
let workshopEditorMode = "text"; // "text" | "blocks"
let blockDraftRules = [];
let blockConvertBlockedReasons = null;

function resetBlockDraftCache(nextBlocks = []) {
  blockDraftRules = Array.isArray(nextBlocks) ? nextBlocks.map(b => ({ ...b })) : [];
  blockConvertBlockedReasons = null;
}

function countEffectiveBlockRules(blocks) {
  if (!Array.isArray(blocks) || !blocks.length) return 1;
  return blocks.length + (blocks.some(b => b.c1Type === "always") ? 0 : 1);
}

function showWorkshopRuleTip(msg) {
  const tip = document.getElementById("ws-guess-tip");
  if (!tip) return;
  if (msg) { tip.style.display = "block"; tip.textContent = msg; }
  else { tip.style.display = "none"; tip.textContent = ""; }
}

function renderWorkshopBrainPreview(rules) {
  const wrap = document.getElementById("ws-brain-rules");
  if (!wrap) return;
  wrap.innerHTML = (rules || []).map(r => `
    <div class="brain-rule">
      <span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span>
      <span style="flex:1;">${escapeHtml(r.label)}</span>
    </div>
  `).join("");
}

function normalizeRulesToBlocks(rules) {
  const list = Array.isArray(rules) && rules.length ? rules : compileChineseStrategy(PRESETS.reaper).rules;
  const validConds = new Set(BLOCK_CONDITIONS.map(c => c.type));
  const validActs = new Set(BLOCK_ACTIONS.map(a => a.type));
  return list.map((r, i) => {
    const isAnd = r.condition && r.condition.type === "and" && Array.isArray(r.condition.items);
    const rawC1 = isAnd ? r.condition.items[0] : (r.condition || { type: "always" });
    const rawC2 = isAnd && r.condition.items[1] ? r.condition.items[1] : null;
    const c1Type = validConds.has(rawC1?.type) ? rawC1.type : "always";
    const c2Type = rawC2 && validConds.has(rawC2.type) && rawC2.type !== "always" ? rawC2.type : "enemy_near";
    const actType = validActs.has(r.action?.type) ? r.action.type : "roam_center";
    return {
      id: r.id || `blk_${Date.now()}_${i}`,
      c1Type,
      c1Val: rawC1?.value ?? (BLOCK_CONDITIONS.find(x => x.type === c1Type)?.def ?? 35),
      useAnd: Boolean(rawC2 && c1Type !== "always"),
      c2Type,
      c2Val: rawC2 ? (rawC2.value ?? (BLOCK_CONDITIONS.find(x => x.type === c2Type)?.def ?? 200)) : 200,
      actType
    };
  });
}

function blocksToCompiledRules(blocks) {
  const out = blocks.map((b, i) => {
    const def1 = BLOCK_CONDITIONS.find(x => x.type === b.c1Type);
    const c1 = def1 && def1.hasVal ? { type: b.c1Type, value: Number(b.c1Val) || def1.def } : { type: b.c1Type };
    let cond = c1;
    if (b.useAnd && b.c1Type !== "always") {
      const def2 = BLOCK_CONDITIONS.find(x => x.type === b.c2Type);
      const c2 = def2 && def2.hasVal ? { type: b.c2Type, value: Number(b.c2Val) || def2.def } : { type: b.c2Type };
      cond = { type: "and", items: [c1, c2] };
    }
    const act = { type: b.actType };
    return {
      id: b.id || `blk_${i}`,
      priority: i + 1,
      condition: cond,
      action: act,
      label: formatBlockRuleLabel(cond, act),
      sourceText: "积木编程",
      isFallback: b.c1Type === "always"
    };
  });
  if (!out.some(r => r.condition.type === "always")) {
    out.push({
      id: "blk_fallback",
      priority: out.length + 1,
      condition: { type: "always" },
      action: { type: "roam_center" },
      label: "如果 其他情况 → 随机探索",
      sourceText: "默认兜底",
      isFallback: true
    });
  }
  return out;
}

function syncBlocksToPlayerRules() {
  const compiled = blocksToCompiledRules(blockDraftRules);
  if (compiled.length > MAX_STRATEGY_RULES) {
    showWorkshopRuleTip(`⚠️ 规则总数上限为 ${MAX_STRATEGY_RULES} 条（含末条兜底规则），当前共 ${compiled.length} 条，请先删减或合并规则！`);
    return false;
  }
  blockConvertBlockedReasons = null;
  state.workshopRuleLimitExceeded = false;
  state.blockDraftRules = blockDraftRules.map(b => ({ ...b }));
  state.playerRules = compiled;
  state.playerRulesSource = "blocks";
  // Keep Chinese text in sync so switching to text tab never shows stale old strategy!
  state.playerStrategyText = compiledRulesToChineseText(compiled);
  const ta = document.getElementById("strategy-input");
  if (ta) ta.value = state.playerStrategyText;
  saveProgress();
  renderWorkshopBrainPreview(state.playerRules);
  showWorkshopRuleTip("");
  return true;
}

function renderBlockEditor() {
  const host = document.getElementById("ws-block-list");
  if (!host) return;
  const addBtn = document.getElementById("btn-ws-add-block");

  // If current strategy contains non-block-representable rules, keep original rules untouched until explicit confirm!
  if (blockConvertBlockedReasons && blockConvertBlockedReasons.length) {
    if (addBtn) addBtn.style.display = "none";
    host.innerHTML = `
      <div style="background:#fff7ed;border:2px solid #fdba74;border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.65;color:#7c2d12;">
        <div style="font-weight:900;margin-bottom:6px;">⚠️ 当前策略包含积木暂不支持的条件/动作，已完整保留你的原执行规则：</div>
        <ul style="margin:0 0 10px 18px;padding:0;">
          ${blockConvertBlockedReasons.map(r => `<li>${escapeHtml(r)}</li>`).join("")}
        </ul>
        <button class="btn btn-sm btn-warn" id="btn-ws-confirm-block-convert">⚠️ 确认按积木近似转换（将覆盖不兼容项）</button>
      </div>
    `;
    const cBtn = document.getElementById("btn-ws-confirm-block-convert");
    if (cBtn) {
      cBtn.onclick = () => {
        blockConvertBlockedReasons = null;
        blockDraftRules = normalizeRulesToBlocks(state.playerRules);
        syncBlocksToPlayerRules();
        renderBlockEditor();
        sfx.boing();
      };
    }
    return;
  }

  if (addBtn) addBtn.style.display = "inline-flex";
  if (!blockDraftRules.length) {
    blockDraftRules = (state.playerRulesSource === "blocks" && Array.isArray(state.blockDraftRules) && state.blockDraftRules.length)
      ? state.blockDraftRules.map(b => ({ ...b }))
      : normalizeRulesToBlocks(state.playerRules);
  }

  host.innerHTML = blockDraftRules.map((b, i) => {
    const def1 = BLOCK_CONDITIONS.find(x => x.type === b.c1Type) || BLOCK_CONDITIONS[0];
    const def2 = BLOCK_CONDITIONS.find(x => x.type === b.c2Type) || BLOCK_CONDITIONS[1];
    return `
      <div class="block-row" data-bi="${i}" style="display:flex;flex-direction:column;gap:6px;background:#fffaf1;border:2px solid #e7d5bc;border-radius:14px;padding:10px 12px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="prio-badge" style="font-size:12.5px;padding:3px 8px;">#${i + 1}</span>
          <span style="font-weight:900;color:#6d28d9;font-size:13.5px;">如果</span>
          <select class="blk-c1" data-bi="${i}" style="padding:5px 7px;border-radius:9px;border:1.5px solid #d4be9e;font-weight:800;font-size:13px;background:#fff;">
            ${BLOCK_CONDITIONS.map(c => `<option value="${c.type}" ${c.type === b.c1Type ? "selected" : ""}>${c.label}</option>`).join("")}
          </select>
          ${def1.hasVal ? `<input type="number" class="blk-v1" data-bi="${i}" min="${def1.min}" max="${def1.max}" value="${b.c1Val}" style="width:62px;padding:4px 6px;border-radius:8px;border:1.5px solid #c4b5fd;font-weight:900;text-align:center;" /><span style="font-size:12.5px;font-weight:800;color:#7a675f;">${def1.unit}</span>` : ""}
          ${b.c1Type !== "always" ? `<button class="btn btn-sm blk-toggle-and" data-bi="${i}" style="padding:3px 8px;font-size:12px;">${b.useAnd ? "− 取消「且」" : "+ 且 (AND)"}</button>` : ""}
        </div>
        ${b.useAnd && b.c1Type !== "always" ? `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-left:34px;">
            <span style="font-weight:900;color:#0284c7;font-size:13px;">并且 (and)</span>
            <select class="blk-c2" data-bi="${i}" style="padding:5px 7px;border-radius:9px;border:1.5px solid #93c5fd;font-weight:800;font-size:13px;background:#fff;">
              ${BLOCK_CONDITIONS.filter(c => c.type !== "always").map(c => `<option value="${c.type}" ${c.type === b.c2Type ? "selected" : ""}>${c.label}</option>`).join("")}
            </select>
            ${def2.hasVal ? `<input type="number" class="blk-v2" data-bi="${i}" min="${def2.min}" max="${def2.max}" value="${b.c2Val}" style="width:62px;padding:4px 6px;border-radius:8px;border:1.5px solid #93c5fd;font-weight:900;text-align:center;" /><span style="font-size:12.5px;font-weight:800;color:#7a675f;">${def2.unit}</span>` : ""}
          </div>
        ` : ""}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding-left:34px;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-weight:900;color:#059669;font-size:13.5px;">→ 那么</span>
            <select class="blk-act" data-bi="${i}" style="padding:5px 8px;border-radius:9px;border:1.5px solid #86efac;font-weight:800;font-size:13px;background:#f0fdf4;">
              ${BLOCK_ACTIONS.map(a => `<option value="${a.type}" ${a.type === b.actType ? "selected" : ""}>${a.label}</option>`).join("")}
            </select>
          </div>
          <div style="display:flex;gap:4px;">
            ${i > 0 ? `<button class="mini-move blk-mv" data-bi="${i}" data-dir="-1" title="上移优先级">▲</button>` : ""}
            ${i < blockDraftRules.length - 1 ? `<button class="mini-move blk-mv" data-bi="${i}" data-dir="1" title="下移优先级">▼</button>` : ""}
            ${blockDraftRules.length > 1 ? `<button class="mini-move blk-del" data-bi="${i}" style="color:#dc2626;" title="删除规则">✕</button>` : ""}
          </div>
        </div>
      </div>
    `;
  }).join("");

  host.querySelectorAll(".blk-c1").forEach(el => {
    el.onchange = () => {
      const i = parseInt(el.dataset.bi, 10);
      const prevType = blockDraftRules[i].c1Type;
      const prevVal = blockDraftRules[i].c1Val;
      const prevAnd = blockDraftRules[i].useAnd;
      blockDraftRules[i].c1Type = el.value;
      const d = BLOCK_CONDITIONS.find(x => x.type === el.value);
      if (d && d.hasVal) blockDraftRules[i].c1Val = d.def;
      if (el.value === "always") blockDraftRules[i].useAnd = false;
      if (!syncBlocksToPlayerRules()) {
        blockDraftRules[i].c1Type = prevType;
        blockDraftRules[i].c1Val = prevVal;
        blockDraftRules[i].useAnd = prevAnd;
        renderBlockEditor();
        sfx.oops();
        return;
      }
      renderBlockEditor(); sfx.eat(false);
    };
  });
  host.querySelectorAll(".blk-v1").forEach(el => {
    el.oninput = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules[i].c1Val = Number(el.value);
      syncBlocksToPlayerRules();
    };
  });
  host.querySelectorAll(".blk-toggle-and").forEach(el => {
    el.onclick = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules[i].useAnd = !blockDraftRules[i].useAnd;
      syncBlocksToPlayerRules(); renderBlockEditor(); sfx.boing();
    };
  });
  host.querySelectorAll(".blk-c2").forEach(el => {
    el.onchange = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules[i].c2Type = el.value;
      const d = BLOCK_CONDITIONS.find(x => x.type === el.value);
      if (d && d.hasVal) blockDraftRules[i].c2Val = d.def;
      syncBlocksToPlayerRules(); renderBlockEditor(); sfx.eat(false);
    };
  });
  host.querySelectorAll(".blk-v2").forEach(el => {
    el.oninput = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules[i].c2Val = Number(el.value);
      syncBlocksToPlayerRules();
    };
  });
  host.querySelectorAll(".blk-act").forEach(el => {
    el.onchange = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules[i].actType = el.value;
      syncBlocksToPlayerRules(); sfx.eat(false);
    };
  });
  host.querySelectorAll(".blk-mv").forEach(el => {
    el.onclick = () => {
      const i = parseInt(el.dataset.bi, 10), d = parseInt(el.dataset.dir, 10), t = i + d;
      if (t < 0 || t >= blockDraftRules.length) return;
      [blockDraftRules[i], blockDraftRules[t]] = [blockDraftRules[t], blockDraftRules[i]];
      syncBlocksToPlayerRules(); renderBlockEditor(); sfx.boing();
    };
  });
  host.querySelectorAll(".blk-del").forEach(el => {
    el.onclick = () => {
      const i = parseInt(el.dataset.bi, 10);
      blockDraftRules.splice(i, 1);
      syncBlocksToPlayerRules(); renderBlockEditor(); sfx.oops();
    };
  });
}

// Pure view switch: NEVER overwrites state.playerRules or calls saveProgress()!
// Last actual edit always remains the authoritative rule set.
function setWorkshopEditorMode(mode) {
  workshopEditorMode = mode;
  const textPane = document.getElementById("ws-text-pane");
  const blockPane = document.getElementById("ws-block-pane");
  const tabText = document.getElementById("tab-ws-text");
  const tabBlocks = document.getElementById("tab-ws-blocks");
  if (!textPane || !blockPane) return;

  if (mode === "blocks") {
    textPane.style.display = "none";
    blockPane.style.display = "flex";
    if (tabBlocks) tabBlocks.className = "btn btn-sm btn-green";
    if (tabText) tabText.className = "btn btn-sm";
    if (state.playerRulesSource === "blocks" && Array.isArray(state.blockDraftRules) && state.blockDraftRules.length) {
      blockConvertBlockedReasons = null;
      blockDraftRules = state.blockDraftRules.map(b => ({ ...b }));
    } else {
      const check = canExpressRulesAsBlocks(state.playerRules);
      if (check.ok) {
        blockConvertBlockedReasons = null;
        blockDraftRules = normalizeRulesToBlocks(state.playerRules);
      } else {
        blockConvertBlockedReasons = check.reasons;
      }
    }
    renderBlockEditor();
    renderWorkshopBrainPreview(state.playerRules);
  } else {
    textPane.style.display = "block";
    blockPane.style.display = "none";
    if (tabText) tabText.className = "btn btn-sm btn-green";
    if (tabBlocks) tabBlocks.className = "btn btn-sm";
    const ta = document.getElementById("strategy-input");
    if (ta) {
      if (state.playerRulesSource === "blocks") {
        state.playerStrategyText = compiledRulesToChineseText(state.playerRules);
      }
      ta.value = state.playerStrategyText || "";
    }
    renderWorkshopBrainPreview(state.playerRules);
  }
}

// -------------------------------------------------------------------------
// 2. AI STRATEGY LAB: HEADLESS MONTE CARLO BATCH SIMULATOR (10 / 30 / 100 RUNS)
// -------------------------------------------------------------------------
function runHeadlessRoyaleTrial({ speciesId, rules, skillTrigger, skillRange, biomeIdx, seed, botProfile = "mixed", totalWarriors = 20 }) {
  return withSavedSimulationState(() => {
    state.headless = true;
    state.mode = "royale";
    state.activeLevelBattle = null;
    resetArenaBase(seed, biomeIdx);
    state.maxMatchTime = 160;
    state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 740, minRadius: 55 };

    const sp = getAnimal(speciesId);
    const botPool = ANIMALS.filter(a => !a.secret);
    const playerW = createWarrior(0, totalWarriors, "实验体", sp.id, sp.stats, "", rules, {
      isPlayer: true, skillTrigger: skillTrigger || sp.skill.bestTrigger, skillRange: skillRange || null
    });
    state.warriors = [playerW];

    for (let i = 1; i < totalWarriors; i++) {
      const bsp = botPool[(i + seed) % botPool.length];
      let strat = BOT_ARCHETYPES[i % BOT_ARCHETYPES.length].strategy;
      if (botProfile === "aggressive") strat = PRESETS.berserker;
      else if (botProfile === "defensive") strat = PRESETS.turtle;
      state.warriors.push(createWarrior(i, totalWarriors, `AI_${i}`, bsp.id, bsp.stats, strat, compileChineseStrategy(strat).rules, {
        isPlayer: false, skillTrigger: bsp.skill.bestTrigger
      }));
    }
    for (let i = 0; i < Math.floor((totalWarriors + 12) * currentBiome().orbDensity); i++) spawnOrb(i < 5);

    // Coarse deterministic physics step (30Hz = 2x faster, still super accurate for batch Monte Carlo)
    const dt = 1 / 30;
    let steps = 0;
    while (state.running && steps < 30 * 160) {
      stepSimulation(dt);
      steps++;
    }

    const ranking = computeMatchRanking();
    const rank = ranking.findIndex(w => w.id === 0) + 1;
    const surv = playerW.alive ? state.time : playerW.deathTime;
    return { rank: rank || totalWarriors, surv, won: rank === 1, top3: rank <= 3, kills: playerW.kills, orbs: playerW.orbsEaten };
  });
}

function openStrategyLabModal() {
  if (typeof isAdvancedUnlocked === "function" && !isAdvancedUnlocked()) {
    showGlobalToast("🔒 请先完成全部 30 关（或等待老师放行）后再进入 AI 策略实验室！");
    sfx.oops();
    return;
  }
  const modal = document.getElementById("lab-modal");
  if (!modal) return;
  const spSel = document.getElementById("lab-species");
  const srIn = document.getElementById("lab-srange");
  if (spSel && !spSel.options.length) {
    spSel.innerHTML = ANIMALS.filter(a => !a.secret).map(a => `<option value="${a.id}">${a.emoji} ${a.name}</option>`).join("");
    spSel.value = state.selectedAnimalId;
    spSel.onchange = () => {
      if (srIn) srIn.value = String(getSpeciesDefaultSkillRange(spSel.value));
    };
  }
  if (srIn && spSel) {
    srIn.value = String(state.playerSkillRange || getSpeciesDefaultSkillRange(spSel.value));
  }
  const bioSel = document.getElementById("lab-biome");
  if (bioSel && !bioSel.options.length) {
    bioSel.innerHTML = BIOMES.map((b, i) => `<option value="${i}">${b.icon} ${b.name}</option>`).join("");
    bioSel.value = String(state.biomeIdx);
  }
  modal.classList.add("open");
  showLabGuide("lab", false);
}

function buildLabSvgChart(rows) {
  if (!rows.length) return "";
  const W = 560, H = 170, padL = 36, padR = 16, padT = 18, padB = 28;
  const maxSurv = Math.max(40, ...rows.map(r => r.avgSurv));
  const maxWin = Math.max(10, ...rows.map(r => r.winRate));
  const bw = (W - padL - padR) / rows.length;
  const bars = rows.map((r, i) => {
    const x = padL + i * bw + bw * 0.16;
    const w = bw * 0.68;
    const h = (r.avgSurv / maxSurv) * (H - padT - padB);
    const y = H - padB - h;
    const wx = padL + i * bw + bw * 0.5;
    const wy = H - padB - (r.winRate / maxWin) * (H - padT - padB);
    return { x, y, w, h, wx, wy, label: r.label, surv: r.avgSurv, win: r.winRate };
  });
  const linePts = bars.map(b => `${b.wx.toFixed(1)},${b.wy.toFixed(1)}`).join(" ");
  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-height:185px;background:#fffaf1;border:2px solid #ecd9be;border-radius:14px;">
      ${bars.map(b => `
        <rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="6" fill="#38bdf8" opacity="0.72" />
        <text x="${b.wx.toFixed(1)}" y="${(b.y - 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0369a1">${b.surv}s</text>
        <text x="${b.wx.toFixed(1)}" y="${H - 9}" text-anchor="middle" font-size="11.5" font-weight="900" fill="#4a3d38">${b.label}</text>
      `).join("")}
      <polyline fill="none" stroke="#ea580c" stroke-width="3" points="${linePts}" />
      ${bars.map(b => `
        <circle cx="${b.wx.toFixed(1)}" cy="${b.wy.toFixed(1)}" r="4.5" fill="#ea580c" stroke="#fff" stroke-width="1.5" />
      `).join("")}
      <text x="${padL}" y="13" font-size="11" font-weight="800" fill="#0369a1">■ 柱状：平均存活(秒)</text>
      <text x="${padL + 150}" y="13" font-size="11" font-weight="800" fill="#ea580c">● 折线：夺冠率(%)</text>
    </svg>
  `;
}

let labRunningToken = 0;

async function runStrategyLabExperiment(mode = "sweep") {
  const out = document.getElementById("lab-result-area");
  if (!out) return;
  const myToken = ++labRunningToken;
  const speciesId = document.getElementById("lab-species").value;
  const biomeIdx = parseInt(document.getElementById("lab-biome").value, 10) || 0;
  const botProfile = document.getElementById("lab-bots").value || "mixed";
  const runs = parseInt(document.getElementById("lab-runs").value, 10) || 10;
  const baseSeed = parseInt(document.getElementById("lab-seed").value, 10) || 202600;
  const fleeHp = parseInt(document.getElementById("lab-flee").value, 10) || 35;
  const chaseHp = parseInt(document.getElementById("lab-chase").value, 10) || 45;
  const skillRange = parseInt(document.getElementById("lab-srange").value, 10) || 240;

  const paintProgress = (done, total) => {
    const pct = Math.min(100, Math.round((done / Math.max(1, total)) * 100));
    out.innerHTML = `
      <div style="padding:16px;text-align:center;">
        <div style="font-weight:900;color:#6d28d9;margin-bottom:8px;">⏳ 正在无动画高速仿真：${done} / ${total} 场（${pct}%）</div>
        <div style="height:12px;background:#efe2ce;border-radius:999px;overflow:hidden;max-width:360px;margin:0 auto;">
          <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#7c3aed,#f59e0b);transition:width 0.1s;"></div>
        </div>
      </div>
    `;
  };
  const yieldFrame = () => new Promise(r => setTimeout(r, 0));

  const t0 = performance.now();
  const rows = [];
  const runBatchGroup = async ({ label, rules, skillTrigger: trig, skillRange: sRange, count, progressOffset, totalMatches, yieldEvery }) => {
    let sumSurv = 0, sumRank = 0, wins = 0, top3 = 0, sumKills = 0, sumOrbs = 0;
    for (let r = 0; r < count; r++) {
      if (myToken !== labRunningToken) return null;
      const res = runHeadlessRoyaleTrial({ speciesId, rules, skillTrigger: trig, skillRange: sRange, biomeIdx, seed: baseSeed + r * 37, botProfile, totalWarriors: 16 });
      sumSurv += res.surv; sumRank += res.rank; if (res.won) wins++; if (res.top3) top3++; sumKills += res.kills; sumOrbs += res.orbs;
      const done = progressOffset + r + 1;
      if (done % yieldEvery === 0 || done === totalMatches) {
        paintProgress(done, totalMatches);
        await yieldFrame();
      }
    }
    return {
      label,
      avgSurv: Number((sumSurv / count).toFixed(1)),
      avgRank: Number((sumRank / count).toFixed(1)),
      top3Rate: Number(((top3 / count) * 100).toFixed(1)),
      winRate: Number(((wins / count) * 100).toFixed(1)),
      avgKills: Number((sumKills / count).toFixed(2)),
      avgOrbs: Number((sumOrbs / count).toFixed(1))
    };
  };

  if (mode === "single") {
    const useWorkshop = document.getElementById("lab-use-ws")?.checked;
    const rules = useWorkshop && state.playerRules && state.playerRules.length
      ? state.playerRules
      : compileChineseStrategy(`涨潮往中间跑，体力不到 ${fleeHp}% 绕边开溜，看到烤鸡优先抢，专挑体力不到 ${chaseHp}% 的追着拍，平时吃草莓长大`).rules;
    const effTrig = useWorkshop ? (state.playerSkillTrigger || "enemy_close") : "enemy_close";
    const effRange = useWorkshop ? (state.playerSkillRange || getSpeciesDefaultSkillRange(speciesId)) : skillRange;
    const row = await runBatchGroup({
      label: useWorkshop ? "我的工坊策略" : `逃${fleeHp}%/追${chaseHp}%`,
      rules, skillTrigger: effTrig, skillRange: effRange,
      count: runs, progressOffset: 0, totalMatches: runs, yieldEvery: 4
    });
    if (!row) return;
    rows.push(row);
  } else {
    const sweepVals = [10, 20, 30, 40, 50, 60];
    const perPoint = Math.min(runs, 30);
    const totalMatches = sweepVals.length * perPoint;
    paintProgress(0, totalMatches);
    await yieldFrame();
    for (let idx = 0; idx < sweepVals.length; idx++) {
      const hp = sweepVals[idx];
      const rules = compileChineseStrategy(`涨潮往中间跑，体力不到 ${hp}% 绕边开溜，看到烤鸡优先抢，专挑体力不到 ${chaseHp}% 的追着拍，平时吃草莓长大`).rules;
      const row = await runBatchGroup({
        label: `${hp}%`,
        rules, skillTrigger: "enemy_close", skillRange,
        count: perPoint, progressOffset: idx * perPoint, totalMatches, yieldEvery: 5
      });
      if (!row) return;
      rows.push(row);
    }
  }

  if (myToken !== labRunningToken) return;
  const elapsed = Math.round(performance.now() - t0);
  const bestSurvRow = [...rows].sort((a, b) => b.avgSurv - a.avgSurv)[0];
  const bestWinRow = [...rows].sort((a, b) => b.winRate - a.winRate)[0];

  const perGroupCount = mode === "sweep" ? Math.min(runs, 30) : runs;
  out.innerHTML = `
    <div style="font-size:13.5px;font-weight:900;color:var(--mint-dark);margin-bottom:4px;">
      ✅ 批量仿真完成（${mode === "sweep" ? `6 组 × 每组 ${perGroupCount} 场 = 共 ${rows.length * perGroupCount} 场` : `单组共 ${perGroupCount} 场`} · 耗时 ${(elapsed / 1000).toFixed(1)}s · 场地：${BIOMES[biomeIdx].icon} ${BIOMES[biomeIdx].name}）
    </div>
    <div style="font-size:12px;color:var(--muted);font-weight:700;margin-bottom:8px;">
      注：批量实验采用 16 兽 30Hz 高速模型用于同条件下相对比较，不替代 60Hz 全班赛精确复现。
    </div>
    ${rows.length > 1 ? buildLabSvgChart(rows) : ""}
    <table style="width:100%;border-collapse:collapse;font-size:13.5px;text-align:center;margin-top:8px;background:#fff;border-radius:12px;overflow:hidden;">
      <thead>
        <tr style="background:#f5ead6;color:#5a4632;">
          <th style="padding:7px;">实验组</th>
          <th style="padding:7px;">平均存活</th>
          <th style="padding:7px;">平均排名</th>
          <th style="padding:7px;">前三率</th>
          <th style="padding:7px;">夺冠率</th>
          <th style="padding:7px;">场均食物</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => `
          <tr style="border-bottom:1px solid #f0e3ce;font-family:var(--mono);font-weight:800;">
            <td style="padding:7px;font-family:inherit;font-weight:900;">${r.label}</td>
            <td style="padding:7px;color:#0369a1;">${r.avgSurv}s</td>
            <td style="padding:7px;">#${r.avgRank}</td>
            <td style="padding:7px;color:#15803d;">${r.top3Rate}%</td>
            <td style="padding:7px;color:#ea580c;">${r.winRate}%</td>
            <td style="padding:7px;color:#7c3aed;">${r.avgOrbs}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    <div style="margin-top:10px;background:#f5f3ff;border:1.5px solid #ddd6fe;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.65;color:#4c1d95;">
      <b>🔬 科学思考讨论题：</b><br/>
      1. 本次实验中，平均存活最长的是 <b>${bestSurvRow.label}</b>（${bestSurvRow.avgSurv}s），夺冠率最高的是 <b>${bestWinRow.label}</b>（${bestWinRow.winRate}%）——为什么两者有时<b>并不是同一个参数</b>？<br/>
      2. 如果把实验次数从 10 次调到 100 次，结果波动会发生什么变化？（大数定律）<br/>
      3. 换到「🌋 甜甜火山岛」或「❄️ 冰激凌雪原」再扫频一次，最优参数会漂移吗？
    </div>
  `;
  sfx.win();
}

// -------------------------------------------------------------------------
// 4. DARWINIAN GENETIC EVOLUTION LAB (True Selection + Crossover + Mutation!)
// -------------------------------------------------------------------------
const evoState = {
  generation: 0,
  biomeIdx: 0,
  population: [], // 30 genomes: { id, speciesId, fleeHp, chaseHp, skillRange, aggressive, fitness }
  history: []     // { gen, biomeIdx, avgFlee, avgChase, avgFit, bestFit, atkRatio, defRatio, balRatio }
};

function createRandomGenome(rng, idx) {
  const pool = ANIMALS.filter(a => !a.secret);
  return {
    id: idx,
    speciesId: pool[Math.floor(rng() * pool.length)].id,
    fleeHp: Math.round(10 + rng() * 65),      // 10..75
    chaseHp: Math.round(15 + rng() * 70),     // 15..85
    skillRange: Math.round(140 + rng() * 220),// 140..360
    kiteBias: rng() < 0.45,
    fitness: 0
  };
}

function genomeToRules(g) {
  const combat = g.kiteBias ? "遇到对手边退边丢球放风筝" : `专挑体力不到 ${g.chaseHp}% 的追着拍`;
  return compileChineseStrategy(`涨潮大圈来了往中间跑，体力不到 ${g.fleeHp}% 就绕边开溜，看到烤鸡优先抢，${combat}，平时吃草莓长大`).rules;
}

function classifyGenomeStyle(g) {
  if (g.fleeHp <= 28 && g.chaseHp >= 50) return "atk";
  if (g.fleeHp >= 46) return "def";
  return "bal";
}

function initEvolutionPopulation(biomeIdx = 0) {
  const rng = createRNG(202699 + Date.now() % 9999);
  evoState.generation = 0;
  evoState.biomeIdx = biomeIdx;
  evoState.population = Array.from({ length: 30 }, (_, i) => createRandomGenome(rng, i));
  evoState.history = [];
  renderEvolutionLabUI();
}

function evaluateAndBreedOneGeneration() {
  if (!evoState.population.length) initEvolutionPopulation(evoState.biomeIdx);
  const gen = evoState.generation + 1;
  const rng = createRNG(90000 + gen * 131 + evoState.biomeIdx * 17);

  withSavedSimulationState(() => {
    state.headless = true;
    state.mode = "royale";
    state.activeLevelBattle = null;

    // Evaluate all 30 genomes across 2 shared-arena tournament heats so fitness is statistically meaningful!
    evoState.population.forEach(g => { g.fitness = 0; });
    for (let heat = 0; heat < 2; heat++) {
      resetArenaBase(50000 + gen * 101 + heat * 37, evoState.biomeIdx);
      state.maxMatchTime = 130;
      state.zone = { x: WORLD_W / 2, y: WORLD_H / 2, radius: 760, minRadius: 55 };
      state.warriors = evoState.population.map((g, idx) => {
        const sp = getAnimal(g.speciesId);
        return createWarrior(idx, 30, `G${gen}_${idx}`, sp.id, sp.stats, "", genomeToRules(g), {
          isPlayer: false, skillTrigger: "enemy_close", skillRange: g.skillRange
        });
      });
      for (let i = 0; i < Math.floor(42 * currentBiome().orbDensity); i++) spawnOrb(i < 6);
      const dt = 1 / 25;
      let steps = 0;
      while (state.running && steps < 25 * 130) { stepSimulation(dt); steps++; }

      const ranking = computeMatchRanking();
      ranking.forEach((w, rIdx) => {
        const g = evoState.population[w.id];
        if (!g) return;
        const surv = w.alive ? state.time : w.deathTime;
        const rankScore = (30 - rIdx) * 3.5;
        g.fitness += surv + rankScore + w.kills * 18 + (rIdx === 0 ? 35 : 0);
      });
    }

    // Record generation stats BEFORE breeding
    const pop = [...evoState.population].sort((a, b) => b.fitness - a.fitness);
    const avgFlee = pop.reduce((s, g) => s + g.fleeHp, 0) / pop.length;
    const avgChase = pop.reduce((s, g) => s + g.chaseHp, 0) / pop.length;
    const avgFit = pop.reduce((s, g) => s + g.fitness, 0) / pop.length;
    let atk = 0, def = 0, bal = 0;
    pop.forEach(g => { const st = classifyGenomeStyle(g); if (st === "atk") atk++; else if (st === "def") def++; else bal++; });

    evoState.generation = gen;
    evoState.history.push({
      gen,
      biomeIdx: evoState.biomeIdx,
      avgFlee: Number(avgFlee.toFixed(1)),
      avgChase: Number(avgChase.toFixed(1)),
      avgFit: Number(avgFit.toFixed(0)),
      bestFit: Number(pop[0].fitness.toFixed(0)),
      bestGenome: { ...pop[0] },
      atkRatio: Math.round((atk / 30) * 100),
      defRatio: Math.round((def / 30) * 100),
      balRatio: Math.round((bal / 30) * 100)
    });

    // Selection (top 9 elites = 30%) + Crossover + Mutation (preserve diversity with 3 fresh random immigrants!)
    const elites = pop.slice(0, 9);
    const nextPop = elites.map((e, i) => ({ ...e, id: i, fitness: 0 }));
    const pool = ANIMALS.filter(a => !a.secret);
    while (nextPop.length < 27) {
      const p1 = elites[Math.floor(rng() * elites.length)];
      const p2 = elites[Math.floor(rng() * elites.length)];
      const mutate = (v, step, lo, hi) => clamp(Math.round(v + (rng() < 0.35 ? (rng() * 2 - 1) * step : 0)), lo, hi);
      nextPop.push({
        id: nextPop.length,
        speciesId: rng() < 0.12 ? pool[Math.floor(rng() * pool.length)].id : (rng() < 0.5 ? p1.speciesId : p2.speciesId),
        fleeHp: mutate(rng() < 0.5 ? p1.fleeHp : p2.fleeHp, 12, 8, 80),
        chaseHp: mutate(rng() < 0.5 ? p1.chaseHp : p2.chaseHp, 14, 10, 85),
        skillRange: mutate(rng() < 0.5 ? p1.skillRange : p2.skillRange, 40, 120, 380),
        kiteBias: rng() < 0.15 ? !p1.kiteBias : (rng() < 0.5 ? p1.kiteBias : p2.kiteBias),
        fitness: 0
      });
    }
    while (nextPop.length < 30) nextPop.push(createRandomGenome(rng, nextPop.length));
    evoState.population = nextPop;
  });
}

function buildEvolutionChartSvg(history) {
  if (!history.length) return `<div style="padding:18px;text-align:center;color:var(--muted);font-weight:800;">点击下方「▶ 演化 +1 代」或「⏩ 连跑 5 代」，观察 30 套随机策略如何通过筛选、交叉与变异自动进化！</div>`;
  const W = 560, H = 175, padL = 36, padR = 16, padT = 22, padB = 26;
  const n = history.length;
  const xOf = (i) => n === 1 ? (W / 2) : padL + (i / (n - 1)) * (W - padL - padR);
  const yOf = (val) => H - padB - (clamp(val, 0, 90) / 90) * (H - padT - padB);
  const fleePts = history.map((h, i) => `${xOf(i).toFixed(1)},${yOf(h.avgFlee).toFixed(1)}`).join(" ");
  const chasePts = history.map((h, i) => `${xOf(i).toFixed(1)},${yOf(h.avgChase).toFixed(1)}`).join(" ");
  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-height:185px;background:#fffaf1;border:2px solid #ecd9be;border-radius:14px;">
      ${[20, 40, 60, 80].map(v => `
        <line x1="${padL}" y1="${yOf(v).toFixed(1)}" x2="${W - padR}" y2="${yOf(v).toFixed(1)}" stroke="#efe2ce" stroke-dasharray="4 3" />
        <text x="${padL - 5}" y="${(yOf(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#8b7e78">${v}%</text>
      `).join("")}
      ${history.map((h, i) => (i > 0 && h.biomeIdx !== history[i - 1].biomeIdx) ? `
        <line x1="${xOf(i).toFixed(1)}" y1="${padT}" x2="${xOf(i).toFixed(1)}" y2="${H - padB}" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 2" />
        <text x="${xOf(i).toFixed(1)}" y="${padT - 5}" text-anchor="middle" font-size="10" font-weight="900" fill="#dc2626">环境突变!</text>
      ` : "").join("")}
      <polyline fill="none" stroke="#0284c7" stroke-width="3" points="${fleePts}" />
      <polyline fill="none" stroke="#ea580c" stroke-width="3" points="${chasePts}" />
      ${history.map((h, i) => `
        <circle cx="${xOf(i).toFixed(1)}" cy="${yOf(h.avgFlee).toFixed(1)}" r="4" fill="#0284c7" />
        <circle cx="${xOf(i).toFixed(1)}" cy="${yOf(h.avgChase).toFixed(1)}" r="4" fill="#ea580c" />
        <text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#4a3d38">G${h.gen}</text>
      `).join("")}
      <text x="${padL}" y="14" font-size="11" font-weight="900" fill="#0284c7">● 种群平均逃跑血线(%)</text>
      <text x="${padL + 160}" y="14" font-size="11" font-weight="900" fill="#ea580c">● 种群平均追击血线(%)</text>
    </svg>
  `;
}

function renderEvolutionLabUI() {
  const area = document.getElementById("evo-lab-body");
  if (!area) return;
  const b = BIOMES[evoState.biomeIdx];
  const latest = evoState.history[evoState.history.length - 1];
  const first = evoState.history[0];
  const champSp = latest ? getAnimal(latest.bestGenome.speciesId) : null;

  area.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#fffaf1;border:2px solid #ecd9be;border-radius:13px;padding:9px 12px;margin-bottom:10px;">
      <span style="font-size:14px;font-weight:900;">🌍 当前演化环境：<b>${b.icon} ${b.name}</b>（已演化 <b>${evoState.generation}</b> 代）</span>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        ${BIOMES.map((bm, i) => `<button class="btn btn-sm ${i === evoState.biomeIdx ? "btn-green" : ""} evo-biome-btn" data-bi="${i}">${bm.icon} ${bm.name}</button>`).join("")}
      </div>
    </div>
    ${buildEvolutionChartSvg(evoState.history)}
    ${latest ? `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px;">
        <div class="award-tile"><div class="num" style="color:#0284c7;">${latest.avgFlee}%</div><div class="lbl">平均逃跑线 (G1:${first.avgFlee}%)</div></div>
        <div class="award-tile"><div class="num" style="color:#ea580c;">${latest.avgChase}%</div><div class="lbl">平均追击线 (G1:${first.avgChase}%)</div></div>
        <div class="award-tile"><div class="num" style="color:#15803d;">${latest.bestFit}</div><div class="lbl">当代最高适应度</div></div>
        <div class="award-tile"><div class="num" style="color:#7c3aed;">${latest.atkRatio}/${latest.balRatio}/${latest.defRatio}%</div><div class="lbl">攻 / 均 / 防 占比</div></div>
      </div>
      <div style="margin-top:10px;background:#ecfdf5;border:1.5px solid #86efac;border-radius:12px;padding:9px 12px;font-size:13.5px;font-weight:800;color:#14532d;">
        🏆 第 ${latest.gen} 代适应度冠军基因：${champSp.emoji} ${champSp.name} · 逃跑血线 <b>${latest.bestGenome.fleeHp}%</b> · 追击线 <b>${latest.bestGenome.chaseHp}%</b> · 技能距离 <b>${latest.bestGenome.skillRange}px</b> · ${latest.bestGenome.kiteBias ? "远程放风筝" : "残血收割"}
      </div>
      <div style="margin-top:8px;font-size:12.8px;color:#5b4b45;line-height:1.55;">
        💡 <b>实验建议：</b>先在「🌿 阳光草坪」连跑 5~10 代，再突然点上方按钮切换到「🌋 甜甜火山岛」继续跑 5 代，观察曲线如何发生剧烈转向——这就是真正的<b>达尔文自然选择（选择 + 遗传 + 变异 + 环境突变）</b>！
      </div>
    ` : ""}
  `;

  area.querySelectorAll(".evo-biome-btn").forEach(btn => {
    btn.onclick = () => {
      evoState.biomeIdx = parseInt(btn.dataset.bi, 10);
      renderEvolutionLabUI();
      sfx.boing();
    };
  });
}

function openEvolutionLabModal() {
  if (typeof isAdvancedUnlocked === "function" && !isAdvancedUnlocked()) {
    showGlobalToast("🔒 请先完成全部 30 关（或等待老师放行）后再进入种群演化实验室！");
    sfx.oops();
    return;
  }
  if (!evoState.population.length) initEvolutionPopulation(state.biomeIdx);
  renderEvolutionLabUI();
  document.getElementById("evo-modal").classList.add("open");
  showLabGuide("evo", false);
}

function runEvoSteps(count = 1) {
  const btn = document.getElementById("btn-evo-step5");
  if (btn) btn.disabled = true;
  setTimeout(() => {
    for (let i = 0; i < count; i++) evaluateAndBreedOneGeneration();
    renderEvolutionLabUI();
    if (btn) btn.disabled = false;
    sfx.win();
  }, 20);
}

// -------------------------------------------------------------------------
// 5. WIRE ALL ADVANCED LAB CONTROLS (invoked once from app.js init())
// -------------------------------------------------------------------------
function bindAdvancedLabControls() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on("tab-ws-text", () => setWorkshopEditorMode("text"));
  on("tab-ws-blocks", () => setWorkshopEditorMode("blocks"));
  on("btn-ws-add-block", () => {
    if (countEffectiveBlockRules(blockDraftRules) >= MAX_STRATEGY_RULES) {
      showWorkshopRuleTip(`⚠️ 规则总数上限为 ${MAX_STRATEGY_RULES} 条（含末条兜底规则），请先删减或合并一条规则后再新增！`);
      sfx.oops();
      return;
    }
    const insertAt = blockDraftRules.length && blockDraftRules[blockDraftRules.length - 1].c1Type === "always"
      ? blockDraftRules.length - 1
      : blockDraftRules.length;
    blockDraftRules.splice(insertAt, 0, {
      id: `blk_${Date.now()}`,
      c1Type: "enemies_near_gte", c1Val: 2,
      useAnd: false, c2Type: "hp_below", c2Val: 50,
      actType: "flee_enemy"
    });
    syncBlocksToPlayerRules(); renderBlockEditor(); sfx.boing();
  });

  // Strategy Lab Modal (launched from Free Workshop advanced strip)
  on("btn-ws-open-lab", openStrategyLabModal);
  on("btn-lab-guide", () => { showLabGuide("lab", true); sfx.boing(); });
  on("btn-lab-close", () => {
    labRunningToken++; // Abort any in-flight Monte Carlo batch immediately!
    document.getElementById("lab-modal").classList.remove("open");
  });
  on("btn-lab-run-single", () => runStrategyLabExperiment("single"));
  on("btn-lab-run-sweep", () => runStrategyLabExperiment("sweep"));

  // Genetic Evolution Modal (launched from Free Workshop advanced strip)
  on("btn-ws-open-evo", openEvolutionLabModal);
  on("btn-evo-guide", () => { showLabGuide("evo", true); sfx.boing(); });
  on("btn-evo-close", () => document.getElementById("evo-modal").classList.remove("open"));
  on("btn-evo-reset", () => { initEvolutionPopulation(evoState.biomeIdx); sfx.boing(); });
  on("btn-evo-step1", () => runEvoSteps(1));
  on("btn-evo-step5", () => runEvoSteps(5));

  // Workshop guide button
  on("btn-ws-guide", () => { showLabGuide("workshop", true); sfx.boing(); });
}
