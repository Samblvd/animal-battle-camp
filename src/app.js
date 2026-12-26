// =========================================================================
// 5. 30-LEVEL SCIENCE CAMP CONTROLLER + AUTO-SAVE + FREE WORKSHOP & ROYALE
// =========================================================================
const arenaCanvas = document.getElementById("arena-canvas");
const arenaCtx = arenaCanvas.getContext("2d");
const dossierCanvas = document.getElementById("dossier-canvas");
const dossierCtx = dossierCanvas.getContext("2d");

let classroomUnlockAll = false;
let classroomTeacherBossUnlocked = false;
let classroomPausedByTeacher = false;
let lastForceLevelSeq = 0;
let lastForceBiomeSeq = 0;
let lastHandledMatchId = null;
let fetchingMatchId = null;
let classroomPollTimer = null;
let classroomPollInFlight = false;
let matchJoinNeedsReauth = false;
let pendingSubmitPetAfterReauth = false;
let teacherSelectedBiomeIdx = 0;
let lastResultCodeFn = null;
let lastPeekCodeFn = null;
let lastBiomeCodeFn = null;

function updatePlatformUI() {
  const loginBtn = document.getElementById("btn-platform-login");
  const teacherBtn = document.getElementById("btn-teacher-board");
  const aiBtn = document.getElementById("btn-ws-ai-translate");
  const subBtn = document.getElementById("btn-ws-submit-pet");
  if (!IS_HTTP_SERVER) return;

  if (loginBtn) {
    if (platformSession.hosted && !platformSession.loggedIn) {
      loginBtn.style.display = "inline-flex";
      loginBtn.textContent = "👤 学生登录";
    } else if (platformSession.loggedIn && platformSession.student) {
      loginBtn.style.display = "inline-flex";
      loginBtn.textContent = `👤 ${platformSession.student.name}`;
      loginBtn.className = "btn btn-sm";
    } else {
      loginBtn.style.display = "none";
    }
  }
  if (teacherBtn) teacherBtn.style.display = platformSession.isTeacher ? "inline-flex" : "none";
  if (aiBtn) aiBtn.style.display = (platformSession.aiEnabled && platformSession.loggedIn) ? "inline-flex" : "none";
  if (subBtn) subBtn.style.display = "inline-flex";
  const leagueBtn = document.getElementById("btn-ws-open-league");
  if (leagueBtn) leagueBtn.style.display = (IS_HTTP_SERVER && platformSession.loggedIn) ? "inline-flex" : "none";
  updateHeaderBar();
  startClassroomPoller();
}

let globalToastTimer = null;
function showGlobalToast(msg) {
  let el = document.getElementById("global-classroom-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "global-classroom-toast";
    el.style.cssText =
      "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:9999;" +
      "background:linear-gradient(90deg,#6d28d9,#d97706);color:#fff;font-weight:900;font-size:15px;" +
      "padding:10px 22px;border-radius:999px;box-shadow:0 8px 24px rgba(109,40,217,0.35);" +
      "border:2px solid #fde68a;pointer-events:none;transition:opacity 0.25s ease;";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = "1";
  clearTimeout(globalToastTimer);
  globalToastTimer = setTimeout(() => { el.style.opacity = "0"; }, 4500);
}

let activePetPickerRepaint = null;

async function pollClassroomState() {
  if (!IS_HTTP_SERVER || typeof fetch !== "function" || classroomPollInFlight) return;
  classroomPollInFlight = true;
  try {
    const res = await fetch("./api/match/current", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    let uiDirty = false;
    if (Boolean(data.unlockAll) !== classroomUnlockAll) {
      classroomUnlockAll = Boolean(data.unlockAll);
      updateHeaderBar();
      uiDirty = true;
      if (classroomUnlockAll) {
        showGlobalToast("🔓 老师已全班放行！所有关卡与 6 只隐藏彩蛋角色已解锁！");
        sfx.win();
      }
    }
    if (Boolean(data.teacherBossUnlocked) !== classroomTeacherBossUnlocked) {
      classroomTeacherBossUnlocked = Boolean(data.teacherBossUnlocked);
      uiDirty = true;
      if (classroomTeacherBossUnlocked) {
        showGlobalToast("👑 老师已解锁终极彩蛋：李老师 & 孙老师！快去选角体验！");
        if (typeof showBanner === "function" && state.view === "arena") {
          showBanner("👑 老师已解锁终极隐藏角色：李老师 & 孙老师！快去「换宠物」体验！");
        }
        sfx.win();
      }
    }
    if (uiDirty) {
      if (state.view === "level" && state.currentLevelId === 1) renderCurrentLevel();
      const pickerModal = document.getElementById("pet-picker-modal");
      if (pickerModal && pickerModal.classList.contains("open") && activePetPickerRepaint) {
        activePetPickerRepaint();
      }
    }
    // Teacher Classroom Pause / Resume (only blocks non-teacher students!)
    const pausedNow = Boolean(data.classroomPaused);
    if (pausedNow !== classroomPausedByTeacher) {
      classroomPausedByTeacher = pausedNow;
      const ov = document.getElementById("teacher-pause-overlay");
      if (ov && !platformSession.isTeacher) {
        ov.classList.toggle("open", pausedNow);
        if (state.view === "arena" && !state.matchOver) state.paused = pausedNow;
      }
    }
    // Teacher Jump Whole Class to Specific Level
    if (data.forceLevelSeq && data.forceLevelSeq !== lastForceLevelSeq && data.forceLevelId) {
      const isFresh = lastForceLevelSeq !== 0 || (Date.now() - Number(data.forceLevelSeq) < 25000);
      lastForceLevelSeq = data.forceLevelSeq;
      if (isFresh && !platformSession.isTeacher) {
        // Jump student to the teacher-selected level WITHOUT auto-unlocking advanced labs/workshop!
        openLevel(Number(data.forceLevelId), true);
        showGlobalToast(`📍 老师已带领全班统一跳转到 第 ${data.forceLevelId} 关！`);
      }
    }
    // Teacher Sync Experimental Biome -> pop Biome Feature Briefing Modal to ALL students!
    if (data.forceBiomeSeq && data.forceBiomeSeq !== lastForceBiomeSeq && typeof data.forceBiomeIdx === "number") {
      const isFresh = lastForceBiomeSeq !== 0 || (Date.now() - Number(data.forceBiomeSeq) < 25000);
      lastForceBiomeSeq = data.forceBiomeSeq;
      if (isFresh) {
        state.biomeIdx = clamp(data.forceBiomeIdx, 0, BIOMES.length - 1);
        const bm = BIOMES[state.biomeIdx];
        showGlobalToast(`🌍 老师已统一切换场地：${bm.icon} ${bm.name}（${bm.shortRule}）`);
        if (typeof showBiomeBriefModal === "function") {
          showBiomeBriefModal(state.biomeIdx, { mode: "announce" });
        }
      }
    }
    // Authenticated one-shot match fetch: retry transient errors within 60s, launch at most once!
    const meta = data.matchMeta;
    if (meta && meta.matchId && meta.matchId !== lastHandledMatchId && meta.matchId !== fetchingMatchId) {
      const ageMs = Date.now() - (Number(meta.startedAt) || 0);
      if (ageMs > 60000) {
        lastHandledMatchId = meta.matchId;
      } else if (platformSession.loggedIn && ageMs >= -5000) {
        fetchingMatchId = meta.matchId;
        try {
          const mRes = await fetch(`./api/match/data?matchId=${encodeURIComponent(meta.matchId)}`, { credentials: "same-origin", cache: "no-store" });
          if (mRes.ok) {
            matchJoinNeedsReauth = false;
            const { match } = await mRes.json();
            if (match && match.matchId === meta.matchId && lastHandledMatchId !== meta.matchId) {
              lastHandledMatchId = meta.matchId;
              launchSynchronizedRoyale(match);
            }
          } else if (mRes.status === 401) {
            matchJoinNeedsReauth = true;
            showPlatformBoundary(
              "🔥 老师已开启全班同步开赛！你的 15 分钟登录凭据已到期，请点击右侧按钮续期后立即自动进场！",
              { label: "🔑 一键续期并同步进场", onClick: () => requestPlatformLogin() }
            );
            showGlobalToast("🔥 老师已开赛！请点击顶部「一键续期并同步进场」立刻加入全班大乱斗！");
          }
        } finally {
          if (fetchingMatchId === meta.matchId) fetchingMatchId = null;
        }
      }
    }
  } catch (_) {} finally {
    classroomPollInFlight = false;
  }
}

function startClassroomPoller() {
  if (!IS_HTTP_SERVER || classroomPollTimer) return;
  pollClassroomState();
  classroomPollTimer = setInterval(pollClassroomState, 2000);
}

let biomeBriefTimer = null;
function closeBiomeBriefModal(unpauseArena = false) {
  clearInterval(biomeBriefTimer);
  biomeBriefTimer = null;
  const modal = document.getElementById("biome-brief-modal");
  if (modal) modal.classList.remove("open");
  if (unpauseArena && state.view === "arena" && !state.matchOver && !classroomPausedByTeacher) {
    state.paused = false;
    const pBtn = document.getElementById("btn-pause");
    if (pBtn) pBtn.textContent = "⏸ 暂停";
  }
}

function showBiomeBriefModal(biomeIdx, opts = {}) {
  const b = BIOMES[clamp(Number(biomeIdx) || 0, 0, BIOMES.length - 1)];
  const mode = opts.mode || "announce"; // "announce" | "sync_start" | "free_start"
  const modal = document.getElementById("biome-brief-modal");
  if (!modal) return;
  clearInterval(biomeBriefTimer);
  biomeBriefTimer = null;

  const badgeEl = document.getElementById("bb-badge");
  const emojiEl = document.getElementById("bb-emoji");
  const titleEl = document.getElementById("bb-title");
  const traitsEl = document.getElementById("bb-traits");
  const tipEl = document.getElementById("bb-tip");
  const cdEl = document.getElementById("bb-countdown");
  const btnEl = document.getElementById("bb-action-btn");

  if (badgeEl) {
    badgeEl.textContent = mode === "sync_start"
      ? `🔥 全班同步开赛 · 第 ${opts.round || 1} 轮场地特性`
      : mode === "free_start"
        ? "🏆 本班纯真人乱斗 · 场地特性速览"
        : "🌍 老师统一切换新场地 · 特性公告";
  }
  if (emojiEl) emojiEl.textContent = b.icon;
  if (titleEl) titleEl.textContent = `${b.name}`;
  if (traitsEl) {
    const list = Array.isArray(b.traits) && b.traits.length ? b.traits : [b.shortRule];
    traitsEl.innerHTML = list.map(t => `
      <div style="padding:9px 12px;border-radius:12px;background:#fff;border:2px solid #f2dfb8;font-size:15px;font-weight:900;color:#3d2f2e;box-shadow:0 2px 6px rgba(180,120,40,0.08);">${escapeHtml(t)}</div>
    `).join("");
  }
  if (tipEl) tipEl.innerHTML = `💡 <b>备战建议：</b>${escapeHtml(b.tacticTip || b.desc || "")}`;

  modal.classList.add("open");

  if (mode === "sync_start") {
    state.paused = true;
    let sec = 4;
    if (cdEl) cdEl.textContent = `⏱️ 全班同步读图倒计时：${sec} 秒后同时开打！`;
    if (btnEl) { btnEl.style.display = "none"; btnEl.onclick = null; }
    biomeBriefTimer = setInterval(() => {
      sec--;
      if (sec <= 0) {
        closeBiomeBriefModal(true);
      } else if (cdEl) {
        cdEl.textContent = `⏱️ 全班同步读图倒计时：${sec} 秒后同时开打！`;
      }
    }, 1000);
  } else if (mode === "free_start") {
    state.paused = true;
    let sec = 5;
    if (cdEl) cdEl.textContent = `（${sec} 秒后自动开打，也可直接点下方按钮开战）`;
    if (btnEl) {
      btnEl.style.display = "inline-flex";
      btnEl.textContent = "🚀 看懂特性，立刻开打！";
      btnEl.onclick = () => closeBiomeBriefModal(true);
    }
    biomeBriefTimer = setInterval(() => {
      sec--;
      if (sec <= 0) {
        closeBiomeBriefModal(true);
      } else if (cdEl) {
        cdEl.textContent = `（${sec} 秒后自动开打，也可直接点下方按钮开战）`;
      }
    }, 1000);
  } else {
    if (cdEl) cdEl.textContent = "";
    if (btnEl) {
      btnEl.style.display = "inline-flex";
      btnEl.textContent = "✅ 收到！去调整我的策略";
      btnEl.onclick = () => closeBiomeBriefModal(false);
    }
  }
}

function launchSynchronizedRoyale(syncMatch) {
  // Pause any in-progress chapter review and dismiss all modals so nothing blocks the live match!
  if (typeof pauseStageReviewForMatch === "function") pauseStageReviewForMatch();
  ["result-modal", "map-modal", "code-modal", "teacher-modal", "pet-picker-modal", "biome-modal", "lab-modal", "evo-modal", "teacher-key-modal", "challenges-modal", "league-modal", "biome-brief-modal"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
  });

  switchView("arena");
  document.body.classList.remove("mode-compact");
  setupRoyaleMatch(state.playerName, false, [], syncMatch, platformSession.userKey);

  const b = currentBiome();
  const totalCnt = state.warriors.length;
  document.getElementById("btn-speed").textContent = "⚡ 1x";
  document.getElementById("btn-pause").textContent = "⏸ 暂停";
  document.getElementById("hud-biome").textContent = `${b.icon} ${b.name} · ${b.shortRule}`;
  document.getElementById("hud-mode-tag").textContent = `🔥 全班同步第${syncMatch.round || 1}轮`;
  document.getElementById("btn-arena-switch-pet").style.display = isAdvancedUnlocked() ? "inline-flex" : "none";
  document.getElementById("btn-arena-next-biome").style.display = platformSession.isTeacher ? "inline-flex" : "none";
  document.getElementById("btn-arena-award").style.display = isAdvancedUnlocked() ? "inline-flex" : "none";

  addFeed(`🔥 老师开启了本班纯真人同步乱斗（共 ${totalCnt} 位本班同学 · ${b.icon}${b.name}：${b.shortRule}）！`, "storm");
  showBanner(`🔥 ${b.icon} ${b.name} · ${b.shortRule}`);
  sfx.win();
  updateArenaHUD();
  renderLeaderboard();
  showBiomeBriefModal(state.biomeIdx, { mode: "sync_start", round: syncMatch.round || 1 });
}

async function fetchClassRoster() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  try {
    const res = await fetch("./api/class-roster", { credentials: "same-origin", cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      cachedClassRoster = Array.isArray(data.roster) ? data.roster : [];
    }
  } catch (_) {}
}

async function submitPetToClass() {
  const st = document.getElementById("ws-sync-status");
  if (platformSession.hosted && !platformSession.loggedIn) {
    pendingSubmitPetAfterReauth = true;
    requestPlatformLogin();
    if (st) st.textContent = "🔑 请先完成学生登录，登录成功后会自动为你提交参战！";
    showGlobalToast("🔑 请先完成学生登录，登录后会自动提交萌兽参战！");
    return;
  }
  if (!isPlatformWriteReady()) {
    showPlatformBoundary("账号记录尚未就绪，请等待加载完成；读取失败时请点击重试。");
    if (st) st.textContent = "⏳ 账号记录加载中，暂未提交，请稍候重试。";
    return;
  }
  if (state.workshopRuleLimitExceeded || (Array.isArray(state.playerRules) && state.playerRules.length > MAX_STRATEGY_RULES)) {
    if (st) st.textContent = `⚠️ 规则总数超过上限 ${MAX_STRATEGY_RULES} 条（含末条兜底），请精简后再提交参赛！`;
    sfx.oops();
    return;
  }
  if (state.playerRulesSource === "local" && (!state.playerRules || !state.playerRules.length)) {
    compileWorkshopStrategy(true, true);
  }
  if (Array.isArray(state.playerRules) && state.playerRules.length > MAX_STRATEGY_RULES) {
    if (st) st.textContent = `⚠️ 规则总数超过上限 ${MAX_STRATEGY_RULES} 条（含末条兜底），请精简后再提交参赛！`;
    sfx.oops();
    return;
  }
  if (st) st.textContent = "⏳ 正在提交参战作品...";
  try {
    const res = await fetch("./api/submit-pet", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        petName: state.playerName,
        speciesId: state.selectedAnimalId,
        strategyText: state.playerStrategyText,
        compiledRules: state.playerRules,
        skillTrigger: state.playerSkillTrigger,
        skillRange: state.playerSkillRange || null,
        completedCount: state.completedLevels.length
      })
    });
    if (res.status === 401) {
      pendingSubmitPetAfterReauth = true;
      showPlatformBoundary(
        "🔑 登录凭据已满 15 分钟过期，本次提交尚未入库！点击右侧续期后会自动为你重新提交参战！",
        { label: "🔑 一键续期并自动提交", onClick: () => requestPlatformLogin() }
      );
      requestPlatformLogin();
      if (st) st.textContent = "🔑 登录凭据已过期（15 分钟自动到期），续期完成后会自动为你重新提交！";
      showGlobalToast("🔑 凭据已过期，请点击续期，完成后会自动重新提交参战！");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      pendingSubmitPetAfterReauth = false;
      const cnt = Number.isFinite(Number(data.rosterCount)) ? Number(data.rosterCount) : null;
      const pCnt = Number.isFinite(Number(data.participantCount)) ? Number(data.participantCount) : null;
      const who = data.studentName ? `${data.studentName} · ${state.playerName}` : state.playerName;
      const cls = data.className ? `【${data.className}】` : "本班";
      const countText = cnt !== null
        ? (pCnt !== null ? `（已提交 ${cnt} 只 / 本班可参战 ${pCnt} 人）` : `（当前本班已提交 ${cnt} 只）`)
        : "";
      const okMsg = `✅ 已将「${who}」提交至${cls}${countText}！`;
      if (st) st.textContent = okMsg;
      showGlobalToast(okMsg);
      sfx.win();
    } else {
      if (st) st.textContent = `⚠️ 提交未成功（HTTP ${res.status}：${data.error || "服务繁忙"}），请稍后点击重试。`;
      sfx.oops();
    }
  } catch (_) {
    if (st) st.textContent = "⚠️ 网络异常，参战作品尚未提交，请恢复连接后重新点击「提交进全班大战」。";
    sfx.oops();
  }
}

