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
      { icon: "2️⃣", head: "用单步调试抓 Bug", body: "进 6 兽热身或大乱斗时，随时点底栏「🐛 单步调试 / ⏭ 单步 +0.2s」，能实时透视每条规则是被执行还是被前一条截断！" },
      { icon: "3️⃣", head: "换隐藏彩蛋 + 全班开赛", body: "点「🐾 换一只宠物」可体验刚解锁的 6 只隐藏角色（皮卡丘/奥特曼等），调好后点「📤 提交进全班大战」准备 40 人同步决战！" }
    ],
    cta: "✅ 我懂了，开始打造我的冠军 AI！"
  },
  lab: {
    boxId: "lab-guide-box",
    title: "🔬 欢迎解锁【AI 策略实验室】！科学家 3 步做批量对照实验：",
    steps: [
      { icon: "1️⃣", head: "锁定对照变量", body: "先选定动物、实验场地与每组次数（推荐先选 <b>10 次</b>快速看趋势，再改 <b>30 / 100 次</b>验证大数定律）。" },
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

function normalizeRulesToBlocks(rules) {
  const list = Array.isArray(rules) && rules.length ? rules : compileChineseStrategy(PRESETS.reaper).rules;
  return list.map((r, i) => {
    const isAnd = r.condition && r.condition.type === "and" && Array.isArray(r.condition.items);
    const c1 = isAnd ? r.condition.items[0] : (r.condition || { type: "always" });
    const c2 = isAnd && r.condition.items[1] ? r.condition.items[1] : null;
    return {
      id: r.id || `blk_${Date.now()}_${i}`,
      c1Type: c1.type || "always",
      c1Val: c1.value ?? (BLOCK_CONDITIONS.find(x => x.type === c1.type)?.def ?? 35),
      useAnd: Boolean(c2),
      c2Type: c2 ? c2.type : "enemy_near",
      c2Val: c2 ? (c2.value ?? (BLOCK_CONDITIONS.find(x => x.type === c2.type)?.def ?? 200)) : 200,
      actType: r.action?.type || "roam_center"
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
  state.playerRules = blocksToCompiledRules(blockDraftRules);
  state.playerRulesSource = "blocks";
  saveProgress();
  const wrap = document.getElementById("ws-brain-rules");
  if (wrap) {
    wrap.innerHTML = state.playerRules.map(r => `
      <div class="brain-rule">
        <span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span>
        <span style="flex:1;">${escapeHtml(r.label)}</span>
      </div>
    `).join("");
  }
  const tip = document.getElementById("ws-guess-tip");
  if (tip) tip.style.display = "none";
}

function renderBlockEditor() {
  const host = document.getElementById("ws-block-list");
  if (!host) return;
  if (!blockDraftRules.length) blockDraftRules = normalizeRulesToBlocks(state.playerRules);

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
      blockDraftRules[i].c1Type = el.value;
      const d = BLOCK_CONDITIONS.find(x => x.type === el.value);
      if (d && d.hasVal) blockDraftRules[i].c1Val = d.def;
      if (el.value === "always") blockDraftRules[i].useAnd = false;
      syncBlocksToPlayerRules(); renderBlockEditor(); sfx.eat(false);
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
    blockDraftRules = normalizeRulesToBlocks(state.playerRules);
    renderBlockEditor();
    syncBlocksToPlayerRules();
  } else {
    textPane.style.display = "block";
    blockPane.style.display = "none";
    if (tabText) tabText.className = "btn btn-sm btn-green";
    if (tabBlocks) tabBlocks.className = "btn btn-sm";
  }
}

// -------------------------------------------------------------------------
// 2. STEP-BY-STEP ARENA DEBUGGER (Pause & Inspect Live Rule Execution!)
// -------------------------------------------------------------------------
let debugDrawerOpen = false;

function toggleDebugDrawer(forceOpen = null) {
  const drawer = document.getElementById("debug-drawer");
  if (!drawer) return;
  debugDrawerOpen = forceOpen !== null ? forceOpen : !debugDrawerOpen;
  drawer.style.display = debugDrawerOpen ? "flex" : "none";
  if (debugDrawerOpen && state.view === "arena" && !state.matchOver) {
    state.paused = true;
    const pBtn = document.getElementById("btn-pause");
    if (pBtn) pBtn.textContent = "▶ 继续";
  }
  renderDebugDrawer();
}

function stepArenaOnce() {
  if (state.view !== "arena" || state.matchOver) return;
  if (!debugDrawerOpen) toggleDebugDrawer(true);
  state.paused = false;
  for (let k = 0; k < 12; k++) {
    if (state.running && !state.matchOver) stepSimulation(FIXED_DT);
  }
  state.paused = true;
  const pBtn = document.getElementById("btn-pause");
  if (pBtn) pBtn.textContent = "▶ 继续";
  renderArenaCanvas(arenaCanvas, arenaCtx);
  updateArenaHUD();
  renderLeaderboard();
  renderDebugDrawer();
  sfx.eat(false);
}

function renderDebugDrawer() {
  const drawer = document.getElementById("debug-drawer");
  const body = document.getElementById("debug-drawer-body");
  if (!drawer || !body || !debugDrawerOpen) return;

  const target = state.warriors.find(w => w.id === state.inspectedId) || state.warriors.find(w => w.isPlayer) || state.warriors[0];
  if (!target) {
    body.innerHTML = "<div style='color:var(--muted);font-size:13px;'>暂无可观测对象</div>";
    return;
  }
  const snap = target.alive ? target.debugSnapshot : (target.deathSnapshot || target.debugSnapshot);
  if (!snap) {
    body.innerHTML = "<div style='color:var(--muted);font-size:13px;'>点击「⏭ 单步」或运行 1 帧后即可看到完整思考过程！</div>";
    return;
  }

  const deadTag = !target.alive ? `<div style="background:#ffe4e6;color:#be123c;padding:6px 10px;border-radius:10px;font-weight:900;font-size:13px;margin-bottom:8px;">☠️ 死亡前最后一帧快照（被 ${escapeHtml(target.killedBy || "涨潮")} 淘汰）</div>` : "";
  body.innerHTML = `
    ${deadTag}
    <div style="font-size:14px;font-weight:900;color:#6d28d9;margin-bottom:6px;">🧠 正在观测：${escapeHtml(target.name)}（t = ${snap.time}s）</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;font-size:13px;font-weight:800;">
      <div style="background:#fff1f2;padding:6px 8px;border-radius:9px;">❤️ 生命值：<b>${snap.hpPct}%</b></div>
      <div style="background:#fef3c7;padding:6px 8px;border-radius:9px;">⭐ 等级：<b>Lv.${snap.level}</b></div>
      <div style="background:#ede9fe;padding:6px 8px;border-radius:9px;">👾 附近敌人：<b>${snap.enemiesNearCount} 个</b>${snap.nearestDist !== null ? ` (${snap.nearestDist}px)` : ""}</div>
      <div style="background:#ecfdf5;padding:6px 8px;border-radius:9px;">🍓 附近食物：<b>${snap.orbsNearCount} 颗</b></div>
      <div style="background:#e0f2fe;padding:6px 8px;border-radius:9px;">🌊 涨潮状态：<b>${snap.inStorm ? "⚠️ 圈外危险" : "✅ 安全区"}</b></div>
      <div style="background:#faf5ff;padding:6px 8px;border-radius:9px;">⚡ 绝招：<b>${snap.skillReady ? "✅ 就绪" : `冷却 ${snap.skillCd}s`}</b></div>
    </div>
    <div style="font-size:13.5px;font-weight:900;margin-bottom:6px;color:#4a3d38;">📋 程序逐行求值追踪（从上往下）：</div>
    <div style="display:flex;flex-direction:column;gap:5px;">
      ${snap.rules.map(r => {
        const bg = r.status === "exec" ? "#dcfce7" : (r.status === "blocked" ? "#fef3c7" : "#f8f6f2");
        const bd = r.status === "exec" ? "#22c55e" : (r.status === "blocked" ? "#f59e0b" : "#e5dfd5");
        const badge = r.status === "exec"
          ? `<span style="color:#15803d;font-weight:900;">✅ 命中执行</span>`
          : (r.status === "blocked"
            ? `<span style="color:#b45309;font-weight:900;">⚠️ 已成立但被前一条截断！</span>`
            : `<span style="color:#9ca3af;font-weight:700;">⬜ 未成立</span>`);
        return `
          <div style="background:${bg};border:1.5px solid ${bd};border-radius:10px;padding:7px 9px;font-size:12.8px;">
            <div style="font-weight:900;color:#2b2122;">#${r.priority} ${escapeHtml(r.label)}</div>
            <div style="margin-top:3px;">${badge}</div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

// -------------------------------------------------------------------------
// 3. AI STRATEGY LAB: HEADLESS MONTE CARLO BATCH SIMULATOR (10 / 30 / 100 RUNS)
// -------------------------------------------------------------------------
function runHeadlessRoyaleTrial({ speciesId, rules, skillTrigger, skillRange, biomeIdx, seed, botProfile = "mixed", totalWarriors = 20 }) {
  const saved = {
    headless: state.headless,
    mode: state.mode,
    activeLevelBattle: state.activeLevelBattle,
    biomeIdx: state.biomeIdx,
    running: state.running,
    paused: state.paused,
    matchOver: state.matchOver,
    warriors: state.warriors,
    orbs: state.orbs,
    bullets: state.bullets,
    eliminationsOrder: state.eliminationsOrder,
    time: state.time,
    maxMatchTime: state.maxMatchTime,
    zone: state.zone,
    seed: state.seed,
    rng: state.rng
  };

  try {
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

    const alive = state.warriors.filter(w => w.alive).sort((a, b) => (b.kills * 100 + b.hp) - (a.kills * 100 + a.hp));
    const ranking = [...alive, ...[...state.eliminationsOrder].reverse()];
    const rank = ranking.findIndex(w => w.id === 0) + 1;
    const surv = playerW.alive ? state.time : playerW.deathTime;
    return { rank: rank || totalWarriors, surv, won: rank === 1, top3: rank <= 3, kills: playerW.kills, orbs: playerW.orbsEaten };
  } finally {
    Object.assign(state, saved);
  }
}

function openStrategyLabModal() {
  const modal = document.getElementById("lab-modal");
  if (!modal) return;
  const spSel = document.getElementById("lab-species");
  if (spSel && !spSel.options.length) {
    spSel.innerHTML = ANIMALS.filter(a => !a.secret).map(a => `<option value="${a.id}">${a.emoji} ${a.name}</option>`).join("");
    spSel.value = state.selectedAnimalId;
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

  if (mode === "single") {
    const useWorkshop = document.getElementById("lab-use-ws")?.checked;
    const rules = useWorkshop && state.playerRules && state.playerRules.length
      ? state.playerRules
      : compileChineseStrategy(`涨潮往中间跑，体力不到 ${fleeHp}% 绕边开溜，看到烤鸡优先抢，专挑体力不到 ${chaseHp}% 的追着拍，平时吃草莓长大`).rules;
    let sumSurv = 0, sumRank = 0, wins = 0, top3 = 0, sumKills = 0, sumOrbs = 0;
    for (let r = 0; r < runs; r++) {
      if (myToken !== labRunningToken) return;
      const res = runHeadlessRoyaleTrial({ speciesId, rules, skillTrigger: "enemy_close", skillRange, biomeIdx, seed: baseSeed + r * 37, botProfile, totalWarriors: 16 });
      sumSurv += res.surv; sumRank += res.rank; if (res.won) wins++; if (res.top3) top3++; sumKills += res.kills; sumOrbs += res.orbs;
      if ((r + 1) % 4 === 0 || r === runs - 1) { paintProgress(r + 1, runs); await yieldFrame(); }
    }
    rows.push({
      label: useWorkshop ? "我的工坊策略" : `逃${fleeHp}%/追${chaseHp}%`,
      avgSurv: Number((sumSurv / runs).toFixed(1)),
      avgRank: Number((sumRank / runs).toFixed(1)),
      top3Rate: Number(((top3 / runs) * 100).toFixed(1)),
      winRate: Number(((wins / runs) * 100).toFixed(1)),
      avgKills: Number((sumKills / runs).toFixed(2)),
      avgOrbs: Number((sumOrbs / runs).toFixed(1))
    });
  } else {
    const sweepVals = [10, 20, 30, 40, 50, 60];
    const perPoint = Math.min(runs, 30);
    const totalMatches = sweepVals.length * perPoint;
    let finished = 0;
    paintProgress(0, totalMatches);
    await yieldFrame();
    for (const hp of sweepVals) {
      const rules = compileChineseStrategy(`涨潮往中间跑，体力不到 ${hp}% 绕边开溜，看到烤鸡优先抢，专挑体力不到 ${chaseHp}% 的追着拍，平时吃草莓长大`).rules;
      let sumSurv = 0, sumRank = 0, wins = 0, top3 = 0, sumKills = 0, sumOrbs = 0;
      for (let r = 0; r < perPoint; r++) {
        if (myToken !== labRunningToken) return;
        const res = runHeadlessRoyaleTrial({ speciesId, rules, skillTrigger: "enemy_close", skillRange, biomeIdx, seed: baseSeed + r * 37, botProfile, totalWarriors: 16 });
        sumSurv += res.surv; sumRank += res.rank; if (res.won) wins++; if (res.top3) top3++; sumKills += res.kills; sumOrbs += res.orbs;
        finished++;
        if (finished % 5 === 0 || finished === totalMatches) { paintProgress(finished, totalMatches); await yieldFrame(); }
      }
      rows.push({
        label: `${hp}%`,
        avgSurv: Number((sumSurv / perPoint).toFixed(1)),
        avgRank: Number((sumRank / perPoint).toFixed(1)),
        top3Rate: Number(((top3 / perPoint) * 100).toFixed(1)),
        winRate: Number(((wins / perPoint) * 100).toFixed(1)),
        avgKills: Number((sumKills / perPoint).toFixed(2)),
        avgOrbs: Number((sumOrbs / perPoint).toFixed(1))
      });
    }
  }

  if (myToken !== labRunningToken) return;
  const elapsed = Math.round(performance.now() - t0);
  const bestSurvRow = [...rows].sort((a, b) => b.avgSurv - a.avgSurv)[0];
  const bestWinRow = [...rows].sort((a, b) => b.winRate - a.winRate)[0];

  out.innerHTML = `
    <div style="font-size:13.5px;font-weight:900;color:var(--mint-dark);margin-bottom:8px;">
      ✅ 批量仿真完成（共 ${mode === "sweep" ? rows.length * Math.min(runs, 30) : runs} 场对局 · 耗时 ${(elapsed / 1000).toFixed(1)}s · 场地：${BIOMES[biomeIdx].icon} ${BIOMES[biomeIdx].name}）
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

  // Save current arena state cleanly
  const saved = {
    headless: state.headless, mode: state.mode, activeLevelBattle: state.activeLevelBattle,
    biomeIdx: state.biomeIdx, running: state.running, paused: state.paused, matchOver: state.matchOver,
    warriors: state.warriors, orbs: state.orbs, bullets: state.bullets,
    eliminationsOrder: state.eliminationsOrder, time: state.time, maxMatchTime: state.maxMatchTime,
    zone: state.zone, seed: state.seed, rng: state.rng
  };

  try {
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

      const alive = state.warriors.filter(w => w.alive).sort((a, b) => (b.kills * 100 + b.hp) - (a.kills * 100 + a.hp));
      const ranking = [...alive, ...[...state.eliminationsOrder].reverse()];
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
  } finally {
    Object.assign(state, saved);
  }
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
// 5. WIRE ALL NEW LABS & DEBUGGER CONTROLS ON LOAD
// -------------------------------------------------------------------------
(function bindAdvancedLabControls() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on("tab-ws-text", () => setWorkshopEditorMode("text"));
  on("tab-ws-blocks", () => setWorkshopEditorMode("blocks"));
  on("btn-ws-add-block", () => {
    blockDraftRules.splice(Math.max(0, blockDraftRules.length - 1), 0, {
      id: `blk_${Date.now()}`,
      c1Type: "enemies_near_gte", c1Val: 2,
      useAnd: false, c2Type: "hp_below", c2Val: 50,
      actType: "flee_enemy"
    });
    syncBlocksToPlayerRules(); renderBlockEditor(); sfx.boing();
  });

  // Arena Step Debugger
  on("btn-debug-toggle", () => toggleDebugDrawer());
  on("btn-debug-step", () => stepArenaOnce());
  on("btn-debug-close", () => toggleDebugDrawer(false));

  // Strategy Lab Modal
  on("btn-open-lab", openStrategyLabModal);
  on("btn-ws-open-lab", openStrategyLabModal);
  on("btn-lab-guide", () => { showLabGuide("lab", true); sfx.boing(); });
  on("btn-lab-close", () => document.getElementById("lab-modal").classList.remove("open"));
  on("btn-lab-run-single", () => runStrategyLabExperiment("single"));
  on("btn-lab-run-sweep", () => runStrategyLabExperiment("sweep"));

  // Genetic Evolution Modal
  on("btn-open-evo", openEvolutionLabModal);
  on("btn-ws-open-evo", openEvolutionLabModal);
  on("btn-evo-guide", () => { showLabGuide("evo", true); sfx.boing(); });
  on("btn-evo-close", () => document.getElementById("evo-modal").classList.remove("open"));
  on("btn-evo-reset", () => { initEvolutionPopulation(evoState.biomeIdx); sfx.boing(); });
  on("btn-evo-step1", () => runEvoSteps(1));
  on("btn-evo-step5", () => runEvoSteps(5));

  // Workshop guide button
  on("btn-ws-guide", () => { showLabGuide("workshop", true); sfx.boing(); });
})();