async function translateWithBackendAI() {
  const st = document.getElementById("ws-sync-status");
  if (platformSession.hosted && !platformSession.loggedIn) {
    requestPlatformLogin();
    if (st) st.textContent = "请先登录学生账号再使用平台 AI 翻译！";
    return;
  }
  if (!isPlatformWriteReady()) {
    showPlatformBoundary("请等待账号记录加载完成后再使用 AI 翻译。");
    return;
  }
  const text = (document.getElementById("strategy-input").value || "").trim();
  if (!text) return;
  if (st) st.textContent = "🤖 正在请平台后端 AI 深度理解你的花式大白话...";
  try {
    const res = await fetch("./api/ai/translate", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ strategyText: text, speciesName: getAnimal(state.selectedAnimalId).name })
    });
    if (res.status === 401) { requestPlatformLogin(); return; }
    const data = await res.json();
    if (!res.ok || !Array.isArray(data.rules)) {
      compileWorkshopStrategy();
      if (st) st.textContent = `🛡️ ${data.error || "平台 AI 未开启，已自动使用本地极速引擎解析！"}`;
      return;
    }
    if (data.rules.length > MAX_STRATEGY_RULES) {
      if (st) st.textContent = `⚠️ AI 返回了 ${data.rules.length} 条规则，超过上限 ${MAX_STRATEGY_RULES} 条，请精简中文描述后重试！`;
      sfx.oops();
      return;
    }
    state.workshopRuleLimitExceeded = false;
    state.playerRules = data.rules.map((r, i) => ({
      id: `ai_${i}`, priority: i + 1, condition: r.condition, action: r.action, label: r.label, sourceText: "AI翻译"
    }));
    state.playerRulesSource = "ai";
    state.playerStrategyText = text;
    state.blockDraftRules = [];
    if (typeof resetBlockDraftCache === "function") resetBlockDraftCache([]);
    if (data.skillTrigger && SKILL_TRIGGER_MODES[data.skillTrigger]) {
      state.playerSkillTrigger = data.skillTrigger;
    }
    saveProgress();
    document.getElementById("ws-brain-rules").innerHTML = state.playerRules.map(r => `
      <div class="brain-rule"><span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span><span>${escapeHtml(r.label)}</span></div>
    `).join("");
    if (st) st.textContent = `✨ 平台 AI 翻译成功（${state.playerRules.length} 条规则）${data.coachTip ? " · " + data.coachTip : ""}`;
    sfx.win();
  } catch (_) {
    compileWorkshopStrategy();
    if (st) st.textContent = "🛡️ AI 连接超时，已自动无缝降级为本地确定性解析！";
  }
}

let teacherBoardAutoTimer = null;
function stopTeacherDashboardAutoRefresh() {
  if (teacherBoardAutoTimer) {
    clearInterval(teacherBoardAutoTimer);
    teacherBoardAutoTimer = null;
  }
}

async function openTeacherDashboard(silent = false) {
  const modal = document.getElementById("teacher-modal");
  const body = document.getElementById("teacher-board-body");
  if (!silent) {
    body.innerHTML = "<div style='padding:16px;text-align:center;font-weight:800;'>⏳ 正在读取全班闯关数据...</div>";
  }
  modal.classList.add("open");
  if (IS_HTTP_SERVER && !teacherBoardAutoTimer) {
    teacherBoardAutoTimer = setInterval(() => {
      if (modal.classList.contains("open")) openTeacherDashboard(true);
      else stopTeacherDashboardAutoRefresh();
    }, 6000);
  }

  const paintBiomes = () => {
    const wrap = document.getElementById("teacher-biome-picks");
    if (!wrap) return;
    const curB = BIOMES[teacherSelectedBiomeIdx] || BIOMES[0];
    wrap.innerHTML = BIOMES.map((b, i) => `
      <button class="btn btn-sm ${i === teacherSelectedBiomeIdx ? "btn-green" : ""}" data-bi="${i}" title="${escapeHtml(b.shortRule)}">${b.icon} ${b.name}</button>
    `).join("") + `<div style="width:100%;margin-top:4px;font-size:12.5px;font-weight:800;color:#92400e;">✨ 当前场地特性：${escapeHtml(curB.shortRule)}</div>`;
    wrap.querySelectorAll("button").forEach(btn => {
      btn.onclick = () => { teacherSelectedBiomeIdx = parseInt(btn.dataset.bi, 10); paintBiomes(); sfx.eat(false); };
    });
  };
  if (!silent) paintBiomes();

  try {
    const res = await fetch("./api/teacher/summary", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) {
      stopTeacherDashboardAutoRefresh();
      body.innerHTML = res.status === 403
        ? "<div class='mission-banner feedback-err'>⚠️ 当前页面教师会话已过期或未处于教师入口。请按 <b>Cmd+R / F5 刷新外层页面</b>，或从平台「结果」入口重新进入即可恢复实时数据！</div>"
        : `<div class='mission-banner feedback-err'>⚠️ 读取全班数据失败（HTTP ${res.status}），请点击「刷新名单」重试。</div>`;
      return;
    }
    const { students = [], rosterCount = 0, failDistribution = {}, unlockAll, teacherBossUnlocked, classroomPaused } = await res.json();
    classroomTeacherBossUnlocked = Boolean(teacherBossUnlocked);
    classroomPausedByTeacher = Boolean(classroomPaused);
    const relBtn = document.getElementById("btn-teacher-release-class");
    if (relBtn) relBtn.textContent = unlockAll ? "✅ 全班已放行进工坊" : "🔓 全班放行进自由工坊";
    const bossBtn = document.getElementById("btn-teacher-toggle-boss");
    if (bossBtn) bossBtn.textContent = classroomTeacherBossUnlocked ? "👑 老师彩蛋已解锁（点此收回）" : "👑 解锁李老师 & 孙老师彩蛋";
    const pauseBtn = document.getElementById("btn-teacher-pause-class");
    if (pauseBtn) pauseBtn.textContent = classroomPausedByTeacher ? "▶ 恢复全班操作" : "⏸ 全班暂停讲题";

    if (!students.length) {
      body.innerHTML = "<div class='mission-banner info'>目前还没有同学保存进度或提交作品，等同学们开始闯关后点「刷新名单」即可查看！</div>";
      return;
    }
    const failPairs = Object.entries(failDistribution || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const failBarHtml = failPairs.length ? `
      <div style="margin-bottom:10px;padding:8px 11px;background:#fff1f2;border:1.5px solid #fecdd3;border-radius:12px;">
        <div style="font-size:13px;font-weight:900;color:#be123c;margin-bottom:4px;">📊 全班卡关失败次数 Top 分布（帮老师快速定位讲解重点）：</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12.5px;font-weight:800;">
          ${failPairs.map(([lid, cnt]) => `<span style="background:#fff;border:1px solid #fda4af;padding:2px 8px;border-radius:999px;color:#9f1239;">第 ${lid} 关：${cnt} 次失败</span>`).join("")}
        </div>
      </div>
    ` : "";
    const nowStr = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    const notSubmitted = students.filter(s => !s.submittedToRoster);
    const notSubBanner = notSubmitted.length ? `
      <div style="margin-bottom:8px;padding:7px 11px;background:#fffbeb;border:1.5px solid #fde68a;border-radius:11px;font-size:12.5px;color:#92400e;font-weight:800;">
        📋 尚未点「提交参战」的同学（${notSubmitted.length} 人，开新一轮仍会自动带上其最新存档）：${notSubmitted.map(s => escapeHtml(s.studentName || s.playerName)).join("、")}
      </div>
    ` : `<div style="margin-bottom:8px;padding:6px 11px;background:#ecfdf5;border:1.5px solid #86efac;border-radius:11px;font-size:12.5px;color:#166534;font-weight:800;">✅ 已录入的 ${students.length} 位同学已全部主动提交参战作品！</div>`;
    body.innerHTML = `
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-weight:900;color:var(--mint-dark);">
        <span>本班已录入：${students.length} 人（开赛全员自动上场）· 已主动提交：${rosterCount} 只</span>
        <span style="font-size:12px;color:var(--muted);font-family:var(--mono);">● 自动每 6 秒刷新 · ${nowStr}</span>
      </div>
      ${notSubBanner}
      ${failBarHtml}
      ${students.map(s => {
        const sp = getAnimal(s.selectedAnimalId);
        const done = Number(s.completedCount) || 0;
        const quizEntries = s.stageQuizScores && typeof s.stageQuizScores === "object" ? Object.entries(s.stageQuizScores) : [];
        const quizSum = quizEntries.reduce((a, [, v]) => a + (Number(v) || 0), 0);
        const quizLabel = quizEntries.length > 0
          ? ` · 各章最佳首次命中 ${quizSum}/18（已答 ${quizEntries.length}/6 章）`
          : " · 随堂题未作答";
        const clsTag = s.className ? ` · ${escapeHtml(s.className)}` : "";
        const subTag = s.submittedToRoster ? " · ✅已参战" : "";
        const chTag = Number(s.challengeCount) > 0 ? ` · 🎯${s.challengeCount}/6挑战` : "";
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#fffaf1;border:2px solid #ecd9be;border-radius:13px;margin-bottom:8px;">
            <div>
              <div style="font-weight:900;font-size:15.5px;">${sp.emoji} ${escapeHtml(s.studentName)}（${escapeHtml(s.playerName)}）<span style="font-size:12px;color:var(--muted);font-weight:700;">${clsTag}${subTag}${chTag}</span></div>
              <div style="font-size:13px;color:var(--muted);margin-top:2px;">策略：${escapeHtml((s.strategySummary || "闯关中…").slice(0, 48))}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
              <div style="text-align:right;">
                <div style="font-family:var(--mono);font-weight:900;color:var(--orange-dark);font-size:16px;">${done} / 30 关</div>
                <div style="font-size:12px;color:var(--muted);">当前 L${s.currentLevelId || 1}${quizLabel}</div>
              </div>
              <button class="btn btn-sm teacher-del-stu"
                data-uk="${escapeHtml(s.userKey || "")}"
                data-nm="${escapeHtml(s.studentName || s.playerName || "该账号")}"
                data-cls="${escapeHtml(s.className || "当前班级")}"
                style="padding:4px 9px;font-size:12px;color:#b91c1c;border-color:#fca5a5;"
                title="仅删除该账号的闯关存档与参战作品">🗑️ 删除</button>
            </div>
          </div>
        `;
      }).join("")}
    `;
    body.querySelectorAll(".teacher-del-stu").forEach(btn => {
      btn.onclick = () => teacherDeleteStudent(btn.dataset.uk, btn.dataset.nm, btn.dataset.cls);
    });
  } catch (_) {
    body.innerHTML = "<div class='mission-banner feedback-err'>读取失败，请检查服务连接。</div>";
  }
}

async function teacherStartSyncMatch() {
  if (!IS_HTTP_SERVER) {
    const localMatch = {
      matchId: `local_${Date.now()}`,
      round: (state.royaleRound || 0) + 1,
      seed: Math.floor(100000 + Math.random() * 899999),
      biomeIdx: teacherSelectedBiomeIdx,
      startedAt: Date.now(),
      roster: []
    };
    document.getElementById("teacher-modal").classList.remove("open");
    launchSynchronizedRoyale(localMatch);
    return;
  }
  const body = document.getElementById("teacher-board-body");
  try {
    const res = await fetch("./api/teacher/start-match", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ biomeIdx: teacherSelectedBiomeIdx })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (body) {
        body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 全班同步开赛失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请确认当前为教师身份，或刷新页面重试")}</div>` + body.innerHTML;
      }
      sfx.oops();
      return;
    }
    const { match } = await res.json();
    lastHandledMatchId = match.matchId;
    document.getElementById("teacher-modal").classList.remove("open");
    launchSynchronizedRoyale(match);
  } catch (err) {
    if (body) {
      body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 网络请求失败，无法触发全班同步开赛，请检查服务连接。</div>` + body.innerHTML;
    }
    sfx.oops();
  }
}

async function teacherReleaseWholeClass() {
  const body = document.getElementById("teacher-board-body");
  if (!IS_HTTP_SERVER) {
    classroomUnlockAll = true;
    updateHeaderBar();
    const relBtn = document.getElementById("btn-teacher-release-class");
    if (relBtn) relBtn.textContent = "✅ 全班已放行进工坊";
    if (state.view === "level" && state.currentLevelId === 1) renderCurrentLevel();
    sfx.win();
    return;
  }
  try {
    const res = await fetch("./api/teacher/unlock-all", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unlockAll: true })
    });
    if (res.ok) {
      classroomUnlockAll = true;
      updateHeaderBar();
      const relBtn = document.getElementById("btn-teacher-release-class");
      if (relBtn) relBtn.textContent = "✅ 全班已放行进工坊";
      if (state.view === "level" && state.currentLevelId === 1) renderCurrentLevel();
      showGlobalToast("🔓 已全班放行！所有学生 2 秒内自动解锁全部关卡与隐藏彩蛋！");
      sfx.win();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (body) body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 操作失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请先切换为教师身份")}</div>` + body.innerHTML;
      sfx.oops();
    }
  } catch (_) { sfx.oops(); }
}

async function teacherToggleBossUnlock() {
  const nextVal = !classroomTeacherBossUnlocked;
  const body = document.getElementById("teacher-board-body");
  if (!IS_HTTP_SERVER) {
    classroomTeacherBossUnlocked = nextVal;
    const bossBtn = document.getElementById("btn-teacher-toggle-boss");
    if (bossBtn) bossBtn.textContent = nextVal ? "👑 老师彩蛋已解锁（点此收回）" : "👑 解锁李老师 & 孙老师彩蛋";
    if (state.view === "level" && state.currentLevelId === 1) renderCurrentLevel();
    sfx.win();
    return;
  }
  try {
    const res = await fetch("./api/teacher/toggle-boss", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unlocked: nextVal })
    });
    if (res.ok) {
      classroomTeacherBossUnlocked = nextVal;
      const bossBtn = document.getElementById("btn-teacher-toggle-boss");
      if (bossBtn) bossBtn.textContent = nextVal ? "👑 老师彩蛋已解锁（点此收回）" : "👑 解锁李老师 & 孙老师彩蛋";
      if (state.view === "level" && state.currentLevelId === 1) renderCurrentLevel();
      showGlobalToast(nextVal ? "👑 已向全班广播解锁：李老师 & 孙老师！" : "🔒 已收回李老师 & 孙老师彩蛋");
      sfx.win();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (body) body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 解锁失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请先切换为教师身份")}</div>` + body.innerHTML;
      sfx.oops();
    }
  } catch (_) { sfx.oops(); }
}

async function teacherSendControl(payload, okToast) {
  const body = document.getElementById("teacher-board-body");
  if (!IS_HTTP_SERVER) {
    if (typeof payload.classroomPaused === "boolean") {
      classroomPausedByTeacher = payload.classroomPaused;
      const pb = document.getElementById("btn-teacher-pause-class");
      if (pb) pb.textContent = classroomPausedByTeacher ? "▶ 恢复全班操作" : "⏸ 全班暂停讲题";
    }
    if (payload.forceLevelId) {
      document.getElementById("teacher-modal").classList.remove("open");
      openLevel(Number(payload.forceLevelId), true);
    }
    if (typeof payload.forceBiomeIdx === "number") state.biomeIdx = payload.forceBiomeIdx;
    showGlobalToast(okToast);
    sfx.win();
    return;
  }
  try {
    const res = await fetch("./api/teacher/control", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      if (typeof payload.classroomPaused === "boolean") {
        classroomPausedByTeacher = payload.classroomPaused;
        const pb = document.getElementById("btn-teacher-pause-class");
        if (pb) pb.textContent = classroomPausedByTeacher ? "▶ 恢复全班操作" : "⏸ 全班暂停讲题";
      }
      if (typeof payload.forceBiomeIdx === "number") state.biomeIdx = payload.forceBiomeIdx;
      showGlobalToast(okToast);
      sfx.win();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (body) body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 总控失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请确认当前为教师身份")}</div>` + body.innerHTML;
      sfx.oops();
    }
  } catch (_) { sfx.oops(); }
}

async function teacherDeleteStudent(userKey, displayName, className = "当前班级") {
  if (!userKey) return;
  const confirmMsg =
    `确认删除单名学生记录？\n` +
    `• 姓名：${displayName}\n` +
    `• 班级：${className}\n` +
    `• 影响范围：仅删除该账号的闯关存档与参战作品，不影响其他同学（删除后不可恢复）`;
  if (typeof confirm === "function" && !confirm(confirmMsg)) return;
  const body = document.getElementById("teacher-board-body");
  try {
    const res = await fetch("./api/teacher/delete-student", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userKey })
    });
    if (res.ok) {
      showGlobalToast(`🗑️ 已删除「${displayName}」的存档与参战作品`);
      sfx.eat(false);
      await openTeacherDashboard();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (body) body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 删除失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请确认教师身份")}</div>` + body.innerHTML;
      sfx.oops();
    }
  } catch (_) {
    if (body) body.innerHTML = "<div class='mission-banner feedback-err'>⚠️ 删除请求网络失败，该账号未被删除。</div>" + body.innerHTML;
    sfx.oops();
  }
}

async function recordSyncMatchToLeague(syncMeta, ranking) {
  if (!IS_HTTP_SERVER || !platformSession.isTeacher || !syncMeta?.matchId) return;
  const studentRows = [];
  ranking.forEach((w, idx) => {
    if (!w || !w.userKey) return;
    studentRows.push({
      userKey: w.userKey,
      studentName: w.studentName || "",
      petName: w.name,
      speciesId: w.speciesId,
      rank: idx + 1,
      kills: w.kills || 0,
      surv: Math.round(w.alive ? state.time : (w.deathTime || 0))
    });
  });
  if (!studentRows.length) return;
  try {
    const res = await fetch("./api/teacher/record-match-result", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matchId: syncMeta.matchId,
        round: syncMeta.round,
        biomeIdx: syncMeta.biomeIdx,
        results: studentRows
      })
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (!data.duplicated) showGlobalToast(`🏆 第 ${syncMeta.round || data.roundCount || 1} 轮积分已计入全班五境联赛总榜！`);
    }
  } catch (_) {}
}

async function openLeagueModal() {
  const modal = document.getElementById("league-modal");
  const body = document.getElementById("league-body");
  const tActions = document.getElementById("league-teacher-actions");
  if (!modal || !body) return;
  modal.classList.add("open");
  if (tActions) tActions.style.display = platformSession.isTeacher ? "flex" : "none";
  if (!IS_HTTP_SERVER) {
    body.innerHTML = "<div class='mission-banner info'>离线模式下无全班联赛记录，联网开课后自动按轮次累计全班积分！</div>";
    return;
  }
  body.innerHTML = "<div style='padding:14px;text-align:center;font-weight:800;'>⏳ 正在加载五境联赛总积分榜...</div>";
  try {
    const res = await fetch("./api/league", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) {
      body.innerHTML = "<div class='mission-banner feedback-err'>请先登录学生或教师账号查看五境联赛总积分榜。</div>";
      return;
    }
    const { rounds = [], standings = [] } = await res.json();
    const playedBiomes = new Set(rounds.map(r => r.biomeIdx));
    const biomeTrackHtml = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        ${BIOMES.map((bm, i) => {
          const done = playedBiomes.has(i);
          return `<span style="padding:4px 10px;border-radius:999px;font-size:12.5px;font-weight:900;background:${done ? "#dcfce7" : "#f3f4f6"};color:${done ? "#166534" : "#6b7280"};border:1.5px solid ${done ? "#86efac" : "#e5e7eb"};">${done ? "✅" : "⏳"} ${bm.icon} ${bm.name}</span>`;
        }).join("")}
      </div>
    `;
    const roundsHtml = rounds.length ? `
      <div style="margin-bottom:10px;padding:8px 10px;background:#f5f3ff;border:1.5px solid #ddd6fe;border-radius:11px;font-size:12.5px;font-weight:800;color:#4c1d95;">
        📜 已完成 ${rounds.length} 轮全班赛：${rounds.map(r => {
          const bm = BIOMES[r.biomeIdx] || BIOMES[0];
          const sp = getAnimal(r.championSpecies);
          return `<span style="display:inline-block;margin:2px 6px 2px 0;background:#fff;padding:2px 8px;border-radius:999px;border:1px solid #c4b5fd;">第${r.round}轮 ${bm.icon} 冠军：${sp.emoji}${escapeHtml(r.championName)}</span>`;
        }).join("")}
      </div>
    ` : "";

    if (!standings.length) {
      body.innerHTML = `${biomeTrackHtml}<div class='mission-banner info'>联赛尚未开赛！老师在全班看板点「🚀 全班同步开赛」打完每轮后，系统会自动按排名累计全班总积分！</div>`;
      return;
    }
    body.innerHTML = `
      ${biomeTrackHtml}
      ${roundsHtml}
      <table style="width:100%;border-collapse:collapse;font-size:13.8px;text-align:center;background:#fff;border-radius:12px;overflow:hidden;border:1.5px solid #ecd9be;">
        <thead>
          <tr style="background:#f5ead6;color:#5a4632;">
            <th style="padding:8px;">总排名</th>
            <th style="padding:8px;text-align:left;">参赛萌兽</th>
            <th style="padding:8px;">总积分</th>
            <th style="padding:8px;">吃鸡</th>
            <th style="padding:8px;">参赛轮</th>
            <th style="padding:8px;">总拍晕</th>
            <th style="padding:8px;">最佳名次</th>
          </tr>
        </thead>
        <tbody>
          ${standings.map(row => {
            const sp = getAnimal(row.speciesId);
            const medal = row.rank === 1 ? "🥇" : (row.rank === 2 ? "🥈" : (row.rank === 3 ? "🥉" : `#${row.rank}`));
            return `
              <tr style="border-bottom:1px solid #f3e8d8;background:${row.isMe ? "#fef3c7" : "transparent"};font-weight:${row.isMe || row.rank <= 3 ? "900" : "700"};">
                <td style="padding:8px;font-family:var(--mono);">${medal}</td>
                <td style="padding:8px;text-align:left;">${sp.emoji} ${escapeHtml(row.displayName)}${row.isMe ? " <span style='color:#d97706;'>(我)</span>" : ""}</td>
                <td style="padding:8px;font-family:var(--mono);color:#ea580c;font-size:15px;">${row.totalPoints}</td>
                <td style="padding:8px;font-family:var(--mono);color:#15803d;">${row.wins}</td>
                <td style="padding:8px;font-family:var(--mono);">${row.roundsPlayed}</td>
                <td style="padding:8px;font-family:var(--mono);color:#db2777;">${row.totalKills}</td>
                <td style="padding:8px;font-family:var(--mono);">#${row.bestRank}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  } catch (_) {
    body.innerHTML = "<div class='mission-banner feedback-err'>加载联赛积分榜失败，请稍后重试。</div>";
  }
}

async function teacherResetLeague() {
  if (typeof confirm === "function" && !confirm("确定开启新赛季？将仅清空【五境联赛总积分榜】，不会删除任何学生的闯关存档或参战名单！")) return;
  try {
    const res = await fetch("./api/teacher/reset-league", { method: "POST", credentials: "same-origin" });
    if (res.ok) {
      showGlobalToast("🔄 已开启新赛季，总积分榜已清零！");
      sfx.win();
      await openLeagueModal();
    }
  } catch (_) { sfx.oops(); }
}

function getLevel(id) {
  return LEVELS_30.find(l => l.id === id) || LEVELS_30[0];
}

function isLevelCompleted(id) {
  return state.completedLevels.includes(id);
}

function markLevelCompleted(id) {
  if (!state.completedLevels.includes(id)) {
    state.completedLevels.push(id);
  }
  saveProgress();
  updateHeaderBar();
}

function highestUnlockedLevel() {
  // Free level selection enabled so any student (including rollback recovery) can jump to L1–L30 directly
  return 30;
}

function isAdvancedUnlocked() {
  return Boolean(classroomUnlockAll || platformSession.isTeacher || isLevelCompleted(30) || state.completedLevels.length >= 30);
}

function updateHeaderBar() {
  const doneCnt = state.completedLevels.length;
  const pct = Math.max(4, Math.round((doneCnt / 30) * 100));
  document.getElementById("camp-bar-fill").style.width = `${pct}%`;
  document.getElementById("camp-label").textContent =
    state.view === "workshop" ? "🧪 自由驯兽工坊（点此选关）"
      : state.view === "award" ? "🏅 我的进化奖状（点此选关）"
      : state.mode === "royale" && state.view === "arena" ? `🏆 ${state.warriors.length || 30}兽大乱斗`
      : `🗺️ 选关 · 第 ${state.currentLevelId}/30 关（已通 ${doneCnt}）`;

  const unlockedFree = isAdvancedUnlocked();
  const wsBtn = document.getElementById("btn-goto-workshop");
  if (wsBtn) wsBtn.style.display = unlockedFree ? "inline-flex" : "none";
}

function addFeed(html, cls = "") {
  state.feed.unshift({ html, cls, t: formatTime(state.time) });
  if (state.feed.length > 8) state.feed.pop();
  const el = document.getElementById("feed-list");
  if (el) el.innerHTML = state.feed.map(f => `<div class="feed-item ${f.cls}">${f.html}</div>`).join("");
}

function showBanner(text, cls = "") {
  const el = document.getElementById("banner-toast");
  if (!el) return;
  el.textContent = text;
  el.className = `banner-toast show ${cls}`;
  clearTimeout(state.bannerTimer);
  state.bannerTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function refreshActiveCodeSlots() {
  if (lastResultCodeFn) {
    const fold = document.getElementById("rm-code-fold");
    const el = document.getElementById("rm-code-slot");
    if (el && fold && fold.style.display !== "none") el.innerHTML = lastResultCodeFn();
  }
  if (lastPeekCodeFn && document.getElementById("code-modal").classList.contains("open")) {
    document.getElementById("code-modal-slot").innerHTML = lastPeekCodeFn();
  }
  if (lastBiomeCodeFn && document.getElementById("biome-modal").classList.contains("open")) {
    document.getElementById("bm-code-slot").innerHTML = lastBiomeCodeFn();
  }
  if (state.view === "level") {
    const lvl = getLevel(state.currentLevelId);
    const pSlot = document.getElementById("lvl-prompt-code");
    if (pSlot && lvl.promptCodeEn) pSlot.innerHTML = getPromptCodeCard(lvl);
  }
  if (state.view === "award") {
    const slot = document.getElementById("dos-code-slot");
    if (slot) slot.innerHTML = getPlayerLiveCodeCard();
  }
}

function openCodePeekModal(codeFn) {
  lastPeekCodeFn = codeFn;
  document.getElementById("code-modal-slot").innerHTML = codeFn();
  document.getElementById("code-modal").classList.add("open");
  sfx.eat(false);
}

function switchView(viewName) {
  clearQuizCooldown();
  state.view = viewName;
  document.getElementById("result-modal").classList.remove("open");
  document.getElementById("biome-modal").classList.remove("open");
  document.getElementById("map-modal").classList.remove("open");
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(`view-${viewName}`).classList.add("active");
  if (viewName !== "arena") {
    state.paused = true;
    state.running = false;
  }
  updateHeaderBar();
}

// =========================================================================
// OPEN ANY OF THE 30 LEVELS (CLEAN, BIG-FONT, 1 TASK PER SCREEN!)
// =========================================================================
function openLevel(levelId, skipLessonCheck = false, skipSave = false) {
  state.currentLevelId = clamp(levelId, 1, 30);
  if (!skipSave) saveProgress();
  switchView("level");

  const lvl = getLevel(state.currentLevelId);
  const ch = CHAPTERS.find(c => c.id === lvl.chapter);
  // Chapter 1 shows the adorable animal cover (L1) FIRST, then triggers the 30s mini-lesson right before L2!
  const lessonTriggerLevel = lvl.chapter === 1 ? 2 : (ch ? ch.range[0] : -1);
  const shouldShowLesson = lvl.id === lessonTriggerLevel;
  if (!skipLessonCheck && shouldShowLesson && !state.seenChapterLessons.includes(lvl.chapter)) {
    renderChapterLessonCard(lvl.chapter, true);
    return;
  }
  renderCurrentLevel();
}

// 30-Second Zero-Basis Chapter Mini-Lesson Card (shown before each chapter + anytime via header button!)
function renderChapterLessonCard(chId, isAutoIntro = false) {
  const ch = CHAPTERS.find(c => c.id === chId) || CHAPTERS[0];
  const les = CHAPTER_LESSONS[ch.id] || CHAPTER_LESSONS[1];
  const card = document.getElementById("level-card-container");
  card.className = "focus-card narrow";

  card.innerHTML = `
    <div class="stage-head">
      <span class="stage-tag code">📖 ${ch.title} · 30 秒零基础小课堂</span>
      <h2>${les.subtitle}</h2>
    </div>
    <div class="lesson-cards">
      ${les.cards.map(c => `
        <div class="lesson-card">
          <div class="lesson-kw">${escapeHtml(c.code)}</div>
          <div>
            <div class="lesson-meaning">${escapeHtml(c.meaning)}</div>
            <div class="lesson-example">${escapeHtml(c.example)}</div>
          </div>
        </div>
      `).join("")}
    </div>
    <div class="lesson-tip-bar">💡 ${escapeHtml(les.tip)}</div>
    <div class="stage-footer">
      <button class="btn btn-primary btn-xl" id="btn-lesson-gotit">👌 懂啦！${isAutoIntro ? `进入第 ${state.currentLevelId} 关 →` : `回到第 ${state.currentLevelId} 关 →`}</button>
    </div>
  `;

  document.getElementById("btn-lesson-gotit").onclick = () => {
    if (!state.seenChapterLessons.includes(ch.id)) {
      state.seenChapterLessons.push(ch.id);
      saveProgress();
    }
    sfx.boing();
    renderCurrentLevel();
  };
}

function renderCurrentLevel() {
  const lvl = getLevel(state.currentLevelId);
  const card = document.getElementById("level-card-container");
  const isWide = lvl.type === "adopt_v0";
  card.className = `focus-card ${isWide ? "" : "narrow"}`;

  const tagCls = lvl.isBoss ? "boss" : (lvl.type === "code_edit" ? "code" : "");
  const headerHtml = `
    <div class="stage-head">
      <span class="stage-tag ${tagCls}">${lvl.tag}</span>
      <h2>${lvl.title}</h2>
    </div>
  `;

  if (lvl.type === "adopt_v0") renderAdoptLevel(card, lvl, headerHtml);
  else if (lvl.type === "quiz_unlock") renderQuizLevel(card, lvl, headerHtml);
  else if (lvl.type === "order_puzzle") renderOrderLevel(card, lvl, headerHtml);
  else if (lvl.type === "skill_puzzle") renderSkillLevel(card, lvl, headerHtml);
  else if (lvl.type === "type_strategy") renderTypeLevel(card, lvl, headerHtml);
  else if (lvl.type === "param_lab") renderParamLabLevel(card, lvl, headerHtml);
  else if (lvl.type === "code_edit") renderCodeEditLevel(card, lvl, headerHtml);
  else if (lvl.type === "experiment_ab") renderExperimentABLevel(card, lvl, headerHtml);
  else if (lvl.type === "battle_boss") renderBattleBossLevel(card, lvl, headerHtml);
}

let adoptPreviewAnimalId = null;

// --- Type 1: L1 Adopt + v0 Daze Test ---
function renderAdoptLevel(card, lvl, headerHtml) {
  adoptPreviewAnimalId = state.selectedAnimalId;
  card.innerHTML = `
    ${headerHtml}
    <div class="adopt-grid">
      <div class="pet-preview-box" id="pet-preview-box" title="点我蹦一下！">
        <canvas id="preview-canvas" width="205" height="170"></canvas>
        <div class="pet-bubble" id="preview-bubble"></div>
        <div class="pet-skill-pill" id="preview-skill"></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:13px;">
        <div style="display:flex;gap:9px;">
          <input type="text" id="adopt-name-input" value="${escapeHtml(state.playerName)}" maxlength="10" placeholder="给小动物起个萌名..." />
          <button class="btn" id="btn-adopt-rand">🎲 随机</button>
        </div>
        <div class="animal-grid" id="adopt-animal-grid"></div>
      </div>
    </div>
    <div class="stage-footer">
      <button class="btn btn-primary btn-xl" id="btn-adopt-start">🚀 出发！看看刚出生的它多呆 →</button>
    </div>
  `;

  const updatePreview = (previewId = state.selectedAnimalId, lockedHint = "") => {
    adoptPreviewAnimalId = previewId;
    const sp = getAnimal(previewId);
    document.getElementById("preview-bubble").textContent = lockedHint
      ? `${sp.emoji} ${sp.name} · ${lockedHint}`
      : `${sp.emoji} ${sp.name} · ${sp.slogan}`;
    document.getElementById("preview-skill").innerHTML =
      `<div style="color:${lockedHint ? "#7c3aed" : "#df5719"};font-size:15px;font-weight:900;">${sp.skill.icon} 天生绝招：${sp.skill.name}</div><div style="color:#6f625f;margin-top:2px;">${sp.skill.desc}</div>`;
  };

  const grid = document.getElementById("adopt-animal-grid");
  const normals = ANIMALS.filter(sp => !sp.secret);
  const secrets = ANIMALS.filter(sp => sp.secret && !sp.teacherBoss);
  const bosses = ANIMALS.filter(sp => sp.teacherBoss);
  normals.forEach(sp => {
    const div = document.createElement("div");
    div.className = `animal-card ${sp.id === state.selectedAnimalId ? "selected" : ""}`;
    div.innerHTML = `<div class="em">${sp.emoji}</div><div class="nm">${sp.name}</div>`;
    div.onclick = () => {
      grid.querySelectorAll(".animal-card").forEach(c => c.classList.remove("selected"));
      div.classList.add("selected");
      state.selectedAnimalId = sp.id;
      state.playerStats = { ...sp.stats };
      state.playerSkillTrigger = sp.skill.bestTrigger;
      state.previewBounce = 1;
      sfx.boing();
      updatePreview(sp.id, "");
      saveProgress();
    };
    grid.appendChild(div);
  });
  // Show secret & teacher boss characters (unlock dynamically when teacher unlocks or 30 levels completed!)
  const secretsUnlocked = state.completedLevels.length >= 30 || isLevelCompleted(30) || classroomUnlockAll || platformSession.isTeacher;
  const bossUnlocked = classroomTeacherBossUnlocked;
  const teaserBanner = document.createElement("div");
  teaserBanner.style.cssText = `grid-column:1 / -1;margin-top:4px;padding:5px 10px;border-radius:10px;background:${(secretsUnlocked || bossUnlocked) ? "linear-gradient(90deg,#ede9fe,#fef3c7)" : "#f5f0e8"};font-size:12.5px;font-weight:900;color:${(secretsUnlocked || bossUnlocked) ? "#6d28d9" : "#8b7e78"};display:flex;justify-content:space-between;`;
  teaserBanner.innerHTML = bossUnlocked
    ? "<span>👑 终极彩蛋已解封！点「李老师 / 孙老师」直接选用！</span><span>🔥 老师已解锁</span>"
    : "<span>🔒 隐藏彩蛋角色（可点击预览形象与技能，解锁后可选）</span><span>通关 30 关 / 老师解锁</span>";
  grid.appendChild(teaserBanner);
  [...secrets, ...bosses].forEach(sp => {
    const canPick = sp.teacherBoss ? bossUnlocked : secretsUnlocked;
    const div = document.createElement("div");
    div.className = `animal-card ${canPick && sp.id === state.selectedAnimalId ? "selected" : ""}`;
    if (canPick) {
      div.style.cssText = sp.teacherBoss
        ? `position:relative;border-color:${sp.id === state.selectedAnimalId ? "#7c3aed" : "#c084fc"};background:${sp.id === state.selectedAnimalId ? "#f5f3ff" : "#faf5ff"};`
        : `position:relative;border-color:${sp.id === state.selectedAnimalId ? "#ff6b2b" : "#f6c453"};background:${sp.id === state.selectedAnimalId ? "#fff4eb" : "#fffdf2"};`;
      div.innerHTML = `<span style="position:absolute;top:4px;right:6px;font-size:11px;">${sp.teacherBoss ? "👑" : "✨"}</span><div class="em">${sp.emoji}</div><div class="nm">${sp.name}</div>`;
      div.onclick = () => {
        grid.querySelectorAll(".animal-card").forEach(c => c.classList.remove("selected"));
        div.classList.add("selected");
        state.selectedAnimalId = sp.id;
        state.playerStats = { ...sp.stats };
        state.playerSkillTrigger = sp.skill.bestTrigger;
        state.previewBounce = 1;
        sfx.win();
        updatePreview(sp.id, "");
        saveProgress();
      };
    } else {
      div.style.cssText = "position:relative;opacity:0.6;cursor:pointer;filter:grayscale(0.45);";
      div.title = sp.teacherBoss ? "👑 终极彩蛋：需教师手动解锁（点此预览技能）" : "🔒 完成全部 30 关解锁（点此预览技能）";
      div.innerHTML = `<span style="position:absolute;top:4px;right:6px;font-size:11px;">🔒</span><div class="em">${sp.emoji}</div><div class="nm">${sp.name}</div>`;
      div.onclick = () => {
        state.previewBounce = 1;
        sfx.oops();
        updatePreview(sp.id, sp.teacherBoss ? "🔒 需教师手动解锁" : "🔒 通关 30 关解锁");
      };
    }
    grid.appendChild(div);
  });
  updatePreview();

  document.getElementById("pet-preview-box").onclick = () => { state.previewBounce = 1; sfx.boing(); };
  document.getElementById("adopt-name-input").oninput = e => { state.playerName = e.target.value.trim() || "干饭大橘"; saveProgress(); };
  document.getElementById("btn-adopt-rand").onclick = () => {
    const nm = FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)];
    state.playerName = nm;
    document.getElementById("adopt-name-input").value = nm;
    state.previewBounce = 1; sfx.boing(); saveProgress();
  };
  document.getElementById("btn-adopt-start").onclick = () => launchLevelBattle(lvl);
}

let quizCooldownTimer = null;

function clearQuizCooldown() {
  if (quizCooldownTimer) {
    clearInterval(quizCooldownTimer);
    quizCooldownTimer = null;
  }
}

function shuffleQuizOptions(options) {
  const arr = (options || []).map((o, idx) => ({ ...o, _origIdx: idx }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function finishQuizViaVerify(lvl, guided = false) {
  clearQuizCooldown();
  markLevelCompleted(lvl.id);
  sfx.win();
  openBigModal({
    emoji: guided ? "💡" : "✅",
    title: guided ? "引导验证完成！" : "动手验证通过！",
    unlockText: lvl.unlockText || "",
    msgType: "good",
    msg: `${guided ? "你已跟着程序演示走通了每一步：" : "你亲手验证了底层逻辑："}${escapeHtml(lvl.correctExplain || lvl.takeaway || "")}`,
    codeFn: () => getLevelCodeCard(lvl),
    buttons: [nextLevelButton(lvl.id)]
  });
}

// Interactive post-error verification tasks (Item 4: no guessing on original 3-choice!)
function renderQuizVerifyTask(box, lvl) {
  const kind = lvl.verifyTask?.kind;
  box.style.display = "block";
  let wrongTries = 0;
  let coolLeft = 3;
  let activeReadyLabel = "▶ 验证";

  const syncCooldownBtn = () => {
    const b = document.getElementById("qv-run-btn");
    if (!b) return;
    if (coolLeft > 0) {
      b.disabled = true;
      b.textContent = `⏳ 请先看上方解析 (${coolLeft}s)`;
    } else {
      b.disabled = false;
      b.textContent = activeReadyLabel;
    }
  };
  const beginVerifyCooldown = (readyLabel) => {
    activeReadyLabel = readyLabel;
    clearQuizCooldown();
    syncCooldownBtn();
    quizCooldownTimer = setInterval(() => {
      coolLeft--;
      syncCooldownBtn();
      if (coolLeft <= 0) clearQuizCooldown();
    }, 1000);
  };

  if (kind === "l2_click_line") {
    let picked = null;
    const lines = [
      { n: 1, text: "def 思考(萌兽):" },
      { n: 2, text: "    # 脚边现在出现了草莓" },
      { n: 3, text: "    return 吃草莓()" }
    ];
    const paint = () => {
      box.innerHTML = `
        <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：把函数体换成 <code>return 吃草莓()</code> 后，请点出真正决定萌兽动作的那一行并运行！</div>
        <div style="background:#1e1b2e;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;">
          ${lines.map(l => `
            <button type="button" class="qv-line" data-ln="${l.n}" style="text-align:left;font-family:var(--mono);font-size:14px;padding:8px 10px;border-radius:8px;cursor:pointer;border:2px solid ${picked === l.n ? "#fbbf24" : (wrongTries > 0 && l.n === 3 ? "#34d399" : "#334155")};background:${picked === l.n ? "#312e81" : "#0f172a"};color:#f8fafc;">
              <span style="color:#94a3b8;margin-right:8px;">${l.n}:</span>${escapeHtml(l.text)}${wrongTries > 0 && l.n === 3 ? "  ← 提示：点这一行" : ""}
            </button>
          `).join("")}
        </div>
        <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;"></div>
        <div style="margin-top:10px;text-align:center;">
          <button type="button" class="btn btn-green" id="qv-run-btn">▶ 运行验证</button>
        </div>
      `;
      box.querySelectorAll(".qv-line").forEach(b => {
        b.onclick = () => { picked = parseInt(b.dataset.ln, 10); paint(); sfx.eat(false); };
      });
      const runBtn = document.getElementById("qv-run-btn");
      runBtn.onclick = () => {
        const fb = document.getElementById("qv-fb");
        if (!picked) { fb.textContent = "请先点击上面代码中的某一行！"; sfx.oops(); return; }
        if (picked === 3) {
          finishQuizViaVerify(lvl, wrongTries > 0);
        } else {
          wrongTries++;
          paint();
          document.getElementById("qv-fb").textContent = picked === 1
            ? "第 1 行只是函数名字定义，并不直接返回动作；请找带 return 的那一行！"
            : "第 2 行以 # 开头是注释，电脑会直接跳过注释；请找带 return 的那一行！";
          sfx.oops();
        }
      };
      syncCooldownBtn();
    };
    activeReadyLabel = "▶ 运行验证";
    paint();
    beginVerifyCooldown("▶ 运行验证");
    return;
  }

  if (kind === "l7_pair_boundary") {
    let ans34 = "", ans35 = "";
    let sliderMode = false;
    let sliderVal = 34;
    let movedTo35 = false;

    const paint = () => {
      if (sliderMode) {
        const isRetreat = sliderVal < 35;
        box.innerHTML = `
          <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🧭 逐步推演：把体力滑块从 34 拖到 35，亲眼观察高亮执行行何时切换！</div>
          <div style="background:#1e1b2e;color:#f8fafc;border-radius:12px;padding:10px 12px;font-family:var(--mono);font-size:13.5px;line-height:1.7;">
            <div style="padding:3px 8px;border-radius:6px;background:${isRetreat ? "#065f46" : "transparent"};">if 萌兽体力 <span style="background:#f59e0b;color:#111;padding:0 5px;border-radius:4px;font-weight:900;">&lt;</span> 35:  # ${sliderVal} &lt; 35 为 ${isRetreat ? "True ✅" : "False ❌"}</div>
            <div style="padding:3px 8px;border-radius:6px;background:${isRetreat ? "#047857" : "transparent"};">    return 绕边撤退() ${isRetreat ? " ← 当前执行" : ""}</div>
            <div style="padding:3px 8px;border-radius:6px;background:${!isRetreat ? "#065f46" : "transparent"};">elif 附近有草莓:    # 固定为 True</div>
            <div style="padding:3px 8px;border-radius:6px;background:${!isRetreat ? "#047857" : "transparent"};">    return 吃草莓()   ${!isRetreat ? " ← 当前执行" : ""}</div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;margin-top:10px;justify-content:center;font-weight:900;">
            <span>34%</span>
            <input type="range" id="qv-l7-slider" min="34" max="35" step="1" value="${sliderVal}" style="width:180px;" />
            <span>35%</span>
            <span style="color:#b45309;">当前：${sliderVal}% → ${isRetreat ? "绕边撤退" : "吃草莓"}</span>
          </div>
          <div style="margin-top:10px;text-align:center;">
            <button type="button" class="btn btn-green" id="qv-l7-done" ${movedTo35 ? "" : "disabled"}>${movedTo35 ? "✅ 看清 < 边界切换了，继续 →" : "请拖动滑块到 35% 观察切换"}</button>
          </div>
        `;
        document.getElementById("qv-l7-slider").oninput = e => {
          sliderVal = parseInt(e.target.value, 10);
          if (sliderVal === 35) movedTo35 = true;
          paint();
          sfx.eat(false);
        };
        document.getElementById("qv-l7-done").onclick = () => finishQuizViaVerify(lvl, true);
        return;
      }

      box.innerHTML = `
        <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：固定「附近有草莓 = True」，注意比较符号 <span style="background:#fde68a;color:#92400e;padding:1px 7px;border-radius:6px;font-family:var(--mono);">&lt;</span>，为两张卡分别选出结果！</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="background:#fff;border:2px solid #e5d5be;border-radius:12px;padding:10px;">
            <div style="font-weight:900;margin-bottom:6px;">卡片 A：体力 = 34%</div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-sm ${ans34 === "flee" ? "btn-green" : ""} qv-p34" data-v="flee">绕边撤退</button>
              <button type="button" class="btn btn-sm ${ans34 === "berry" ? "btn-green" : ""} qv-p34" data-v="berry">吃草莓</button>
            </div>
          </div>
          <div style="background:#fff;border:2px solid #e5d5be;border-radius:12px;padding:10px;">
            <div style="font-weight:900;margin-bottom:6px;">卡片 B：体力 = 35%</div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-sm ${ans35 === "flee" ? "btn-green" : ""} qv-p35" data-v="flee">绕边撤退</button>
              <button type="button" class="btn btn-sm ${ans35 === "berry" ? "btn-green" : ""} qv-p35" data-v="berry">吃草莓</button>
            </div>
          </div>
        </div>
        <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;"></div>
        <div style="margin-top:10px;text-align:center;">
          <button type="button" class="btn btn-green" id="qv-run-btn">▶ 检查配对结果</button>
        </div>
      `;
      box.querySelectorAll(".qv-p34").forEach(b => { b.onclick = () => { ans34 = b.dataset.v; paint(); sfx.eat(false); }; });
      box.querySelectorAll(".qv-p35").forEach(b => { b.onclick = () => { ans35 = b.dataset.v; paint(); sfx.eat(false); }; });
      document.getElementById("qv-run-btn").onclick = () => {
        const fb = document.getElementById("qv-fb");
        if (!ans34 || !ans35) { fb.textContent = "请把 34% 和 35% 两张卡都选完再检查！"; sfx.oops(); return; }
        if (ans34 === "flee" && ans35 === "berry") {
          finishQuizViaVerify(lvl, false);
        } else {
          wrongTries++;
          sliderMode = true;
          paint();
          sfx.oops();
        }
      };
      syncCooldownBtn();
    };
    activeReadyLabel = "▶ 检查配对结果";
    paint();
    beginVerifyCooldown("▶ 检查配对结果");
    return;
  }

  if (kind === "l12_hp_cap") {
    box.innerHTML = `
      <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：体力上限 100，现在体力设为 <b>90</b>，吃一口 +26 点的小鱼干，实际增加了多少点？</div>
      <div style="background:#fff;border:2px solid #e5d5be;border-radius:12px;padding:10px 12px;">
        <div style="height:22px;background:#efe2ce;border-radius:999px;overflow:hidden;position:relative;margin-bottom:8px;">
          <div id="qv-hp-fill" style="height:100%;width:90%;background:#22c55e;transition:width 0.45s ease;"></div>
        </div>
        <div id="qv-hp-lbl" style="font-family:var(--mono);font-size:13.5px;font-weight:900;color:#475569;">当前体力：90 / 100（小鱼干理论回复 +26）</div>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <span style="font-weight:900;">实际增加点数：</span>
        <input type="number" id="qv-l12-in" min="0" max="100" placeholder="填数字" style="width:90px;padding:6px 8px;border:2px solid #c4b5fd;border-radius:10px;font-weight:900;text-align:center;" />
        <button type="button" class="btn btn-green" id="qv-run-btn">▶ 运行血条动画验证</button>
      </div>
      <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
    `;
    const runBtn = document.getElementById("qv-run-btn");
    runBtn.onclick = () => {
      const val = parseInt(document.getElementById("qv-l12-in").value, 10);
      const fb = document.getElementById("qv-fb");
      if (isNaN(val)) { fb.textContent = "请先输入一个整数！"; sfx.oops(); return; }
      if (val === 10) {
        document.getElementById("qv-hp-fill").style.width = "100%";
        document.getElementById("qv-hp-lbl").textContent = "验证结果：90 → 100（实际 +10 点，另外 16 点超出上限被浪费！）";
        runBtn.disabled = true;
        setTimeout(() => finishQuizViaVerify(lvl, wrongTries > 0), 650);
      } else {
        wrongTries++;
        fb.textContent = "再算一下：体力最多到 100，min(100, 90 + 26) = 100，所以实际增加 100 - 90 = 10 点！请填入 10 再运行验证。";
        sfx.oops();
      }
    };
    beginVerifyCooldown("▶ 运行血条动画验证");
    return;
  }

  if (kind === "l17_fix_branch") {
    box.innerHTML = `
      <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：现在对手体力 = 10，请<b>只修改第 1 行条件</b>，让第 4 行「追拍残血()」真正被执行一次！</div>
      <div style="background:#1e1b2e;color:#f8fafc;border-radius:12px;padding:10px 12px;font-family:var(--mono);font-size:13.5px;line-height:1.8;">
        <div id="qv-17-l1" style="padding:2px 6px;border-radius:6px;">1: if <select id="qv-17-sel" style="padding:2px 6px;border-radius:6px;font-weight:900;"><option value="true">永远成立 (True)</option><option value="false">永不成立 (False)</option></select>:</div>
        <div id="qv-17-l2" style="padding:2px 6px;border-radius:6px;">2:     吃草莓()</div>
        <div id="qv-17-l3" style="padding:2px 6px;border-radius:6px;">3: elif 对手体力 &lt; 40:  # 10 &lt; 40 为 True</div>
        <div id="qv-17-l4" style="padding:2px 6px;border-radius:6px;">4:     追拍残血()</div>
      </div>
      <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
      <div style="margin-top:10px;text-align:center;">
        <button type="button" class="btn btn-green" id="qv-run-btn">▶ 单步运行</button>
      </div>
    `;
    const runBtn = document.getElementById("qv-run-btn");
    runBtn.onclick = () => {
      const v = document.getElementById("qv-17-sel").value;
      const fb = document.getElementById("qv-fb");
      if (v === "false") {
        document.getElementById("qv-17-l1").style.background = "#475569";
        document.getElementById("qv-17-l2").style.background = "transparent";
        document.getElementById("qv-17-l3").style.background = "#065f46";
        document.getElementById("qv-17-l4").style.background = "#047857";
        fb.style.color = "#15803d";
        fb.textContent = "✅ 第 1 行跳过 → 第 3 行成立 → 第 4 行「追拍残血()」成功执行！";
        runBtn.disabled = true;
        setTimeout(() => finishQuizViaVerify(lvl, wrongTries > 0), 650);
      } else {
        wrongTries++;
        document.getElementById("qv-17-l1").style.background = "#991b1b";
        document.getElementById("qv-17-l2").style.background = "#7f1d1d";
        fb.textContent = "第 1 行仍是「永远成立」，程序执行完第 2 行就结束了！请把第 1 行下拉框改成「永不成立 (False)」再单步运行。";
        sfx.oops();
      }
    };
    beginVerifyCooldown("▶ 单步运行");
    return;
  }

  if (kind === "l21_range_line") {
    let picked = null;
    const paint = () => {
      box.innerHTML = `
        <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：设棕熊射程 <b>2 格</b>、小狐狸射程 <b>5 格</b>（均含端点）。请在数轴上选一个「狐狸打得到熊、熊打不到狐狸」的整数距离！</div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:10px 0;">
          ${[1, 2, 3, 4, 5, 6].map(d => {
            const safeHint = wrongTries > 0 && d >= 3 && d <= 5;
            return `<button type="button" class="btn ${picked === d ? "btn-green" : (safeHint ? "btn-sky" : "")} qv-dist" data-d="${d}" style="min-width:68px;">${d} 格</button>`;
          }).join("")}
        </div>
        <div style="font-size:12.8px;color:#64748b;text-align:center;">🐻 棕熊能打到：1~2 格 ｜ 🦊 小狐狸能打到：1~5 格</div>
        <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
        <div style="margin-top:10px;text-align:center;">
          <button type="button" class="btn btn-green" id="qv-run-btn">▶ 确认距离</button>
        </div>
      `;
      box.querySelectorAll(".qv-dist").forEach(b => {
        b.onclick = () => { picked = parseInt(b.dataset.d, 10); paint(); sfx.eat(false); };
      });
      document.getElementById("qv-run-btn").onclick = () => {
        const fb = document.getElementById("qv-fb");
        if (!picked) { fb.textContent = "请先在数轴上点选一个整数距离！"; sfx.oops(); return; }
        if (picked >= 3 && picked <= 5) {
          finishQuizViaVerify(lvl, wrongTries > 0);
        } else {
          wrongTries++;
          paint();
          document.getElementById("qv-fb").textContent = picked <= 2
            ? `距离 ${picked} 格在棕熊 2 格射程内，小狐狸会挨打！请从大于 2 且不超过 5 的安全区（3、4、5 格）选一个。`
            : "距离 6 格超出了小狐狸 5 格射程，打不到棕熊！请从 3、4、5 格里选一个。";
          sfx.oops();
        }
      };
      syncCooldownBtn();
    };
    activeReadyLabel = "▶ 确认距离";
    paint();
    beginVerifyCooldown("▶ 确认距离");
    return;
  }

  if (kind === "l23_level_input") {
    box.innerHTML = `
      <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：条件为 <code>enemy.level &gt; pet.level</code>，现在固定自己为 <b>3 级</b>，会触发撤退的<b>最低对手等级</b>是多少？</div>
      <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <span style="font-weight:900;">最低触发对手等级：Lv.</span>
        <input type="number" id="qv-l23-in" min="1" max="10" placeholder="填整数" style="width:86px;padding:6px 8px;border:2px solid #c4b5fd;border-radius:10px;font-weight:900;text-align:center;" />
        <button type="button" class="btn btn-green" id="qv-run-btn">▶ 验证条件</button>
      </div>
      <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
    `;
    const runBtn = document.getElementById("qv-run-btn");
    runBtn.onclick = () => {
      const val = parseInt(document.getElementById("qv-l23-in").value, 10);
      const fb = document.getElementById("qv-fb");
      if (isNaN(val)) { fb.textContent = "请先填入一个整数等级！"; sfx.oops(); return; }
      if (val === 4) {
        finishQuizViaVerify(lvl, wrongTries > 0);
      } else {
        wrongTries++;
        fb.textContent = val === 3
          ? "3 > 3 为 False，同级不会撤退！严格大于 3 的最小整数是 4，请填入 4 验证。"
          : `代入检验：${val} > 3 ${val > 3 ? "虽然成立，但不是最低等级" : "不成立"}；比 3 严格高一级的最低整数是 4！`;
        sfx.oops();
      }
    };
    beginVerifyCooldown("▶ 验证条件");
    return;
  }

  if (kind === "l27_control_var") {
    box.innerHTML = `
      <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">🔬 动手验证：请<b>只修改实验乙的一个数字</b>，使甲、乙两组控制变量，只保留「回血」差异！</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px;">
        <div style="background:#fff;border:2px solid #e5d5be;border-radius:12px;padding:10px;font-size:14px;">
          <div style="font-weight:900;margin-bottom:6px;">实验甲（基准组）</div>
          <div>移速：<b>0.78</b></div>
          <div>回血：<b>1.15</b></div>
        </div>
        <div style="background:#fff;border:2px solid #c4b5fd;border-radius:12px;padding:10px;font-size:14px;">
          <div style="font-weight:900;margin-bottom:6px;">实验乙（请只改一个数）</div>
          <div style="margin-bottom:6px;">移速：<input type="number" step="0.01" id="qv-27-spd" value="1.00" style="width:76px;padding:3px 6px;border:1.5px solid #c4b5fd;border-radius:8px;font-weight:900;" /></div>
          <div>回血：<input type="number" step="0.01" id="qv-27-heal" value="1.85" style="width:76px;padding:3px 6px;border:1.5px solid #c4b5fd;border-radius:8px;font-weight:900;" /></div>
        </div>
      </div>
      <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
      <div style="margin-top:10px;text-align:center;">
        <button type="button" class="btn btn-green" id="qv-run-btn">▶ 验证对照实验</button>
      </div>
    `;
    const runBtn = document.getElementById("qv-run-btn");
    runBtn.onclick = () => {
      const spd = parseFloat(document.getElementById("qv-27-spd").value);
      const heal = parseFloat(document.getElementById("qv-27-heal").value);
      const fb = document.getElementById("qv-fb");
      const spdOk = Math.abs(spd - 0.78) < 0.001;
      const healOk = Math.abs(heal - 1.85) < 0.001;
      if (spdOk && healOk) {
        finishQuizViaVerify(lvl, wrongTries > 0);
      } else {
        wrongTries++;
        fb.textContent = !healOk
          ? "要保留回血差异（1.15 vs 1.85），请不要修改乙的回血（保持 1.85），只把乙的移速改成 0.78！"
          : "两组移速仍不一致（0.78 vs " + spd + "），请把乙的移速改成与甲相同的 0.78！";
        sfx.oops();
      }
    };
    beginVerifyCooldown("▶ 验证对照实验");
    return;
  }

  if (kind === "l29_maximin") {
    const rows = lvl.quizTable.rows;
    const pickedMins = [false, false, false];
    let step = 1; // 1: pick each row's minimum; 2: pick the largest of the 3 minimums

    const paint = () => {
      const allMinsFound = pickedMins.every(Boolean);
      if (allMinsFound) step = 2;
      box.innerHTML = `
        <div style="font-weight:900;font-size:15px;color:#5b21b6;margin-bottom:6px;">
          ${step === 1
            ? "🔬 动手验证（第 1/2 步）：请先在下面表格中，分别点出甲、乙、丙<b>每一行的最低存活时间</b>！"
            : "🔬 动手验证（第 2/2 步）：三行的最低值已标出（22、29、34），请点击<b>其中最大的一个</b>！"}
        </div>
        <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden;text-align:center;font-size:14px;">
          <thead>
            <tr style="background:#f5ead6;color:#5a4632;">
              ${lvl.quizTable.headers.map(h => `<th style="padding:7px;">${escapeHtml(h)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, ri) => `
              <tr style="border-bottom:1px solid #f0e3ce;">
                <td style="padding:7px;font-weight:900;">${escapeHtml(r.name)}</td>
                ${r.vals.map((v, ci) => {
                  const isMinCell = ci === r.minIdx;
                  const marked = pickedMins[ri] && isMinCell;
                  return `<td style="padding:6px;">
                    <button type="button" class="btn btn-sm qv-cell ${marked ? "btn-green" : ""}" data-ri="${ri}" data-ci="${ci}" style="min-width:56px;font-family:var(--mono);${wrongTries > 0 && isMinCell && !marked ? "border-color:#f59e0b;background:#fef3c7;" : ""}">${v}</button>
                  </td>`;
                }).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
        <div id="qv-fb" style="margin-top:8px;font-size:13.5px;font-weight:800;color:#b91c1c;text-align:center;"></div>
        <div style="margin-top:6px;font-size:12.5px;color:#64748b;text-align:center;">💡 选做思考：如果只比草坪单图，你会换成哪套策略？（答案：甲，55 秒）</div>
      `;
      box.querySelectorAll(".qv-cell").forEach(btn => {
        btn.onclick = () => {
          const ri = parseInt(btn.dataset.ri, 10);
          const ci = parseInt(btn.dataset.ci, 10);
          const fb = document.getElementById("qv-fb");
          if (step === 1) {
            if (ci === rows[ri].minIdx) {
              pickedMins[ri] = true;
              sfx.eat(true);
              paint();
            } else {
              wrongTries++;
              paint();
              document.getElementById("qv-fb").textContent = `${rows[ri].name} 这一行三个数里最小的是 ${rows[ri].minVal}，请点选 ${rows[ri].minVal}！`;
              sfx.oops();
            }
          } else {
            if (ri === 2 && ci === rows[2].minIdx) {
              finishQuizViaVerify(lvl, wrongTries > 0);
            } else {
              wrongTries++;
              fb.textContent = "在三个已标绿的最低值（22、29、34）中，最大的是丙的 34 秒！请点选 34。";
              sfx.oops();
            }
          }
        };
      });
    };
    paint();
  }
}

// --- Type 2: Quiz Unlock (Single-Try Prediction + Post-Error Verification Task!) ---
function renderQuizLevel(card, lvl, headerHtml) {
  clearQuizCooldown();
  const shuffledOpts = shuffleQuizOptions(lvl.options);
  const letters = ["A", "B", "C"];
  let answered = false;

  const quizTableHtml = lvl.quizTable ? `
    <table style="width:100%;border-collapse:collapse;background:#fff;border:2px solid #ecd9be;border-radius:12px;overflow:hidden;text-align:center;font-size:14.5px;margin-bottom:10px;">
      <thead>
        <tr style="background:#f5ead6;color:#5a4632;">
          ${lvl.quizTable.headers.map(h => `<th style="padding:8px;">${escapeHtml(h)}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${lvl.quizTable.rows.map(r => `
          <tr style="border-bottom:1px solid #f0e3ce;font-family:var(--mono);font-weight:800;">
            <td style="padding:8px;font-family:inherit;font-weight:900;">${escapeHtml(r.name)}</td>
            ${r.vals.map(v => `<td style="padding:8px;">${v}</td>`).join("")}
          </tr>
        `).join("")}
      </tbody>
    </table>
  ` : "";

  const teacherHintHtml = platformSession.isTeacher ? (() => {
    const okIdx = shuffledOpts.findIndex(o => o.ok);
    const ans = shuffledOpts[okIdx];
    const wrongs = shuffledOpts.filter(o => !o.ok);
    return `
      <details style="margin-top:10px;background:#fefce8;border:1.5px dashed #eab308;border-radius:12px;padding:8px 12px;font-size:13px;text-align:left;">
        <summary style="cursor:pointer;font-weight:900;color:#854d0e;">👨‍🏫 教师备课提示（仅教师可见，自动对齐当前乱序字母）</summary>
        <div style="margin-top:6px;line-height:1.65;color:#422006;">
          <div><b>✅ 正确答案：选项 ${letters[okIdx] || ""} ·</b> ${escapeHtml(ans ? ans.text : "")}</div>
          <div style="margin-top:4px;"><b>🧭 讲题依据：</b>${escapeHtml(lvl.correctExplain || lvl.takeaway || "")}</div>
          <div style="margin-top:4px;"><b>误区点拨：</b>${wrongs.map(w => escapeHtml(w.hint || "")).filter(Boolean).join("；")}</div>
        </div>
      </details>
    `;
  })() : "";

  card.innerHTML = `
    ${headerHtml}
    ${lvl.promptCodeEn ? `<div id="lvl-prompt-code">${getPromptCodeCard(lvl)}</div>` : ""}
    ${quizTableHtml}
    <div class="mission-banner feedback-err" id="quiz-feedback" style="display:none;"></div>
    <div class="choice-stack" id="quiz-options">
      ${shuffledOpts.map((o, i) => `
        <button class="choice-card" data-oi="${i}">
          <span class="choice-icon">${letters[i]}</span>
          <span>${escapeHtml(o.text)}</span>
        </button>
      `).join("")}
    </div>
    <div id="quiz-verify-box" style="display:none;margin-top:12px;padding:12px 14px;background:#f5f3ff;border:2px solid #c4b5fd;border-radius:14px;text-align:left;"></div>
    ${teacherHintHtml}
  `;

  const optionBtns = [...card.querySelectorAll("#quiz-options button")];
  optionBtns.forEach(btn => {
    btn.onclick = () => {
      if (answered) return;
      answered = true;
      optionBtns.forEach(b => { b.disabled = true; });

      const idx = parseInt(btn.dataset.oi, 10);
      const opt = shuffledOpts[idx];
      const fb = document.getElementById("quiz-feedback");
      if (opt.ok) {
        btn.classList.add("selected");
        markLevelCompleted(lvl.id);
        sfx.win();
        openBigModal({
          emoji: "🎉",
          title: "预测正确！",
          unlockText: lvl.unlockText || "",
          msgType: "good",
          msg: escapeHtml(lvl.correctExplain || lvl.takeaway || "判断准确！"),
          codeFn: () => getLevelCodeCard(lvl),
          buttons: [nextLevelButton(lvl.id)]
        });
      } else {
        btn.classList.add("wrong");
        // Hide unselected options so student cannot brute-force the remaining choices!
        optionBtns.forEach((b, bi) => { if (bi !== idx) b.style.display = "none"; });
        fb.style.display = "block";
        fb.innerHTML = `🤔 你的预测（${letters[idx]}）不太对：${escapeHtml(opt.hint || "")}<br/>👇 请完成下方<b>动手验证</b>，用程序确认规律后即可过关！`;
        sfx.oops();
        const vBox = document.getElementById("quiz-verify-box");
        if (vBox && lvl.verifyTask) {
          renderQuizVerifyTask(vBox, lvl);
        }
      }
    };
  });
}

// --- Type 3: Order Puzzle ---
function renderOrderLevel(card, lvl, headerHtml) {
  state.levelDraftRules = lvl.rules.map(r => ({ ...r }));
  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner">${lvl.mission}</div>
    <div class="big-rule-list" id="order-rule-list"></div>
    <div class="stage-footer">
      <button class="btn btn-code" id="btn-order-code">💻 看底层代码</button>
      <button class="btn btn-primary btn-xl" id="btn-order-run">▶ 放它上场验证！</button>
    </div>
  `;

  const paintRules = () => {
    const list = document.getElementById("order-rule-list");
    list.innerHTML = state.levelDraftRules.map((r, i) => `
      <div class="big-rule-card">
        <span class="prio-badge">第 ${i + 1} 条</span>
        <span style="flex:1;">${r.label}</span>
        <div class="move-pair">
          ${i > 0 ? `<button class="move-btn" data-i="${i}" data-d="-1">▲ 上移</button>` : ""}
          ${i < state.levelDraftRules.length - 1 ? `<button class="move-btn" data-i="${i}" data-d="1">▼ 下移</button>` : ""}
        </div>
      </div>
    `).join("");
    list.querySelectorAll(".move-btn").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.i, 10), d = parseInt(btn.dataset.d, 10);
        const arr = state.levelDraftRules;
        [arr[i], arr[i + d]] = [arr[i + d], arr[i]];
        paintRules();
        sfx.boing();
      };
    });
  };
  paintRules();

  document.getElementById("btn-order-code").onclick = () => openCodePeekModal(() => getLevelCodeCard(lvl));
  document.getElementById("btn-order-run").onclick = () => {
    if (lvl.checkOrder && !lvl.checkOrder(state.levelDraftRules)) {
      sfx.oops();
      openBigModal({
        emoji: "📋",
        title: "顺序还差一点点！",
        msgType: "bad",
        msg: "请检查全部 4 条规则的优先级顺序：<b>生存（躲涨潮） → 保命（残血开溜） → 高价值目标（抢烤鸡） → 日常发育（吃草莓）</b>！",
        buttons: [{ label: "🔧 回去再调一下", cls: "btn-primary", onClick: () => document.getElementById("result-modal").classList.remove("open") }]
      });
      return;
    }
    launchLevelBattle(lvl, state.levelDraftRules);
  };
}

// --- Type 4: Skill Puzzle ---
function renderSkillLevel(card, lvl, headerHtml) {
  state.levelDraftSkill = lvl.initSkill || "spam";
  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner">${lvl.mission}</div>
    <div class="choice-stack" id="skill-puzzle-choices"></div>
    <div class="stage-footer">
      <button class="btn btn-code" id="btn-skill-code">💻 看底层代码</button>
      <button class="btn btn-primary btn-xl" id="btn-skill-run">▶ 上场单挑验证！</button>
    </div>
  `;

  const paintChoices = () => {
    const wrap = document.getElementById("skill-puzzle-choices");
    wrap.innerHTML = lvl.skillOptions.map(k => {
      const m = SKILL_TRIGGER_MODES[k], sel = state.levelDraftSkill === k;
      return `
        <button class="choice-card ${sel ? (m.isDumb ? "dumb-selected" : "selected") : ""}" data-k="${k}">
          <span class="choice-icon">${m.icon}</span>
          <div><div>${m.label}</div><div class="choice-sub">${m.sub}</div></div>
        </button>
      `;
    }).join("");
    wrap.querySelectorAll("button").forEach(btn => {
      btn.onclick = () => { state.levelDraftSkill = btn.dataset.k; paintChoices(); sfx.eat(state.levelDraftSkill !== "spam"); };
    });
  };
  paintChoices();

  document.getElementById("btn-skill-code").onclick = () => openCodePeekModal(() => getLevelCodeCard(lvl));
  document.getElementById("btn-skill-run").onclick = () => launchLevelBattle(lvl, null, state.levelDraftSkill);
}

// --- Type 5: Type Chinese Strategy ---
function renderTypeLevel(card, lvl, headerHtml) {
  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner">${lvl.mission}</div>
    <textarea id="level-type-input" placeholder="${escapeHtml(lvl.placeholder || "")}">${escapeHtml(lvl.prefill || "")}</textarea>
    <div class="mission-banner feedback-err" id="type-feedback" style="display:none;"></div>
    <div class="brain-box">
      <div style="font-size:15.5px;font-weight:900;color:var(--mint-dark);">🐾 小动物现在听懂了：</div>
      <div id="type-preview-rules" style="display:flex;flex-direction:column;gap:7px;"></div>
    </div>
    <div class="stage-footer">
      <button class="btn btn-primary btn-xl" id="btn-type-run">▶ 让它按我写的话上场！</button>
    </div>
  `;

  const ta = document.getElementById("level-type-input");
  const updatePreview = () => {
    const comp = compileChineseStrategy(ta.value, { strictFuzzy: true });
    document.getElementById("type-preview-rules").innerHTML = comp.rules.map(r => `
      <div class="brain-rule ${r.guessed ? "is-guessed" : ""}">
        <span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span>
        <span>${r.label}</span>
      </div>
    `).join("");
  };
  ta.oninput = updatePreview;
  updatePreview();

  document.getElementById("btn-type-run").onclick = () => {
    const comp = compileChineseStrategy(ta.value, { strictFuzzy: true });
    const err = lvl.validate ? lvl.validate(comp) : null;
    const fb = document.getElementById("type-feedback");
    if (err) {
      fb.style.display = "block";
      fb.innerHTML = `💡 ${err}`;
      sfx.oops();
      return;
    }
    fb.style.display = "none";
    if (!lvl.allowFuzzyPass) {
      state.playerStrategyText = ta.value.trim();
      saveProgress();
    }
    launchLevelBattle(lvl, comp.rules, state.playerSkillTrigger);
  };
}

// --- Type 5b: L8 Parameter Tuning 3-Trial Scientific Experiment Table ---
function renderParamLabLevel(card, lvl, headerHtml) {
  const trials = [
    { hp: "", ranHp: null, surv: null, orbs: null },
    { hp: "", ranHp: null, surv: null, orbs: null },
    { hp: "", ranHp: null, surv: null, orbs: null }
  ];
  let chosenHp = 35;

  const paint = () => {
    const validTrial = (t) => t.surv !== null && t.ranHp !== null && String(t.hp).trim() === String(t.ranHp);
    const doneCount = trials.filter(validTrial).length;
    card.innerHTML = `
      ${headerHtml}
      <div class="mission-banner info">${lvl.mission}</div>
      <div style="background:#fffaf1;border:2px solid #ecd9be;border-radius:16px;padding:14px;">
        <div style="font-size:14.5px;font-weight:900;color:#7a5a30;margin-bottom:10px;">
          📊 固定种子 #${lvl.seed} · 控制变量实验记录表（支持 5~95 任意数字；修改阈值后需重新运行该行）
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14.5px;text-align:center;">
          <thead>
            <tr style="background:#f5ead6;color:#5a4632;">
              <th style="padding:8px;border-radius:8px 0 0 8px;">实验次数</th>
              <th style="padding:8px;">逃跑阈值 (5~95%)</th>
              <th style="padding:8px;">存活时间</th>
              <th style="padding:8px;">获取食物</th>
              <th style="padding:8px;border-radius:0 8px 8px 0;">操作</th>
            </tr>
          </thead>
          <tbody>
            ${trials.map((t, i) => {
              const okRow = validTrial(t);
              return `
              <tr style="border-bottom:1.5px solid #f0e3ce;">
                <td style="padding:9px;font-weight:900;">第 ${i + 1} 次</td>
                <td style="padding:9px;">
                  <input type="number" min="5" max="95" class="lab-hp-in" data-ti="${i}" value="${escapeHtml(t.hp)}" placeholder="5~95"
                    style="width:82px;padding:6px 8px;border:2px solid #d6c3a5;border-radius:10px;font-weight:900;text-align:center;font-size:15px;" /> %
                </td>
                <td style="padding:9px;font-family:var(--mono);font-weight:900;color:${okRow ? "var(--mint-dark)" : "var(--muted)"};">
                  ${okRow ? `${t.surv} 秒` : "待运行"}
                </td>
                <td style="padding:9px;font-family:var(--mono);font-weight:900;color:${okRow ? "var(--orange-dark)" : "var(--muted)"};">
                  ${okRow ? `${t.orbs} 颗` : "待运行"}
                </td>
                <td style="padding:9px;">
                  <button class="btn btn-sm btn-green lab-run-btn" data-ti="${i}">${okRow ? "↻ 重跑" : "▶ 运行实验"}</button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
      <div class="mission-banner feedback-err" id="param-lab-fb" style="display:none;"></div>
      <div id="param-lab-reflect" style="display:${doneCount >= 3 ? "flex" : "none"};flex-direction:column;gap:10px;background:#f5f3ff;border:2px solid #ddd6fe;border-radius:16px;padding:14px;">
        <div style="font-size:15px;font-weight:900;color:#6d28d9;">🧠 实验总结（完成 3 次有效实验后解锁提交）：</div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14.5px;font-weight:800;">
          <span>我最终选择的逃跑阈值：</span>
          <input type="number" id="param-lab-final-hp" min="5" max="95" value="${chosenHp}" style="width:76px;padding:6px;border:2px solid #c4b5fd;border-radius:10px;font-weight:900;text-align:center;" /> %
        </div>
        <textarea id="param-lab-reason" rows="2" placeholder="请简述：你为什么选择这个阈值？它有什么代价（比如逃太早吃不到食物，或逃太晚容易被拍晕）？"></textarea>
        <div class="stage-footer">
          <button class="btn btn-primary btn-xl" id="btn-param-lab-finish">✅ 提交实验报告并通关 →</button>
        </div>
      </div>
    `;

    card.querySelectorAll(".lab-hp-in").forEach(el => {
      el.oninput = () => {
        const ti = parseInt(el.dataset.ti, 10);
        const nextVal = el.value.trim();
        trials[ti].hp = nextVal;
        if (trials[ti].ranHp !== null && String(trials[ti].ranHp) !== nextVal) {
          // Clear stale results immediately when parameter changes after running!
          trials[ti].ranHp = null;
          trials[ti].surv = null;
          trials[ti].orbs = null;
          const refl = document.getElementById("param-lab-reflect");
          if (refl) refl.style.display = "none";
          const tr = el.closest("tr");
          if (tr) {
            const tds = tr.querySelectorAll("td");
            if (tds[2]) { tds[2].textContent = "需重跑"; tds[2].style.color = "var(--muted)"; }
            if (tds[3]) { tds[3].textContent = "需重跑"; tds[3].style.color = "var(--muted)"; }
          }
        }
      };
    });
    card.querySelectorAll(".lab-run-btn").forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.ti, 10);
        const val = parseInt(trials[idx].hp, 10);
        const fb = document.getElementById("param-lab-fb");
        if (isNaN(val) || val < 5 || val > 95) {
          fb.style.display = "block";
          fb.textContent = "请在逃跑阈值框内输入 5~95 之间的整数后再运行！";
          sfx.oops();
          return;
        }
        fb.style.display = "none";
        const trialRes = withSavedSimulationState(() => {
          state.headless = true;
          const rules = compileChineseStrategy(`涨潮大圈来了往中间跑，体力不到 ${val}% 就绕边开溜，平时吃草莓长大`).rules;
          setupLevelBattle({ id: lvl.id, battle: { kind: "escape_trial", durationSec: lvl.durationSec || 22, biomeIdx: lvl.biomeIdx, seed: lvl.seed, bots: 4 } }, rules, "hp_65");
          let ticks = 0;
          const maxTicks = Math.round((lvl.durationSec || 22) * 60);
          while (state.running && ticks < maxTicks) { stepSimulation(FIXED_DT); ticks++; }
          const pl = state.warriors[0];
          return {
            surv: Number((pl.alive ? state.time : pl.deathTime).toFixed(1)),
            orbs: pl.orbsEaten || 0
          };
        });
        trials[idx].hp = String(val);
        trials[idx].ranHp = val;
        trials[idx].surv = trialRes.surv;
        trials[idx].orbs = trialRes.orbs;
        chosenHp = val;
        sfx.eat(true);
        paint();
      };
    });

    const finBtn = document.getElementById("btn-param-lab-finish");
    if (finBtn) {
      finBtn.onclick = () => {
        const fb = document.getElementById("param-lab-fb");
        if (trials.filter(validTrial).length < 3) {
          fb.style.display = "block"; fb.textContent = "你有修改过但尚未重新运行的实验行，请全部运行后再提交！"; sfx.oops(); return;
        }
        if (new Set(trials.map(t => t.ranHp)).size < 2) {
          fb.style.display = "block"; fb.textContent = "3 次实验都填了相同的阈值，尚未比较不同数值哦！请至少修改 1 次不同阈值并重新运行！"; sfx.oops(); return;
        }
        const finalHp = parseInt(document.getElementById("param-lab-final-hp").value, 10);
        const reason = (document.getElementById("param-lab-reason").value || "").trim();
        if (isNaN(finalHp) || finalHp < 5 || finalHp > 95) {
          fb.style.display = "block"; fb.textContent = "最终阈值请输入 5~95 之间的数字！"; sfx.oops(); return;
        }
        if (reason.length < 6) {
          fb.style.display = "block"; fb.textContent = "请至少用一句话写下你的选择理由和代价（至少 6 个字）！"; sfx.oops(); return;
        }
        state.levelDraftEditVals = { hp: finalHp };
        state.studentNote = state.studentNote
          ? `${state.studentNote}\n[第8关实验] 阈值=${finalHp}%：${reason}`
          : `[第8关实验] 阈值=${finalHp}%：${reason}`;
        markLevelCompleted(lvl.id);
        sfx.win();
        openBigModal({
          emoji: "🔬",
          title: "第 8 关实验报告完成！",
          msgType: "good",
          stats: trials.map((t, i) => ({ num: `${t.surv}s / ${t.orbs}果`, lbl: `实验${i + 1} (${t.ranHp}%)` })),
          msg: `你最终选择了 <b>${finalHp}%</b>，理由：「${escapeHtml(reason)}」。<br/>这就是工程决策：<b>没有绝对完美的参数，只有针对目标的权衡（Trade-off）！</b>`,
          codeFn: () => getLevelCodeCard(lvl, { hp: finalHp }),
          buttons: [nextLevelButton(lvl.id)]
        });
      };
    }
  };
  paint();
}

// --- Type 6: Hands-On Python-Style Logic Edit! ---
function renderCodeEditLevel(card, lvl, headerHtml) {
  state.levelDraftEditVals = {};
  const linesHtml = lvl.codeTemplate.map(line => {
    if (line.text !== undefined) {
      return `<div class="${line.comment ? "cl-cmt" : ""}">${escapeHtml(line.text)}</div>`;
    }
    const inner = line.parts.map(p => {
      if (typeof p === "string") return escapeHtml(p);
      state.levelDraftEditVals[p.id] = p.init;
      if (p.kind === "number") {
        return `<input type="text" class="code-inline-input" data-eid="${p.id}" value="${p.init}" maxlength="4" />`;
      }
      if (p.kind === "select") {
        return `<select class="code-inline-select" data-eid="${p.id}">${p.options.map(o => `<option value="${o}" ${o === p.init ? "selected" : ""}>${o}</option>`).join("")}</select>`;
      }
      return "";
    }).join("");
    return `<div>${inner}</div>`;
  }).join("");

  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner info">${lvl.mission}</div>
    <div class="code-editor-box">
      <div class="code-editor-head">
        <span>🐍 animal_ai.py（Python 风格策略逻辑 · 由确定性引擎实时执行）</span>
        <span style="color:#7bf1c8;">● 参数实时生效</span>
      </div>
      <div class="code-editor-body">${linesHtml}</div>
    </div>
    <div class="mission-banner feedback-err" id="code-edit-fb" style="display:none;"></div>
    <div class="stage-footer">
      <button class="btn btn-green btn-xl" id="btn-code-edit-run">▶ 运行我改好的参数逻辑！</button>
    </div>
  `;

  card.querySelectorAll("[data-eid]").forEach(el => {
    const sync = () => { state.levelDraftEditVals[el.dataset.eid] = el.value.trim(); };
    el.addEventListener("input", sync);
    el.addEventListener("change", sync);
  });

  document.getElementById("btn-code-edit-run").onclick = () => {
    const err = lvl.validateEdit ? lvl.validateEdit(state.levelDraftEditVals) : null;
    const fb = document.getElementById("code-edit-fb");
    if (err) {
      fb.style.display = "block";
      fb.innerHTML = `🐛 参数提示：${err}`;
      sfx.oops();
      return;
    }
    fb.style.display = "none";
    const rules = lvl.buildRulesFromEdit ? lvl.buildRulesFromEdit(state.levelDraftEditVals) : null;
    const sk = lvl.buildSkillFromEdit ? lvl.buildSkillFromEdit(state.levelDraftEditVals) : state.playerSkillTrigger;
    const extraOpts = lvl.buildOptsFromEdit ? lvl.buildOptsFromEdit(state.levelDraftEditVals) : {};
    launchLevelBattle(lvl, rules, sk, extraOpts);
  };
}

// --- Type 7: Controlled-Variable A/B Experiment (L9) ---
function renderExperimentABLevel(card, lvl, headerHtml) {
  state.levelDraftGuess = null;
  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner info">${lvl.mission}</div>
    <div class="choice-stack" id="ab-guess-choices">
      ${lvl.choices.map(c => `
        <button class="choice-card" data-gid="${c.id}">
          <span class="choice-icon">${c.icon}</span>
          <span>${c.text}</span>
        </button>
      `).join("")}
    </div>
    <div class="stage-footer">
      <button class="btn btn-primary btn-xl" id="btn-ab-run" style="display:none;">🔬 锁定种子 #${lvl.seed} · 一键双跑验证！</button>
    </div>
  `;

  card.querySelectorAll("#ab-guess-choices button").forEach(btn => {
    btn.onclick = () => {
      state.levelDraftGuess = btn.dataset.gid;
      card.querySelectorAll("#ab-guess-choices button").forEach(b => b.classList.toggle("selected", b === btn));
      document.getElementById("btn-ab-run").style.display = "inline-flex";
      sfx.eat(false);
    };
  });

  document.getElementById("btn-ab-run").onclick = () => {
    // Run deterministic headless A/B simulation on EXACT same seed for 20% vs 50%!
    const { s20, s50 } = withSavedSimulationState(() => {
      state.headless = true;
      const runOne = (hpVal) => {
        const rules = compileChineseStrategy(`涨潮大圈来了往中间跑，体力不到 ${hpVal}% 就绕边开溜，平时吃草莓长大`).rules;
        state.mode = "level_battle";
        state.activeLevelBattle = { kind: "six_top3", durationSec: 45, biomeIdx: lvl.biomeIdx, seed: lvl.seed };
        setupLevelBattle({ id: lvl.id, battle: state.activeLevelBattle }, rules, "hp_65");
        let t = 0;
        while (state.running && t < 60 * 45) { stepSimulation(FIXED_DT); t++; }
        const pl = state.warriors[0];
        return Number((pl.alive ? state.time : pl.deathTime).toFixed(1));
      };
      return { s20: runOne(20), s50: runOne(50) };
    });
    const isTie = Math.abs(s50 - s20) < 0.2;
    const winnerId = isTie ? "tie" : (s50 > s20 ? "50" : "20");
    const right = state.levelDraftGuess === winnerId;
    markLevelCompleted(lvl.id);
    sfx.win();

    openBigModal({
      emoji: isTie ? "⚖️" : (right ? "🎯" : "🔬"),
      title: isTie ? "本次实验结果打成平手！" : (right ? "你的猜想在本次实验中得到验证！" : "本次实验结果出炉啦！"),
      msgType: "good",
      stats: [
        { num: `${s20}s`, lbl: "20% 血线存活" },
        { num: `${s50}s`, lbl: "50% 血线存活" },
        { num: `#${lvl.seed}`, lbl: "锁定同一种子" }
      ],
      msg: isTie
        ? `在种子 <b>#${lvl.seed}</b> 下，20% 与 50% 血线存活时长几乎一致——<b>本次单次实验打平！</b>请思考：能仅凭这一场就证明哪组在所有地图上都更好吗？后续可在【AI 策略实验室】跑多组种子做统计检验！`
        : `在种子 <b>#${lvl.seed}</b> 下，<b>${winnerId}% 血线</b>表现更久！但请思考：<b>能仅凭这一场结果，就证明 ${winnerId}% 在所有地图上都更好吗？</b>后续我们会在【AI 策略实验室】跑 10~30 次做统计学检验！`,
      codeFn: () => getLevelCodeCard(lvl),
      buttons: [nextLevelButton(lvl.id)]
    });
  };
}

// --- Type 8: Battle Boss / Tactical Trial ---
function renderBattleBossLevel(card, lvl, headerHtml) {
  const sp = getAnimal(lvl.forceSpecies || state.selectedAnimalId);
  const startStrat = lvl.forceSpecies
    ? (lvl.defaultStrategy || PRESETS.kiter)
    : (state.playerStrategyText || lvl.defaultStrategy || PRESETS.reaper);
  let skillHtml = "";
  if (lvl.showSkillPicker) {
    skillHtml = `
      <div class="skill-bar-box" style="margin-top:0;">
        <div style="font-size:15.5px;font-weight:900;color:var(--purple-dark);">${sp.skill.icon} 你的绝招「${sp.skill.name}」触发条件：</div>
        <div class="skill-pill-row" id="boss-skill-pills"></div>
      </div>
    `;
  }

  card.innerHTML = `
    ${headerHtml}
    <div class="mission-banner">${lvl.mission}</div>
    ${lvl.biomePreviewDiff ? getBiomeDiffCodeCard(BIOMES[lvl.biomePreviewDiff[0]], BIOMES[lvl.biomePreviewDiff[1]]) : ""}
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
        <span style="font-size:15px;font-weight:900;">📝 本关出战中文秘籍（可自由微调）：</span>
        <div style="display:flex;gap:6px;">
          ${lvl.defaultStrategy ? `<button class="btn btn-sm btn-sky" id="btn-boss-load-demo">🎯 载入本关示例</button>` : ""}
          ${state.playerStrategyText ? `<button class="btn btn-sm" id="btn-boss-load-mine">📝 保留我的策略</button>` : ""}
        </div>
      </div>
      <textarea id="boss-strat-input">${escapeHtml(startStrat)}</textarea>
    </div>
    ${skillHtml}
    <div class="stage-footer">
      <button class="btn btn-code" id="btn-boss-code">💻 看底层代码</button>
      <button class="btn btn-primary btn-xl" id="btn-boss-fight">⚔️ 上场迎战！</button>
    </div>
  `;

  if (lvl.showSkillPicker) {
    renderSkillTriggerPills("boss-skill-pills");
  }

  const demoBtn = document.getElementById("btn-boss-load-demo");
  if (demoBtn) demoBtn.onclick = () => { document.getElementById("boss-strat-input").value = lvl.defaultStrategy || ""; sfx.eat(false); };
  const mineBtn = document.getElementById("btn-boss-load-mine");
  if (mineBtn) mineBtn.onclick = () => { document.getElementById("boss-strat-input").value = state.playerStrategyText || ""; sfx.eat(false); };

  document.getElementById("btn-boss-code").onclick = () => {
    const comp = compileChineseStrategy(document.getElementById("boss-strat-input").value, { strictFuzzy: true });
    state.playerRules = comp.rules;
    openCodePeekModal(() => getPlayerLiveCodeCard());
  };
  document.getElementById("btn-boss-fight").onclick = () => {
    const txt = document.getElementById("boss-strat-input").value.trim();
    if (!lvl.forceSpecies) { state.playerStrategyText = txt; saveProgress(); }
    const comp = compileChineseStrategy(txt, { strictFuzzy: true });
    launchLevelBattle(lvl, comp.rules, state.playerSkillTrigger);
  };
}

// =========================================================================
// ARENA LAUNCH & RESULT HANDLING
// =========================================================================
function launchLevelBattle(lvl, customRules = null, customSkill = null, customOpts = {}) {
  switchView("arena");
  document.body.classList.add("mode-compact");
  setupLevelBattle(lvl, customRules, customSkill, customOpts);

  const b = currentBiome();
  document.getElementById("btn-speed").textContent = "⚡ 1x";
  document.getElementById("btn-pause").textContent = "⏸ 暂停";
  document.getElementById("hud-biome").textContent = `${b.icon} ${b.name}`;
  document.getElementById("hud-mode-tag").textContent = `第 ${lvl.id} 关实战`;
  document.getElementById("btn-arena-switch-pet").style.display = "none";
  document.getElementById("btn-arena-next-biome").style.display = "none";
  document.getElementById("btn-arena-award").style.display = "none";

  showBanner(`🎮 第 ${lvl.id} 关开始！盯紧头顶带红色「★ 我」标志的小动物！`);
  sfx.grow();
  updateArenaHUD();
}

async function launchFreeArena(mode, advanceBiome = false) {
  if (state.workshopRuleLimitExceeded || (Array.isArray(state.playerRules) && state.playerRules.length > MAX_STRATEGY_RULES)) {
    showGlobalToast(`⚠️ 规则总数超过上限 ${MAX_STRATEGY_RULES} 条（含末条兜底），请精简后再上场！`);
    sfx.oops();
    return;
  }
  if (state.playerRulesSource === "local" && (!state.playerRules || !state.playerRules.length)) {
    compileWorkshopStrategy(true, true);
  }
  if (mode === "royale" && IS_HTTP_SERVER) {
    if (!platformSession.loggedIn) {
      showGlobalToast("🔑 请先登录本班账号后再进入本班纯真人自由乱斗！");
      sfx.oops();
      return;
    }
    await fetchClassRoster();
    const realPeers = cachedClassRoster.filter(r => r && !r.isMe);
    if (realPeers.length === 0) {
      showGlobalToast("⚠️ 本班目前仅有你 1 人录入数据，至少需要 2 位本班同学保存后才能开启纯本班乱斗（不添加陌生人 AI）！");
      sfx.oops();
      return;
    }
  }
  switchView("arena");
  document.body.classList.toggle("mode-compact", mode !== "royale");
  if (mode === "warmup") setupWarmupMatch(state.playerName, true);
  else setupRoyaleMatch(state.playerName, advanceBiome, cachedClassRoster, null, platformSession.userKey);

  const b = currentBiome();
  const totalCnt = state.warriors.length;
  document.getElementById("btn-speed").textContent = "⚡ 1x";
  document.getElementById("btn-pause").textContent = "⏸ 暂停";
  document.getElementById("hud-biome").textContent = mode === "royale" ? `${b.icon} ${b.name} · ${b.shortRule}` : `${b.icon} ${b.name}`;
  document.getElementById("hud-mode-tag").textContent = mode === "royale" ? `🏆 本班${totalCnt}人乱斗` : `🎈 6兽试跑`;
  document.getElementById("btn-arena-switch-pet").style.display = "inline-flex";
  document.getElementById("btn-arena-next-biome").style.display = mode === "royale" ? "inline-flex" : "none";
  document.getElementById("btn-arena-award").style.display = mode === "royale" ? "inline-flex" : "none";

  if (mode === "royale") addFeed(`${b.icon} 欢迎来到 <b>${b.name}</b>（${b.shortRule} · 本班 ${totalCnt} 位同学纯真人乱斗）！`, "storm");
  showBanner(mode === "royale" ? `${b.icon} ${b.name} · ${b.shortRule}` : "🎈 6 兽试跑对比！盯紧「★ 我」！");
  sfx.grow();
  updateArenaHUD();
  renderLeaderboard();
  if (mode === "royale") {
    showBiomeBriefModal(state.biomeIdx, { mode: "free_start" });
  }
}

function nextLevelButton(curId) {
  const isChapterEnd = curId % 5 === 0 && typeof openStageReviewModal === "function";
  const chapterId = Math.ceil(curId / 5);
  if (isChapterEnd) {
    const goNext = () => {
      if (curId >= 30) openWorkshop();
      else openLevel(curId + 1);
    };
    return {
      label: `🎓 阶段${chapterId}知识动画总结 & 随堂 3 题 →`,
      cls: "btn-purple btn-xl",
      onClick: () => {
        document.getElementById("result-modal").classList.remove("open");
        openStageReviewModal(chapterId, goNext);
      }
    };
  }
  if (curId >= 30) {
    return { label: "🎓 正式毕业！进入自由工坊与大乱斗 →", cls: "btn-primary btn-xl", onClick: () => openWorkshop() };
  }
  return { label: `进入第 ${curId + 1} 关 →`, cls: "btn-primary btn-xl", onClick: () => openLevel(curId + 1) };
}

function openBigModal({ emoji, title, unlockText = "", msg, msgType = "", stats = null, codeFn = null, buttons = [] }) {
  document.getElementById("rm-emoji").textContent = emoji;
  document.getElementById("rm-title").textContent = title;
  const unEl = document.getElementById("rm-unlock");
  if (unlockText) { unEl.style.display = "block"; unEl.textContent = unlockText; }
  else unEl.style.display = "none";

  const stEl = document.getElementById("rm-stats");
  if (stats && stats.length) {
    stEl.style.display = "grid";
    stEl.innerHTML = stats.map(s => `<div class="award-tile"><div class="num">${s.num}</div><div class="lbl">${s.lbl}</div></div>`).join("");
  } else stEl.style.display = "none";

  const msgEl = document.getElementById("rm-msg");
  msgEl.className = `modal-msg ${msgType}`;
  msgEl.innerHTML = msg;

  const codeFold = document.getElementById("rm-code-fold");
  const codeSlot = document.getElementById("rm-code-slot");
  lastResultCodeFn = codeFn;
  if (codeFn) {
    if (codeFold) { codeFold.style.display = "block"; codeFold.open = false; }
    codeSlot.innerHTML = codeFn();
  } else {
    if (codeFold) { codeFold.style.display = "none"; codeFold.open = false; }
    codeSlot.innerHTML = "";
  }

  const actEl = document.getElementById("rm-actions");
  actEl.innerHTML = "";
  buttons.forEach(b => {
    const btn = document.createElement("button");
    btn.className = `btn ${b.cls || ""}`;
    btn.textContent = b.label;
    btn.onclick = b.onClick;
    actEl.appendChild(btn);
  });
  document.getElementById("result-modal").classList.add("open");
}

function finishMatch(winner, earlyExit = false) {
  if (state.matchOver) return;
  state.matchOver = true;
  state.running = false;

  const ranking = computeMatchRanking();
  const player = state.warriors.find(w => w.isPlayer);
  const rank = ranking.findIndex(w => w.isPlayer) + 1;
  const surv = Math.round(player ? (player.alive ? state.time : player.deathTime) : 0);

  if (state.mode === "level_battle") {
    const lvl = getLevel(state.currentLevelId);
    const res = evaluateLevelBattleOutcome(lvl, player, rank);
    const traceHtml = typeof summarizeRuleExecution === "function" ? summarizeRuleExecution(player, lvl) : "";
    let migrationHtml = "";
    if (res.passed && lvl.id === 30 && player && typeof runHeadlessRoyaleTrial === "function") {
      // Strict controlled-variable transfer check: SAME headless simulator, SAME seed #202631, SAME 10 bots, ONLY biome changes!
      const sharedCfg = {
        speciesId: player.speciesId,
        rules: player.rules,
        skillTrigger: player.skillTrigger,
        skillRange: player.skillRange || null,
        seed: 202631,
        botProfile: "mixed",
        totalWarriors: 10
      };
      const ctrlMeadow = runHeadlessRoyaleTrial({ ...sharedCfg, biomeIdx: 0 });
      const ctrlVolcano = runHeadlessRoyaleTrial({ ...sharedCfg, biomeIdx: 1 });
      migrationHtml = `<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#ecfdf5;border:1.5px solid #86efac;font-size:13px;color:#14532d;text-align:left;">🌍 <b>控制变量跨场地对比（同种子 #202631 · 同对手 · 同策略，仅切换场地）</b>：🌿 阳光草坪第 <b>#${ctrlMeadow.rank}</b> 名（存活 ${ctrlMeadow.surv.toFixed(1)}s） → 🌋 甜甜火山岛第 <b>#${ctrlVolcano.rank}</b> 名（存活 ${ctrlVolcano.surv.toFixed(1)}s）。<br/><span style="color:#166534;">注：以上两组严格控制变量（独立于上方 25 秒毕业赛），且单一种子结果仅代表本组测试，可进【策略实验室】跑多组种子继续验证！</span></div>`;
    }
    if (res.passed) {
      markLevelCompleted(lvl.id);
      sfx.win();
      openBigModal({
        emoji: lvl.isBoss ? "🏆" : "🎉",
        title: lvl.id === 1 ? `呆呆兽只撑了 ${surv} 秒！` : `第 ${lvl.id} 关通关啦！`,
        unlockText: lvl.unlockText || "",
        msgType: "good",
        msg: `${res.msg}${traceHtml}${migrationHtml}`,
        codeFn: () => getLevelCodeCard(lvl),
        buttons: [nextLevelButton(lvl.id)]
      });
    } else {
      state.levelFails = state.levelFails || {};
      state.levelFails[lvl.id] = (state.levelFails[lvl.id] || 0) + 1;
      saveProgress();
      sfx.oops();
      openBigModal({
        emoji: "🔧",
        title: `第 ${lvl.id} 关还差一点！`,
        msgType: "bad",
        msg: `${res.msg}${traceHtml}`,
        codeFn: () => getLevelCodeCard(lvl),
        buttons: [{ label: "🔧 回去修改再来一次", cls: "btn-primary btn-xl", onClick: () => openLevel(lvl.id) }]
      });
    }
    return;
  }

  if (state.mode === "warmup") {
    const prev = state.lastWarmupSurv;
    state.lastWarmupSurv = surv;
    if (surv > state.bestSurv) state.bestSurv = surv;
    saveProgress();
    if (rank === 1) sfx.win();
    let diffTxt = "已记录同图基准成绩！回去改 1 句再跑，对比变强多少！";
    if (prev !== null) {
      const d = surv - prev;
      diffTxt = d > 0 ? `📈 太强了！同地图比上次<b>多活了 ${d} 秒</b>！` : d < 0 ? `📉 比上次少活了 ${-d} 秒，换个改法试试！` : `⚖️ 和上次存活一样！`;
    }
    openBigModal({
      emoji: rank === 1 ? "🏆" : "🎈",
      title: rank === 1 ? "6 兽试跑吃鸡！" : `6 兽试跑第 ${rank} 名！`,
      msgType: rank === 1 ? "good" : "",
      stats: [{ num: `#${rank}`, lbl: "排名" }, { num: `${surv}s`, lbl: "存活" }, { num: `${player.kills}`, lbl: "拍晕" }],
      msg: diffTxt,
      codeFn: () => getPlayerLiveCodeCard(),
      buttons: [
        { label: "✏️ 回工坊改 1 句", cls: "btn-sky", onClick: () => openWorkshop() },
        { label: "🏆 进 30 兽大乱斗 →", cls: "btn-primary btn-xl", onClick: () => launchFreeArena("royale", false) }
      ]
    });
    return;
  }

  // 30-Animal Royale!
  const b = currentBiome();
  if (state.activeSyncMatchMeta && platformSession.isTeacher && IS_HTTP_SERVER) {
    recordSyncMatchToLeague(state.activeSyncMatchMeta, ranking);
  }
  if (!player) {
    // Teacher Big Screen or Spectator (not in this match's roster)
    const champ = ranking[0] || winner;
    const csp = champ ? getAnimal(champ.speciesId) : null;
    sfx.win();
    const btns = [];
    if (IS_HTTP_SERVER && state.activeSyncMatchMeta) {
      btns.push({ label: "🏆 查看五境联赛总积分榜", cls: "btn-warn btn-xl", onClick: () => { document.getElementById("result-modal").classList.remove("open"); openLeagueModal(); } });
    }
    if (platformSession.isTeacher || !IS_HTTP_SERVER) {
      btns.push({ label: "👨‍🏫 回教师看板再开一局", cls: "btn-primary btn-xl", onClick: () => { document.getElementById("result-modal").classList.remove("open"); openTeacherDashboard(); } });
    }
    btns.push({ label: "🌍 换新场地看一局", cls: "", onClick: () => openNextBiomeModal() });
    const fullRankHtml = ranking.length ? `
      <div style="margin-top:10px;max-height:175px;overflow-y:auto;text-align:left;background:#fffaf1;border:1.5px solid #ecd9be;border-radius:12px;padding:7px 10px;font-size:12.5px;">
        <div style="font-weight:900;color:#7a5a30;margin-bottom:4px;">📋 本局全员完整排名（共 ${ranking.length} 位本班同学）：</div>
        ${ranking.map((w, i) => {
          const wsp = getAnimal(w.speciesId);
          return `<div style="display:flex;justify-content:space-between;padding:2px 0;border-bottom:1px dashed #f2e4ce;font-weight:${i < 3 ? "900" : "700"};">
            <span>#${i + 1} ${wsp.emoji} ${escapeHtml(w.name)} <span style="color:#6d28d9;">Lv.${w.level}</span></span>
            <span style="font-family:var(--mono);color:#524642;">${w.kills}晕 · ${Math.round(w.alive ? state.time : w.deathTime)}s</span>
          </div>`;
        }).join("")}
      </div>
    ` : "";
    openBigModal({
      emoji: "👑",
      title: champ ? `本班大乱斗冠军：${champ.name}！` : "本班大乱斗结束！",
      msgType: "good",
      stats: [
        { num: champ ? `${champ.kills}` : "0", lbl: "冠军拍晕" },
        { num: `${Math.round(state.time)}s`, lbl: "本局时长" },
        { num: `${state.warriors.length}`, lbl: "本班参战" }
      ],
      msg: (champ
        ? `在 <b>${b.icon} ${b.name}</b> 中，<b>${champ.name}</b>（${csp.emoji} ${csp.name}）夺得本班第 1 名！`
        : `本轮 <b>${b.icon} ${b.name}</b> 同步大乱斗已结束！`) + fullRankHtml,
      buttons: btns
    });
    return;
  }

  if (state.bestRank === null || rank < state.bestRank) state.bestRank = rank;
  if (surv > state.bestSurv) state.bestSurv = surv;
  saveProgress();
  if (rank === 1) sfx.win();
  const royaleBtns = [];
  if (typeof pausedStageReviewSession !== "undefined" && pausedStageReviewSession) {
    royaleBtns.push({ label: "🎓 继续未完成的阶段小结", cls: "btn-purple btn-xl", onClick: () => { document.getElementById("result-modal").classList.remove("open"); resumePausedStageReview(); } });
  }
  if (isAdvancedUnlocked()) {
    if (IS_HTTP_SERVER && state.activeSyncMatchMeta) {
      royaleBtns.push({ label: "🏆 看五境联赛总榜", cls: "btn-warn", onClick: () => { document.getElementById("result-modal").classList.remove("open"); openLeagueModal(); } });
    }
    royaleBtns.push({ label: "🐾 换一只宠物", cls: "btn-warn", onClick: () => openPetPickerModal() });
    royaleBtns.push({ label: "🧪 回工坊改秘籍", cls: "", onClick: () => openWorkshop() });
    royaleBtns.push({ label: "🌍 换新场地再打！", cls: "btn-primary", onClick: () => openNextBiomeModal() });
    royaleBtns.push({ label: "🏅 领进化奖状", cls: "btn-purple", onClick: () => openAwardView() });
  } else {
    royaleBtns.push({ label: `← 回到第 ${state.currentLevelId} 关继续闯关`, cls: "btn-primary btn-xl", onClick: () => openLevel(state.currentLevelId) });
  }
  openBigModal({
    emoji: rank === 1 ? "👑" : (rank <= 5 ? "🎉" : "🐾"),
    title: rank === 1 ? "全场第 1 名 · 吃鸡冠军！" : `全班 ${state.warriors.length} 兽大乱斗 · 第 ${rank} 名！`,
    msgType: rank <= 5 ? "good" : "",
    stats: [{ num: `#${rank}`, lbl: "全班排名" }, { num: `${surv}s`, lbl: "存活" }, { num: `${player.kills}`, lbl: "拍晕" }],
    msg: rank === 1 ? `你在 <b>${b.icon} ${b.name}</b> 称霸全场！` : `在 <b>${b.icon} ${b.name}</b> 被 <b>${player.killedBy}</b> 拍晕啦！`,
    buttons: royaleBtns
  });
}

function renderSkillTriggerPills(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.innerHTML = ["hp_65", "enemy_close", "snack_near", "spam"].map(k => {
    const m = SKILL_TRIGGER_MODES[k], sel = state.playerSkillTrigger === k;
    return `<button class="sk-pill ${sel ? (m.isDumb ? "dumb" : "selected") : ""}" data-k="${k}">${m.icon} ${m.short}</button>`;
  }).join("");
  wrap.querySelectorAll("button").forEach(btn => {
    btn.onclick = () => {
      state.playerSkillTrigger = btn.dataset.k;
      renderSkillTriggerPills(containerId);
      saveProgress();
      sfx.eat(true);
    };
  });
}

// =========================================================================
// FREE WORKSHOP, AWARD VIEW & 30-LEVEL MAP
// =========================================================================
function openWorkshop() {
  if (!isAdvancedUnlocked()) {
    showGlobalToast("🔒 请先完成全部 30 关（或等待老师放行）后再进入自由工坊！");
    openLevel(state.currentLevelId);
    return;
  }
  switchView("workshop");
  if (typeof showLabGuide === "function") showLabGuide("workshop", false);
  if (typeof updateWorkshopChallengeBadge === "function") updateWorkshopChallengeBadge();
  const sp = getAnimal(state.selectedAnimalId);
  document.getElementById("ws-title").textContent = `自由驯兽工坊 · ${sp.emoji} ${state.playerName}`;
  document.getElementById("ws-skill-title").textContent = `${sp.skill.icon} 绝招「${sp.skill.name}」触发条件：`;

  const ta = document.getElementById("strategy-input");
  if (state.playerRulesSource === "blocks" && state.playerRules && state.playerRules.length) {
    state.playerStrategyText = compiledRulesToChineseText(state.playerRules);
  }
  ta.value = state.playerStrategyText || PRESETS.reaper;

  // Render unlocked blocks! (honor classroomUnlockAll too!)
  const chipWrap = document.getElementById("ws-chips");
  chipWrap.innerHTML = UNLOCKABLE_BLOCKS.map(bl => {
    const unlocked = isLevelCompleted(bl.unlockAt) || state.completedLevels.length >= 25 || classroomUnlockAll || platformSession.isTeacher;
    return `<button class="phrase-chip ${unlocked ? "" : "locked"}" data-txt="${escapeHtml(bl.text)}" ${unlocked ? "" : `title="通过第${bl.unlockAt}关解锁"`}>${unlocked ? bl.label : `🔒 ${bl.label.replace("+ ", "")}`}</button>`;
  }).join("");
  chipWrap.querySelectorAll("button:not(.locked)").forEach(btn => {
    btn.onclick = () => {
      ta.value = ta.value.trim() ? `${ta.value.trim()}，${btn.dataset.txt}` : btn.dataset.txt;
      compileWorkshopStrategy(true);
      sfx.eat(false);
    };
  });

  renderSkillTriggerPills("ws-skill-pills");
  if (state.playerRulesSource === "blocks" && typeof setWorkshopEditorMode === "function") {
    setWorkshopEditorMode("blocks");
  } else if (state.playerRulesSource === "ai" && state.playerRules && state.playerRules.length) {
    if (typeof setWorkshopEditorMode === "function") setWorkshopEditorMode("text");
    const wrap = document.getElementById("ws-brain-rules");
    if (wrap) {
      wrap.innerHTML = state.playerRules.map(r => `
        <div class="brain-rule"><span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span><span style="flex:1;">${escapeHtml(r.label)}</span></div>
      `).join("");
    }
  } else {
    if (typeof setWorkshopEditorMode === "function") setWorkshopEditorMode("text");
    compileWorkshopStrategy(true, true);
  }
}

function compileWorkshopStrategy(forceLocal = true, skipSave = false) {
  const ta = document.getElementById("strategy-input");
  if (!ta) return;
  if (!forceLocal && state.playerRulesSource !== "local" && state.playerRules && state.playerRules.length) return;

  // Compile FIRST so state.playerRules is ALWAYS up-to-date before saveProgress()!
  const rawText = ta.value;
  const { rules, guesses } = compileChineseStrategy(rawText, { strictFuzzy: true });
  const tip = document.getElementById("ws-guess-tip");
  const wrap = document.getElementById("ws-brain-rules");
  const nonFb = rules.filter(r => !r.isFallback);

  const paintPreview = () => {
    if (!wrap) return;
    wrap.innerHTML = rules.map((r, i) => `
      <div class="brain-rule ${r.guessed ? "is-guessed" : ""}">
        <span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span>
        <span style="flex:1;">${escapeHtml(r.label)}</span>
        ${!r.isFallback && nonFb.length > 1 ? `
          <div style="display:flex;gap:4px;">
            <button class="mini-move" data-ri="${i}" data-dir="-1">▲</button>
            <button class="mini-move" data-ri="${i}" data-dir="1">▼</button>
          </div>` : ""}
      </div>
    `).join("");
    wrap.querySelectorAll(".mini-move").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.ri, 10), d = parseInt(btn.dataset.dir, 10), t = i + d;
        if (t < 0 || t >= nonFb.length) return;
        const cl = nonFb.map(x => x.sourceText);
        [cl[i], cl[t]] = [cl[t], cl[i]];
        ta.value = cl.join("，");
        compileWorkshopStrategy(true);
        sfx.boing();
      };
    });
  };

  if (rules.length > MAX_STRATEGY_RULES) {
    state.workshopRuleLimitExceeded = true;
    if (tip) {
      tip.style.display = "block";
      tip.textContent = `⚠️ 当前策略共解析出 ${rules.length} 条规则（含末条兜底规则），超过上限 ${MAX_STRATEGY_RULES} 条！请精简至 ${MAX_STRATEGY_RULES} 条以内后再保存或提交参赛。`;
    }
    paintPreview();
    return;
  }

  state.workshopRuleLimitExceeded = false;
  state.playerRulesSource = "local";
  state.playerStrategyText = rawText;
  state.playerRules = rules;
  state.playerGuesses = guesses;
  if (!skipSave) {
    // Invalidate stale block draft whenever Chinese strategy is actively edited!
    state.blockDraftRules = [];
    if (typeof resetBlockDraftCache === "function") resetBlockDraftCache([]);
  }

  if (tip) {
    if (guesses.length) { tip.style.display = "block"; tip.textContent = `⚠️ 发现模糊词！${guesses[0].guessText}`; }
    else { tip.style.display = "none"; tip.textContent = ""; }
  }
  paintPreview();

  if (!skipSave) saveProgress();
}

function openAwardView() {
  compileWorkshopStrategy(false, true);
  switchView("award");
  const sp = getAnimal(state.selectedAnimalId);
  dossierCtx.clearRect(0, 0, 170, 140);
  drawCuteAnimal(dossierCtx, 85, 78, 40, sp.id, { angle: 0.25, wobble: 0.3, level: 4 });

  document.getElementById("dos-pet-name").textContent = `${sp.emoji} ${state.playerName}`;
  document.getElementById("dos-pet-skill").textContent = `${sp.skill.icon} ${sp.skill.name}（${SKILL_TRIGGER_MODES[state.playerSkillTrigger].short}）`;
  document.getElementById("dos-stats").innerHTML = `
    <div class="award-tile"><div class="num">${state.completedLevels.length}/30</div><div class="lbl">闯关进度</div></div>
    <div class="award-tile"><div class="num" style="color:var(--mint-dark)">${state.bestSurv}s</div><div class="lbl">最长存活</div></div>
    <div class="award-tile"><div class="num" style="color:var(--purple-dark)">${state.bestRank ? "#" + state.bestRank : "待冲冠"}</div><div class="lbl">30兽最佳</div></div>
  `;
  document.getElementById("dos-badges").innerHTML = CHAPTERS.map(ch => {
    const ok = isLevelCompleted(ch.range[1]);
    return `<span class="concept-chip ${ok ? "unlocked" : ""}">${ok ? "✅" : "🔒"} ${ch.badge}</span>`;
  }).join("");
  document.getElementById("dos-code-slot").innerHTML = getPlayerLiveCodeCard();
  document.getElementById("dos-note").value = state.studentNote;
}

function openMapModal() {
  document.getElementById("map-chapters").innerHTML = CHAPTERS.map(ch => {
    const bossDone = isLevelCompleted(ch.range[1]);
    let btns = "";
    for (let id = ch.range[0]; id <= ch.range[1]; id++) {
      const done = isLevelCompleted(id), cur = id === state.currentLevelId;
      const lvl = getLevel(id);
      const icon = lvl.isBoss ? "🏆" : (lvl.type === "code_edit" ? "💻" : (lvl.type === "quiz_unlock" ? "❓" : ""));
      btns += `<button class="lvl-btn ${done ? "done" : ""} ${cur ? "current" : ""}" data-lid="${id}" title="第 ${id} 关：${escapeHtml(lvl.title || "")}">${done ? "✅" : icon} L${id}</button>`;
    }
    return `
      <div class="chapter-card">
        <div class="chapter-head">
          <span>${ch.icon} ${ch.title}</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:13px;color:${bossDone ? "var(--mint-dark)" : "var(--muted)"};">${bossDone ? "✅ " + ch.badge : ch.badge}</span>
            ${(bossDone || classroomUnlockAll || platformSession.isTeacher) ? `<button class="btn btn-sm btn-purple map-stage-rev-btn" data-cid="${ch.id}" style="padding:2px 8px;font-size:12px;">🎓 总结&3题</button>` : ""}
          </div>
        </div>
        <div class="lvl-dots">${btns}</div>
      </div>
    `;
  }).join("");

  document.getElementById("map-chapters").querySelectorAll(".lvl-btn").forEach(btn => {
    btn.onclick = () => {
      const targetId = parseInt(btn.dataset.lid, 10);
      document.getElementById("map-modal").classList.remove("open");
      openLevel(targetId, true);
    };
  });
  document.getElementById("map-chapters").querySelectorAll(".map-stage-rev-btn").forEach(btn => {
    btn.onclick = () => {
      document.getElementById("map-modal").classList.remove("open");
      if (typeof openStageReviewModal === "function") openStageReviewModal(parseInt(btn.dataset.cid, 10), null);
    };
  });
  const tBar = document.getElementById("map-teacher-bar");
  if (tBar) {
    // Only show teacher skip-all shortcuts to teacher/author or offline local file preview!
    tBar.style.display = (!IS_HTTP_SERVER || platformSession.isTeacher) ? "flex" : "none";
  }
  document.getElementById("map-modal").classList.add("open");
}

let pickerDraftAnimalId = "cat";

function openPetPickerModal() {
  pickerDraftAnimalId = state.selectedAnimalId;
  if (state.view === "arena") state.paused = true;
  document.getElementById("result-modal").classList.remove("open");
  document.getElementById("biome-modal").classList.remove("open");

  const nameIn = document.getElementById("picker-name-input");
  nameIn.value = state.playerName;

  const paintPicker = () => {
    const secretsUnlocked = state.completedLevels.length >= 30 || isLevelCompleted(30) || classroomUnlockAll || platformSession.isTeacher;
    const bossUnlocked = classroomTeacherBossUnlocked;
    const sp = getAnimal(pickerDraftAnimalId);
    const grid = document.getElementById("picker-animal-grid");
    const normals = ANIMALS.filter(a => !a.secret);
    const secrets = ANIMALS.filter(a => a.secret && !a.teacherBoss);
    const bosses = ANIMALS.filter(a => a.teacherBoss);
    grid.innerHTML = normals.map(a => `
      <div class="animal-card ${a.id === pickerDraftAnimalId ? "selected" : ""}" data-aid="${a.id}">
        <div class="em">${a.emoji}</div>
        <div class="nm">${a.name}</div>
      </div>
    `).join("") + `
      <div style="grid-column:1 / -1;margin-top:8px;padding:6px 10px;border-radius:10px;background:${secretsUnlocked ? "linear-gradient(90deg,#fff3c4,#ffe4f1)" : "#f3f0ec"};font-size:13px;font-weight:900;color:${secretsUnlocked ? "#b54708" : "#8b7e78"};display:flex;align-items:center;justify-content:space-between;">
        <span>${secretsUnlocked ? "✨ 隐藏彩蛋角色已全部解锁！（大乱斗专属）" : "🔒 隐藏神秘角色（通关全部 30 关解锁！）"}</span>
        <span>${secretsUnlocked ? "🎉 6 只可用" : "0/6"}</span>
      </div>
    ` + secrets.map(a => secretsUnlocked ? `
      <div class="animal-card ${a.id === pickerDraftAnimalId ? "selected" : ""}" data-aid="${a.id}" style="border-color:${a.id === pickerDraftAnimalId ? "#ff6b2b" : "#f6c453"};background:${a.id === pickerDraftAnimalId ? "#fff4eb" : "#fffdf2"};">
        <div class="em">${a.emoji}</div>
        <div class="nm">${a.name}</div>
      </div>
    ` : `
      <div class="animal-card" data-locked-aid="${a.id}" style="position:relative;opacity:0.6;cursor:pointer;filter:grayscale(0.45);" title="完成全部 30 关后解锁（点此预览技能）">
        <span style="position:absolute;top:4px;right:6px;font-size:11px;">🔒</span>
        <div class="em">${a.emoji}</div>
        <div class="nm">${a.name}</div>
      </div>
    `).join("") + `
      <div style="grid-column:1 / -1;margin-top:6px;padding:6px 10px;border-radius:10px;background:${bossUnlocked ? "linear-gradient(90deg,#ede9fe,#fef3c7)" : "#f3f0ec"};font-size:13px;font-weight:900;color:${bossUnlocked ? "#6d28d9" : "#8b7e78"};display:flex;align-items:center;justify-content:space-between;">
        <span>${bossUnlocked ? "👑 终极老师 BOSS 已解封！（超标慎用！）" : "👑 终极隐藏角色：李老师 & 孙老师（需教师手动单独解锁）"}</span>
        <span>${bossUnlocked ? "🔥 2 位可用" : "🔒 未解封"}</span>
      </div>
    ` + bosses.map(a => bossUnlocked ? `
      <div class="animal-card ${a.id === pickerDraftAnimalId ? "selected" : ""}" data-aid="${a.id}" style="border-color:${a.id === pickerDraftAnimalId ? "#7c3aed" : "#c084fc"};background:${a.id === pickerDraftAnimalId ? "#f5f3ff" : "#faf5ff"};">
        <div class="em">${a.emoji}</div>
        <div class="nm">${a.name}</div>
      </div>
    ` : `
      <div class="animal-card" data-locked-aid="${a.id}" style="position:relative;opacity:0.6;cursor:pointer;filter:grayscale(0.45);" title="需老师在教师看板手动单独解锁（点此预览技能）">
        <span style="position:absolute;top:4px;right:6px;font-size:11px;">🔒</span>
        <div class="em">${a.emoji}</div>
        <div class="nm">${a.name}</div>
      </div>
    `).join("");

    grid.querySelectorAll(".animal-card[data-aid]").forEach(el => {
      el.onclick = () => {
        pickerDraftAnimalId = el.dataset.aid;
        paintPicker();
        sfx.boing();
      };
    });
    grid.querySelectorAll(".animal-card[data-locked-aid]").forEach(el => {
      el.onclick = () => {
        const lsp = getAnimal(el.dataset.lockedAid);
        sfx.oops();
        document.getElementById("picker-skill-preview").innerHTML =
          `🔒 <b>${lsp.emoji} ${lsp.name}</b>（${lsp.teacherBoss ? "需教师手动解锁" : "通关 30 关解锁"}）· ${lsp.skill.icon} 绝招「<b>${lsp.skill.name}</b>」：${lsp.skill.desc}`;
      };
    });
    document.getElementById("picker-skill-preview").innerHTML =
      `<b>${sp.emoji} ${sp.name}</b> · ${sp.skill.icon} 专属绝招「<b>${sp.skill.name}</b>」：${sp.skill.desc}`;
  };
  activePetPickerRepaint = paintPicker;
  paintPicker();
  document.getElementById("pet-picker-modal").classList.add("open");
  pollClassroomState();
}

function applyPickedPet(startRoyaleNow = false) {
  const sp = getAnimal(pickerDraftAnimalId);
  const nm = (document.getElementById("picker-name-input").value || "").trim() || sp.name;
  state.selectedAnimalId = sp.id;
  state.playerStats = { ...sp.stats };
  state.playerName = nm;
  state.playerSkillTrigger = sp.skill.bestTrigger;
  saveProgress();
  document.getElementById("pet-picker-modal").classList.remove("open");
  sfx.win();

  if (startRoyaleNow) {
    launchFreeArena("royale", false);
  } else if (state.view === "workshop") {
    openWorkshop();
  } else if (state.view === "award") {
    openAwardView();
  } else {
    launchFreeArena("royale", false);
  }
}

function openNextBiomeModal() {
  document.getElementById("result-modal").classList.remove("open");
  const prevB = currentBiome();
  state.biomeIdx = (state.biomeIdx + 1) % BIOMES.length;
  const nextB = currentBiome();
  document.getElementById("bm-emoji").textContent = nextB.icon;
  document.getElementById("bm-title").textContent = `生态突变：${nextB.name}！`;
  document.getElementById("bm-desc").innerHTML = `<b>${nextB.shortRule}</b><br/>${nextB.desc}`;
  lastBiomeCodeFn = () => getBiomeDiffCodeCard(prevB, nextB);
  document.getElementById("bm-code-slot").innerHTML = lastBiomeCodeFn();
  document.getElementById("biome-modal").classList.add("open");
}

// =========================================================================
// ARENA HUD & MAIN LOOP
// =========================================================================
function updateArenaHUD() {
  const alive = state.warriors.filter(w => w.alive).length;
  document.getElementById("hud-alive").textContent = alive;
  document.getElementById("hud-total").textContent = state.warriors.length;
  document.getElementById("hud-time").textContent = state.mode === "level_battle"
    ? `剩 ${Math.max(0, Math.ceil(state.maxMatchTime - state.time))} 秒`
    : formatTime(state.time);

  const pl = state.warriors.find(w => w.isPlayer);
  if (pl) {
    const sp = getAnimal(pl.speciesId);
    document.getElementById("hud-name").textContent = `★ ${sp.emoji} ${pl.name}`;
    document.getElementById("hud-lv").textContent = `Lv.${pl.level}`;
    const pct = clamp((pl.hp / pl.maxHp) * 100, 0, 100);
    const fill = document.getElementById("hud-hp-fill");
    fill.style.width = `${pct}%`; fill.classList.toggle("low", pct < 35);
    document.getElementById("hud-hp-text").textContent = pl.alive ? `体力 ${Math.ceil(pl.hp)}/${pl.maxHp}` : "💫 晕倒退场";
    document.getElementById("hud-kills").textContent = `拍晕 ${pl.kills}`;
    document.getElementById("hud-active-rule").textContent = pl.alive ? `💭 ${pl.activeRuleLabel}` : "👀 观战中";
  }
}

function renderLeaderboard() {
  if (state.mode !== "royale") return;
  const list = document.getElementById("lb-list");
  if (!list) return;
  const sorted = [...state.warriors].sort((a, b) => a.alive !== b.alive ? (a.alive ? -1 : 1) : (a.alive ? (b.kills * 120 + b.xp) - (a.kills * 120 + a.xp) : b.deathTime - a.deathTime));
  // Show ALL participating class students (scrollable) instead of truncating to Top 8!
  list.innerHTML = sorted.map((w, idx) => {
    const rk = idx + 1, sp = getAnimal(w.speciesId);
    return `<div class="lb-row ${w.isPlayer ? "is-player" : ""} ${w.alive ? "" : "dead"}">
      <span style="font-family:var(--mono);font-weight:900;color:${rk === 1 ? "#d48800" : "var(--muted)"}">${rk}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sp.emoji} ${escapeHtml(w.name)} <small style="color:#7c3aed;">L${w.level}</small></span>
      <span style="font-family:var(--mono);color:var(--pink);text-align:right;">${w.kills}晕</span>
    </div>`;
  }).join("");
}

function init() {
  loadProgress();
  document.getElementById("btn-open-map").onclick = openMapModal;
  document.getElementById("btn-close-map").onclick = () => document.getElementById("map-modal").classList.remove("open");
  document.getElementById("btn-teacher-unlock").onclick = () => {
    state.completedLevels = LEVELS_30.map(l => l.id);
    saveProgress(); updateHeaderBar(); openMapModal(); sfx.win();
  };
  document.getElementById("btn-teacher-royale").onclick = () => {
    if (!state.playerStrategyText) state.playerStrategyText = PRESETS.reaper;
    document.getElementById("map-modal").classList.remove("open");
    launchFreeArena("royale", false);
  };
  document.getElementById("btn-reset-progress").onclick = () => {
    state.completedLevels = []; state.seenChapterLessons = []; state.currentLevelId = 1;
    saveProgress(); openLevel(1);
  };
  document.getElementById("btn-chapter-lesson").onclick = () => {
    switchView("level");
    const lvl = getLevel(state.currentLevelId);
    renderChapterLessonCard(lvl.chapter, false);
    sfx.eat(false);
  };

  document.getElementById("btn-goto-workshop").onclick = openWorkshop;
  document.getElementById("btn-sound").onclick = () => {
    sfx.enabled = !sfx.enabled;
    document.getElementById("btn-sound").textContent = sfx.enabled ? "🔊" : "🔇";
  };

  // Workshop wiring
  document.getElementById("strategy-input").addEventListener("input", () => compileWorkshopStrategy(true));
  document.getElementById("btn-ws-clear").onclick = () => { document.getElementById("strategy-input").value = ""; compileWorkshopStrategy(true); };
  document.getElementById("btn-ws-back-map").onclick = openMapModal;
  document.getElementById("btn-ws-peek-code").onclick = () => { compileWorkshopStrategy(false); openCodePeekModal(() => getPlayerLiveCodeCard()); };
  document.getElementById("btn-ws-warmup").onclick = () => launchFreeArena("warmup", false);
  document.getElementById("btn-ws-royale").onclick = () => launchFreeArena("royale", false);
  document.getElementById("btn-ws-switch-pet").onclick = () => openPetPickerModal("workshop");
  document.getElementById("btn-arena-switch-pet").onclick = () => openPetPickerModal("royale");
  document.getElementById("bm-switch-pet-btn").onclick = () => openPetPickerModal("biome");
  document.getElementById("btn-pet-picker-close").onclick = () => {
    document.getElementById("pet-picker-modal").classList.remove("open");
    if (state.view === "arena" && !state.matchOver) state.paused = false;
  };
  document.getElementById("btn-picker-rand").onclick = () => {
    document.getElementById("picker-name-input").value = FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)];
    sfx.boing();
  };
  document.getElementById("btn-pet-picker-confirm").onclick = () => applyPickedPet(false);
  document.getElementById("btn-pet-picker-royale").onclick = () => applyPickedPet(true);

  document.getElementById("btn-ws-submit-pet").onclick = submitPetToClass;
  document.getElementById("btn-ws-ai-translate").onclick = translateWithBackendAI;
  document.getElementById("btn-platform-login").onclick = requestPlatformLogin;
  document.getElementById("btn-teacher-board").onclick = () => openTeacherDashboard(false);
  document.getElementById("btn-teacher-close").onclick = () => {
    stopTeacherDashboardAutoRefresh();
    document.getElementById("teacher-modal").classList.remove("open");
  };
  document.getElementById("btn-teacher-refresh").onclick = () => openTeacherDashboard(false);
  document.getElementById("btn-teacher-league").onclick = openLeagueModal;
  document.getElementById("btn-ws-open-league").onclick = openLeagueModal;
  document.getElementById("btn-league-refresh").onclick = openLeagueModal;
  document.getElementById("btn-league-close").onclick = () => document.getElementById("league-modal").classList.remove("open");
  document.getElementById("btn-league-reset").onclick = teacherResetLeague;
  document.getElementById("btn-teacher-release-class").onclick = teacherReleaseWholeClass;
  document.getElementById("btn-teacher-toggle-boss").onclick = teacherToggleBossUnlock;
  document.getElementById("btn-teacher-big-royale").onclick = teacherStartSyncMatch;
  document.getElementById("btn-teacher-jump-class").onclick = () => {
    const lid = parseInt(document.getElementById("teacher-jump-level").value, 10) || 1;
    teacherSendControl({ forceLevelId: lid }, `📍 已下发全班跳转指令：全班同步进入 第 ${lid} 关！`);
  };
  document.getElementById("btn-teacher-pause-class").onclick = () => {
    const nextPause = !classroomPausedByTeacher;
    teacherSendControl({ classroomPaused: nextPause }, nextPause ? "⏸ 已暂停全班学生画面，请开始讲解！" : "▶ 已恢复全班操作！");
  };
  document.getElementById("btn-teacher-sync-biome").onclick = () => {
    const bm = BIOMES[teacherSelectedBiomeIdx];
    teacherSendControl({ forceBiomeIdx: teacherSelectedBiomeIdx }, `🌍 已将全班实验场地统一切换为 ${bm.icon} ${bm.name}！`);
  };

  // Arena controls
  document.getElementById("btn-arena-back").onclick = () => {
    if (typeof pausedStageReviewSession !== "undefined" && pausedStageReviewSession) {
      state.running = false;
      resumePausedStageReview();
      return;
    }
    if (state.mode === "level_battle" || !isAdvancedUnlocked()) openLevel(state.currentLevelId);
    else openWorkshop();
  };
  document.getElementById("btn-pause").onclick = () => {
    state.paused = !state.paused;
    document.getElementById("btn-pause").textContent = state.paused ? "▶ 继续" : "⏸ 暂停";
  };
  document.getElementById("btn-speed").onclick = () => {
    const sp = [1, 2, 3];
    state.speedMul = sp[(sp.indexOf(state.speedMul) + 1) % sp.length];
    document.getElementById("btn-speed").textContent = `⚡ ${state.speedMul}x`;
  };
  document.getElementById("btn-arena-next-biome").onclick = openNextBiomeModal;
  document.getElementById("btn-arena-award").onclick = openAwardView;

  // Modals & Award
  document.getElementById("btn-code-close").onclick = () => document.getElementById("code-modal").classList.remove("open");
  document.getElementById("bm-edit-btn").onclick = openWorkshop;
  document.getElementById("bm-go-btn").onclick = () => { document.getElementById("biome-modal").classList.remove("open"); launchFreeArena("royale", false); };
  document.getElementById("btn-dos-workshop").onclick = openWorkshop;
  document.getElementById("btn-dos-royale").onclick = openNextBiomeModal;
  document.getElementById("dos-note").addEventListener("input", e => { state.studentNote = e.target.value; saveProgress(); });

  // Global English Python <-> Chinese toggle
  document.addEventListener("click", e => {
    if (e.target && e.target.dataset && e.target.dataset.codeToggle === "1") {
      codeLangMode = codeLangMode === "en" ? "zh" : "en";
      refreshActiveCodeSlots();
      sfx.eat(false);
    }
  });

  // Bind modular lab, stage review & platform session controllers once after all modules are defined
  if (typeof bindAdvancedLabControls === "function") bindAdvancedLabControls();
  if (typeof bindStageReviewControls === "function") bindStageReviewControls();

  openLevel(state.currentLevelId, false, true);
  if (typeof initPlatformSession === "function") initPlatformSession();
}

let lastTs = performance.now(), uiTick = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state.view === "level" && state.currentLevelId === 1) {
    const pCanv = document.getElementById("preview-canvas");
    if (pCanv) {
      const pCtx = pCanv.getContext("2d");
      const t = ts / 1000;
      state.previewBounce = Math.max(0, state.previewBounce - 0.04);
      pCtx.clearRect(0, 0, 205, 170);
      const jumpY = Math.sin(state.previewBounce * Math.PI) * 22;
      const squash = 1 + Math.sin(state.previewBounce * Math.PI) * 0.14;
      drawCuteAnimal(pCtx, 102, 92 - jumpY, 44, adoptPreviewAnimalId || state.selectedAnimalId, { angle: Math.sin(t * 1.3) * 0.6, wobble: t * 4, level: 3, squash });
    }
  } else if (state.view === "arena") {
    if (state.running && !state.paused && !state.matchOver) {
      state.accum += dt * state.speedMul;
      let g = 0;
      while (state.accum >= FIXED_DT && g < 10) { stepSimulation(FIXED_DT); state.accum -= FIXED_DT; g++; }
    } else {
      state.accum = 0;
    }
    renderArenaCanvas(arenaCanvas, arenaCtx);
    uiTick += dt;
    if (uiTick >= 0.14) {
      uiTick = 0; updateArenaHUD(); renderLeaderboard();
    }
  }
  requestAnimationFrame(loop);
}

init();
requestAnimationFrame(loop);
