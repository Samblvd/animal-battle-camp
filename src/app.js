// =========================================================================
// 5. 30-LEVEL SCIENCE CAMP CONTROLLER + AUTO-SAVE + FREE WORKSHOP & ROYALE
// =========================================================================
const arenaCanvas = document.getElementById("arena-canvas");
const arenaCtx = arenaCanvas.getContext("2d");
const dossierCanvas = document.getElementById("dossier-canvas");
const dossierCtx = dossierCanvas.getContext("2d");

const SAVE_KEY = "animal_camp_30_v1";
const IS_HTTP_SERVER = typeof location !== "undefined" && /^https?:/.test(location.protocol);
let platformSession = { hosted: false, loggedIn: false, role: "offline", userKey: null, isTeacher: false, aiEnabled: false, student: null };
let cachedClassRoster = [];
let classroomUnlockAll = false;
let classroomTeacherBossUnlocked = false;
let classroomPausedByTeacher = false;
let lastForceLevelSeq = 0;
let lastForceBiomeSeq = 0;
let lastHandledMatchId = null;
let classroomPollTimer = null;
let teacherSelectedBiomeIdx = 0;
let syncTimer = null;
let lastResultCodeFn = null;
let lastPeekCodeFn = null;
let lastBiomeCodeFn = null;

function requestPlatformLogin() {
  if (typeof window !== "undefined" && window.parent && window.parent !== window) {
    window.parent.postMessage({ type: "rdfz:lesson-identity" }, "*");
  }
}

async function fetchPlatformSession() {
  if (!IS_HTTP_SERVER || typeof fetch !== "function") return;
  try {
    const res = await fetch("./api/session", { credentials: "same-origin" });
    if (!res.ok) return;
    platformSession = await res.json();
    updatePlatformUI();
    if (platformSession.loggedIn) {
      await loadServerProgress();
      await fetchClassRoster();
    }
  } catch (_) {}
}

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
  if (aiBtn) aiBtn.style.display = "inline-flex";
  if (subBtn) subBtn.style.display = "inline-flex";
  updateHeaderBar();
  if (IS_HTTP_SERVER) startClassroomPoller();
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
  if (!IS_HTTP_SERVER || typeof fetch !== "function") return;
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
    // Teacher Sync Experimental Biome
    if (data.forceBiomeSeq && data.forceBiomeSeq !== lastForceBiomeSeq && typeof data.forceBiomeIdx === "number") {
      const isFresh = lastForceBiomeSeq !== 0 || (Date.now() - Number(data.forceBiomeSeq) < 25000);
      lastForceBiomeSeq = data.forceBiomeSeq;
      if (isFresh) {
        state.biomeIdx = clamp(data.forceBiomeIdx, 0, BIOMES.length - 1);
        const bm = BIOMES[state.biomeIdx];
        showGlobalToast(`🌍 老师已统一将实验场地切换为：${bm.icon} ${bm.name}！`);
      }
    }
    // Authenticated one-shot match fetch: anonymous visitors NEVER auto-join or receive roster data!
    const meta = data.matchMeta;
    if (meta && meta.matchId && meta.matchId !== lastHandledMatchId) {
      const ageMs = Date.now() - (Number(meta.startedAt) || 0);
      lastHandledMatchId = meta.matchId;
      if (platformSession.loggedIn && ageMs >= -5000 && ageMs <= 30000) {
        const mRes = await fetch(`./api/match/data?matchId=${encodeURIComponent(meta.matchId)}`, { credentials: "same-origin", cache: "no-store" });
        if (mRes.ok) {
          const { match } = await mRes.json();
          if (match) launchSynchronizedRoyale(match);
        }
      }
    }
  } catch (_) {}
}

function startClassroomPoller() {
  if (!IS_HTTP_SERVER || classroomPollTimer) return;
  pollClassroomState();
  classroomPollTimer = setInterval(pollClassroomState, 2000);
}

function launchSynchronizedRoyale(syncMatch) {
  // Pause any in-progress chapter review and dismiss all modals so nothing blocks the live match!
  if (typeof pauseStageReviewForMatch === "function") pauseStageReviewForMatch();
  ["result-modal", "map-modal", "code-modal", "teacher-modal", "pet-picker-modal", "biome-modal", "lab-modal", "evo-modal", "teacher-key-modal"].forEach(id => {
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
  document.getElementById("hud-biome").textContent = `${b.icon} ${b.name}`;
  document.getElementById("hud-mode-tag").textContent = `🔥 全班同步第${syncMatch.round || 1}轮`;
  document.getElementById("btn-arena-switch-pet").style.display = isAdvancedUnlocked() ? "inline-flex" : "none";
  document.getElementById("btn-arena-next-biome").style.display = platformSession.isTeacher ? "inline-flex" : "none";
  document.getElementById("btn-arena-award").style.display = isAdvancedUnlocked() ? "inline-flex" : "none";

  addFeed(`🔥 老师开启了全班同步 ${totalCnt} 兽大乱斗（种子 #${syncMatch.seed}）！`, "storm");
  showBanner(`🔥 全班同步开赛！${b.icon} ${b.name} · ${totalCnt} 兽同局实时决战！`);
  sfx.win();
  updateArenaHUD();
  renderLeaderboard();
}

async function loadServerProgress() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  try {
    const res = await fetch("./api/progress", { credentials: "same-origin" });
    if (!res.ok) return;
    const { progress } = await res.json();
    if (!progress) return;
    state.currentLevelId = clamp(progress.currentLevelId || 1, 1, 30);
    state.completedLevels = Array.isArray(progress.completedLevels) ? progress.completedLevels : [];
    state.seenChapterLessons = Array.isArray(progress.seenChapterLessons) ? progress.seenChapterLessons : [];
    if (progress.playerName) state.playerName = progress.playerName;
    if (progress.selectedAnimalId) {
      state.selectedAnimalId = progress.selectedAnimalId;
      state.playerStats = { ...getAnimal(progress.selectedAnimalId).stats };
    }
    if (progress.playerStrategyText) state.playerStrategyText = progress.playerStrategyText;
    if (progress.playerSkillTrigger) state.playerSkillTrigger = progress.playerSkillTrigger;
    if (progress.bestRank) state.bestRank = progress.bestRank;
    if (progress.bestSurv) state.bestSurv = progress.bestSurv;
    if (progress.studentNote) state.studentNote = progress.studentNote;
    updateHeaderBar();
    if (state.view === "level") openLevel(state.currentLevelId, true);
  } catch (_) {}
}

function scheduleServerSync() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    try {
      const res = await fetch("./api/progress", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseRev: Number(state.progressRev) || 0,
          currentLevelId: state.currentLevelId,
          completedLevels: state.completedLevels,
          seenChapterLessons: state.seenChapterLessons,
          seenLabGuides: state.seenLabGuides || [],
          playerName: state.playerName,
          selectedAnimalId: state.selectedAnimalId,
          playerStrategyText: state.playerStrategyText,
          playerRulesSource: state.playerRulesSource || "local",
          playerRules: state.playerRules || [],
          blockDraftRules: state.blockDraftRules || [],
          playerSkillTrigger: state.playerSkillTrigger,
          playerSkillRange: state.playerSkillRange || null,
          bestRank: state.bestRank,
          bestSurv: state.bestSurv,
          levelFails: state.levelFails || {},
          stageQuizScores: state.stageQuizScores || {},
          studentNote: state.studentNote
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (typeof data.progressRev === "number") state.progressRev = data.progressRev;
      } else if (res.status === 409) {
        showGlobalToast("⚠️ 云端存在更新的存档（可能在其他标签页修改过），已阻止覆盖！请刷新页面同步最新进度。");
      } else {
        showGlobalToast(`⚠️ 云端保存失败（HTTP ${res.status}），当前修改暂仅保存在本机，请稍后重试！`);
      }
    } catch (_) {
      showGlobalToast("⚠️ 网络中断，当前修改仅保存在本机，恢复网络后将自动重试同步。");
    }
  }, 500);
}

async function fetchClassRoster() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  try {
    const res = await fetch("./api/class-roster", { credentials: "same-origin" });
    if (res.ok) {
      const data = await res.json();
      cachedClassRoster = Array.isArray(data.roster) ? data.roster : [];
    }
  } catch (_) {}
}

async function submitPetToClass() {
  const st = document.getElementById("ws-sync-status");
  if (platformSession.hosted && !platformSession.loggedIn) {
    requestPlatformLogin();
    if (st) st.textContent = "请先在弹窗中完成学生登录，再提交萌兽参战！";
    return;
  }
  if (state.playerRulesSource === "local" || !state.playerRules || !state.playerRules.length) {
    compileWorkshopStrategy(true);
  }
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
    if (res.status === 401) { requestPlatformLogin(); return; }
    if (res.ok) {
      await fetchClassRoster();
      if (st) st.textContent = `✅ 已提交「${state.playerName}」进入全班 30 兽大战名单（当前全班已提交 ${cachedClassRoster.length} 只）！`;
      sfx.win();
    }
  } catch (_) {
    if (st) st.textContent = "网络稍慢，本地试玩不受影响～";
  }
}

async function translateWithBackendAI() {
  const st = document.getElementById("ws-sync-status");
  if (platformSession.hosted && !platformSession.loggedIn) {
    requestPlatformLogin();
    if (st) st.textContent = "请先登录学生账号再使用平台 AI 翻译！";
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
    state.playerRules = data.rules.map((r, i) => ({
      id: `ai_${i}`, priority: i + 1, condition: r.condition, action: r.action, label: r.label, sourceText: "AI翻译"
    }));
    state.playerRulesSource = "ai";
    state.playerStrategyText = text;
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

async function openTeacherDashboard() {
  const body = document.getElementById("teacher-board-body");
  body.innerHTML = "<div style='padding:16px;text-align:center;font-weight:800;'>⏳ 正在读取全班闯关数据...</div>";
  document.getElementById("teacher-modal").classList.add("open");

  const paintBiomes = () => {
    const wrap = document.getElementById("teacher-biome-picks");
    if (!wrap) return;
    wrap.innerHTML = BIOMES.map((b, i) => `
      <button class="btn btn-sm ${i === teacherSelectedBiomeIdx ? "btn-green" : ""}" data-bi="${i}">${b.icon} ${b.name}</button>
    `).join("");
    wrap.querySelectorAll("button").forEach(btn => {
      btn.onclick = () => { teacherSelectedBiomeIdx = parseInt(btn.dataset.bi, 10); paintBiomes(); sfx.eat(false); };
    });
  };
  paintBiomes();

  try {
    const res = await fetch("./api/teacher/summary", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) {
      body.innerHTML = "<div class='mission-banner feedback-err'>仅教师入口可查看全班数据。</div>";
      return;
    }
    const { students, roster, failDistribution, unlockAll, teacherBossUnlocked, classroomPaused } = await res.json();
    cachedClassRoster = roster || [];
    classroomTeacherBossUnlocked = Boolean(teacherBossUnlocked);
    classroomPausedByTeacher = Boolean(classroomPaused);
    const relBtn = document.getElementById("btn-teacher-release-class");
    if (relBtn) relBtn.textContent = unlockAll ? "✅ 全班已放行进工坊" : "🔓 全班放行进自由工坊";
    const bossBtn = document.getElementById("btn-teacher-toggle-boss");
    if (bossBtn) bossBtn.textContent = classroomTeacherBossUnlocked ? "👑 老师彩蛋已解锁（点此收回）" : "👑 解锁李老师 & 孙老师彩蛋";
    const pauseBtn = document.getElementById("btn-teacher-pause-class");
    if (pauseBtn) pauseBtn.textContent = classroomPausedByTeacher ? "▶ 恢复全班操作" : "⏸ 全班暂停讲题";
    const seenKeys = new Set(students.map(s => s.userKey));
    const mergedList = [...students];
    for (const r of (roster || [])) {
      if (r && r.userKey && !seenKeys.has(r.userKey)) {
        seenKeys.add(r.userKey);
        mergedList.push({
          userKey: r.userKey,
          studentName: r.studentName || "已提交参战账号",
          playerName: r.petName || "萌兽",
          selectedAnimalId: r.speciesId || "cat",
          playerStrategyText: r.strategyText || "仅提交了参战作品",
          completedLevels: [],
          currentLevelId: 1
        });
      }
    }
    if (!mergedList.length) {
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
    body.innerHTML = `
      <div style="margin-bottom:10px;font-weight:900;color:var(--mint-dark);">
        全班已参与：${mergedList.length} 人 · 已提交参战萌兽：${roster.length} 只（支持最多 40 人同场）
      </div>
      ${failBarHtml}
      ${mergedList.map(s => {
        const sp = getAnimal(s.selectedAnimalId);
        const done = s.completedLevels?.length || 0;
        const quizEntries = s.stageQuizScores && typeof s.stageQuizScores === "object" ? Object.entries(s.stageQuizScores) : [];
        const quizSum = quizEntries.reduce((a, [, v]) => a + (Number(v) || 0), 0);
        const quizLabel = quizEntries.length > 0
          ? ` · 各章最佳首次命中 ${quizSum}/18（已答 ${quizEntries.length}/6 章）`
          : " · 随堂题未作答";
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#fffaf1;border:2px solid #ecd9be;border-radius:13px;margin-bottom:8px;">
            <div>
              <div style="font-weight:900;font-size:15.5px;">${sp.emoji} ${escapeHtml(s.studentName)}（${escapeHtml(s.playerName)}）</div>
              <div style="font-size:13px;color:var(--muted);margin-top:2px;">策略：${escapeHtml((s.playerStrategyText || "闯关中…").slice(0, 48))}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
              <div style="text-align:right;">
                <div style="font-family:var(--mono);font-weight:900;color:var(--orange-dark);font-size:16px;">${done} / 30 关</div>
                <div style="font-size:12px;color:var(--muted);">当前 L${s.currentLevelId || 1}${quizLabel}</div>
              </div>
              <button class="btn btn-sm teacher-del-stu" data-uk="${escapeHtml(s.userKey || "")}" data-nm="${escapeHtml(s.studentName || s.playerName || "该账号")}" style="padding:4px 9px;font-size:12px;color:#b91c1c;border-color:#fca5a5;" title="删除该账号存档与参战作品">🗑️ 删除</button>
            </div>
          </div>
        `;
      }).join("")}
    `;
    body.querySelectorAll(".teacher-del-stu").forEach(btn => {
      btn.onclick = () => teacherDeleteStudent(btn.dataset.uk, btn.dataset.nm);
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

async function teacherDeleteStudent(userKey, displayName) {
  if (!userKey) return;
  if (typeof confirm === "function" && !confirm(`确定删除「${displayName}」的闯关存档与参战作品吗？（删除后不可恢复）`)) return;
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
  } catch (_) { sfx.oops(); }
}

async function teacherClearAllTestData() {
  if (typeof confirm === "function" && !confirm("⚠️ 确定清空当前班级【全部学生存档、参战名单与课堂状态】吗？此操作不可恢复，建议仅在正式开课前清场测试数据时使用！")) return;
  const body = document.getElementById("teacher-board-body");
  try {
    const res = await fetch("./api/teacher/clear-all", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true })
    });
    if (res.ok) {
      classroomUnlockAll = false;
      classroomTeacherBossUnlocked = false;
      classroomPausedByTeacher = false;
      showGlobalToast("🧹 已清空全部测试数据，班级已恢复干净状态！");
      sfx.win();
      await openTeacherDashboard();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (body) body.innerHTML = `<div class='mission-banner feedback-err'>⚠️ 清空失败（HTTP ${res.status}）：${escapeHtml(errData.error || "请确认教师身份")}</div>` + body.innerHTML;
      sfx.oops();
    }
  } catch (_) { sfx.oops(); }
}

function saveProgress() {
  try {
    if (typeof localStorage !== "undefined") {
      // Isolate anonymous local drafts from logged-in student accounts
      const key = (platformSession.hosted && platformSession.loggedIn && platformSession.student)
        ? `${SAVE_KEY}:user:${platformSession.student.id}`
        : `${SAVE_KEY}:anonymous`;
      localStorage.setItem(key, JSON.stringify({
        currentLevelId: state.currentLevelId,
        completedLevels: state.completedLevels,
        seenChapterLessons: state.seenChapterLessons,
        seenLabGuides: state.seenLabGuides || [],
        playerName: state.playerName,
        selectedAnimalId: state.selectedAnimalId,
        playerStrategyText: state.playerStrategyText,
        playerRulesSource: state.playerRulesSource || "local",
        playerRules: state.playerRules || [],
        blockDraftRules: state.blockDraftRules || [],
        playerSkillTrigger: state.playerSkillTrigger,
        playerSkillRange: state.playerSkillRange || null,
        bestRank: state.bestRank,
        bestSurv: state.bestSurv,
        levelFails: state.levelFails || {},
        stageQuizScores: state.stageQuizScores || {},
        studentNote: state.studentNote
      }));
    }
  } catch (_) {}
  scheduleServerSync();
}

function loadProgress() {
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(`${SAVE_KEY}:anonymous`) || localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.currentLevelId) state.currentLevelId = clamp(d.currentLevelId, 1, 30);
    if (Array.isArray(d.completedLevels)) state.completedLevels = d.completedLevels;
    if (Array.isArray(d.seenChapterLessons)) state.seenChapterLessons = d.seenChapterLessons;
    if (Array.isArray(d.seenLabGuides)) state.seenLabGuides = d.seenLabGuides;
    if (d.playerName) state.playerName = d.playerName;
    if (d.selectedAnimalId) {
      state.selectedAnimalId = d.selectedAnimalId;
      state.playerStats = { ...getAnimal(d.selectedAnimalId).stats };
    }
    if (d.playerStrategyText) state.playerStrategyText = d.playerStrategyText;
    if (["local", "blocks", "ai"].includes(d.playerRulesSource)) state.playerRulesSource = d.playerRulesSource;
    if (Array.isArray(d.playerRules) && d.playerRules.length) state.playerRules = d.playerRules;
    if (Array.isArray(d.blockDraftRules) && d.blockDraftRules.length) state.blockDraftRules = d.blockDraftRules;
    if (d.playerSkillTrigger) state.playerSkillTrigger = d.playerSkillTrigger;
    if (Number.isFinite(Number(d.playerSkillRange)) && Number(d.playerSkillRange) >= 50) state.playerSkillRange = Number(d.playerSkillRange);
    if (d.bestRank) state.bestRank = d.bestRank;
    if (d.bestSurv) state.bestSurv = d.bestSurv;
    if (d.levelFails && typeof d.levelFails === "object") state.levelFails = d.levelFails;
    if (d.stageQuizScores && typeof d.stageQuizScores === "object") state.stageQuizScores = d.stageQuizScores;
    if (d.studentNote) state.studentNote = d.studentNote;
  } catch (_) {}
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
  if (classroomUnlockAll || platformSession.isTeacher) return 30;
  if (state.completedLevels.length === 0) return 1;
  return Math.min(30, Math.max(...state.completedLevels) + 1);
}

function isAdvancedUnlocked() {
  return Boolean(classroomUnlockAll || platformSession.isTeacher || isLevelCompleted(30) || state.completedLevels.length >= 30);
}

function updateHeaderBar() {
  const doneCnt = state.completedLevels.length;
  const pct = Math.max(4, Math.round((doneCnt / 30) * 100));
  document.getElementById("camp-bar-fill").style.width = `${pct}%`;
  document.getElementById("camp-label").textContent =
    state.view === "workshop" ? "🧪 自由驯兽工坊"
      : state.view === "award" ? "🏅 我的进化奖状"
      : state.mode === "royale" && state.view === "arena" ? `🏆 ${state.warriors.length || 30}兽大乱斗`
      : `🗺️ 第 ${state.currentLevelId} / 30 关（已通 ${doneCnt}）`;

  const unlockedFree = isAdvancedUnlocked();
  document.getElementById("btn-goto-workshop").style.display = unlockedFree ? "inline-flex" : "none";
  document.getElementById("btn-goto-royale").style.display = unlockedFree ? "inline-flex" : "none";
  const labBtn = document.getElementById("btn-open-lab");
  const evoBtn = document.getElementById("btn-open-evo");
  if (labBtn) labBtn.style.display = unlockedFree ? "inline-flex" : "none";
  if (evoBtn) evoBtn.style.display = unlockedFree ? "inline-flex" : "none";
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
    const el = document.getElementById("rm-code-slot");
    if (el && el.style.display !== "none") el.innerHTML = lastResultCodeFn();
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
function openLevel(levelId, skipLessonCheck = false) {
  state.currentLevelId = clamp(levelId, 1, 30);
  saveProgress();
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

// --- Type 2: Quiz Unlock ---
function renderQuizLevel(card, lvl, headerHtml) {
  const teacherHintHtml = platformSession.isTeacher ? (() => {
    const okIdx = lvl.options.findIndex(o => o.ok);
    const ans = lvl.options[okIdx];
    const wrongs = lvl.options.filter(o => !o.ok);
    return `
      <details style="margin-top:10px;background:#fefce8;border:1.5px dashed #eab308;border-radius:12px;padding:8px 12px;font-size:13px;text-align:left;">
        <summary style="cursor:pointer;font-weight:900;color:#854d0e;">👨‍🏫 教师备课提示（仅教师可见，点此展开答案与讲题思路）</summary>
        <div style="margin-top:6px;line-height:1.65;color:#422006;">
          <div><b>✅ 正确答案：选项 ${["A", "B", "C"][okIdx] || ""} ·</b> ${escapeHtml(ans ? ans.text : "")}</div>
          <div style="margin-top:4px;"><b>🧭 讲题思考步骤：</b><br/>
            ① 先让学生读上方代码中的变量/条件顺序，独立预测分支走向。<br/>
            ② 核心知识点：${escapeHtml(lvl.takeaway || "")}<br/>
            ③ 误区纠偏：${wrongs.map(w => escapeHtml(w.hint || "")).filter(Boolean).join("；")}
          </div>
        </div>
      </details>
    `;
  })() : "";

  card.innerHTML = `
    ${headerHtml}
    ${lvl.promptCodeEn ? `<div id="lvl-prompt-code">${getPromptCodeCard(lvl)}</div>` : ""}
    <div class="mission-banner feedback-err" id="quiz-feedback" style="display:none;"></div>
    <div class="choice-stack" id="quiz-options">
      ${lvl.options.map((o, i) => `
        <button class="choice-card" data-oi="${i}">
          <span class="choice-icon">${o.icon}</span>
          <span>${o.text}</span>
        </button>
      `).join("")}
    </div>
    ${teacherHintHtml}
  `;

  card.querySelectorAll("#quiz-options button").forEach(btn => {
    btn.onclick = () => {
      const opt = lvl.options[parseInt(btn.dataset.oi, 10)];
      const fb = document.getElementById("quiz-feedback");
      if (opt.ok) {
        btn.classList.add("selected");
        markLevelCompleted(lvl.id);
        sfx.win();
        openBigModal({
          emoji: "🎉",
          title: "答对啦！",
          unlockText: lvl.unlockText || "",
          msgType: "good",
          msg: `太聪明了！你一眼看穿了底层逻辑！`,
          codeFn: () => getLevelCodeCard(lvl),
          buttons: [nextLevelButton(lvl.id)]
        });
      } else {
        btn.classList.add("wrong");
        fb.style.display = "block";
        fb.innerHTML = `🤔 再想一下哦：${opt.hint}`;
        sfx.oops();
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
        const prevHeadless = state.headless;
        state.headless = true;
        const rules = compileChineseStrategy(`涨潮大圈来了往中间跑，体力不到 ${val}% 就绕边开溜，平时吃草莓长大`).rules;
        setupLevelBattle({ id: lvl.id, battle: { kind: "escape_trial", durationSec: lvl.durationSec || 22, biomeIdx: lvl.biomeIdx, seed: lvl.seed, bots: 4 } }, rules, "hp_65");
        let ticks = 0;
        const maxTicks = Math.round((lvl.durationSec || 22) * 60);
        while (state.running && ticks < maxTicks) { stepSimulation(FIXED_DT); ticks++; }
        const pl = state.warriors[0];
        trials[idx].hp = String(val);
        trials[idx].ranHp = val;
        trials[idx].surv = Number((pl.alive ? state.time : pl.deathTime).toFixed(1));
        trials[idx].orbs = pl.orbsEaten || 0;
        state.running = false;
        state.headless = prevHeadless;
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
    const prevHeadless = state.headless;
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
    const s20 = runOne(20);
    const s50 = runOne(50);
    state.running = false;
    state.headless = prevHeadless;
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
    const paintSk = () => {
      const wrap = document.getElementById("boss-skill-pills");
      wrap.innerHTML = ["hp_65", "enemy_close", "snack_near", "spam"].map(k => {
        const m = SKILL_TRIGGER_MODES[k], sel = state.playerSkillTrigger === k;
        return `<button class="sk-pill ${sel ? (m.isDumb ? "dumb" : "selected") : ""}" data-k="${k}">${m.icon} ${m.short}</button>`;
      }).join("");
      wrap.querySelectorAll("button").forEach(btn => {
        btn.onclick = () => { state.playerSkillTrigger = btn.dataset.k; paintSk(); saveProgress(); sfx.eat(true); };
      });
    };
    paintSk();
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
  if (state.playerRulesSource === "local" || !state.playerRules || !state.playerRules.length) {
    compileWorkshopStrategy(true);
  }
  if (mode === "royale" && IS_HTTP_SERVER && platformSession.loggedIn) {
    await fetchClassRoster();
  }
  switchView("arena");
  document.body.classList.toggle("mode-compact", mode !== "royale");
  if (mode === "warmup") setupWarmupMatch(state.playerName, true);
  else setupRoyaleMatch(state.playerName, advanceBiome, cachedClassRoster, null, platformSession.userKey);

  const b = currentBiome();
  document.getElementById("btn-speed").textContent = "⚡ 1x";
  document.getElementById("btn-pause").textContent = "⏸ 暂停";
  document.getElementById("hud-biome").textContent = `${b.icon} ${b.name}`;
  document.getElementById("hud-mode-tag").textContent = mode === "royale" ? `🏆 30兽大乱斗` : `🎈 6兽热身`;
  document.getElementById("btn-arena-switch-pet").style.display = "inline-flex";
  document.getElementById("btn-arena-next-biome").style.display = mode === "royale" ? "inline-flex" : "none";
  document.getElementById("btn-arena-award").style.display = mode === "royale" ? "inline-flex" : "none";

  if (mode === "royale") addFeed(`${b.icon} 欢迎来到 <b>${b.name}</b>！`, "storm");
  showBanner(mode === "royale" ? `${b.icon} ${b.name} · 30 兽大乱斗开打！` : "🎈 6 兽热身对比！盯紧「★ 我」！");
  sfx.grow();
  updateArenaHUD();
  renderLeaderboard();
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

  const codeSlot = document.getElementById("rm-code-slot");
  lastResultCodeFn = codeFn;
  if (codeFn) { codeSlot.style.display = "block"; codeSlot.innerHTML = codeFn(); }
  else { codeSlot.style.display = "none"; codeSlot.innerHTML = ""; }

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
  state.matchOver = true;
  state.running = false;

  const alive = state.warriors.filter(w => w.alive).sort((a, b) => (b.kills * 100 + b.hp) - (a.kills * 100 + a.hp));
  const ranking = [...alive, ...[...state.eliminationsOrder].reverse()];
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
      title: rank === 1 ? "热身赛吃鸡！" : `热身赛第 ${rank} 名！`,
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
  if (!player) {
    // Teacher Big Screen or Spectator (not in this match's roster)
    const champ = ranking[0] || winner;
    const csp = champ ? getAnimal(champ.speciesId) : null;
    sfx.win();
    const btns = [];
    if (platformSession.isTeacher || !IS_HTTP_SERVER) {
      btns.push({ label: "👨‍🏫 回教师看板再开一局", cls: "btn-primary btn-xl", onClick: () => { document.getElementById("result-modal").classList.remove("open"); openTeacherDashboard(); } });
    }
    btns.push({ label: "🌍 换新场地看一局", cls: "", onClick: () => openNextBiomeModal() });
    openBigModal({
      emoji: "👑",
      title: champ ? `全班大乱斗冠军：${champ.name}！` : "全班 30 兽大乱斗结束！",
      msgType: "good",
      stats: [
        { num: champ ? `${champ.kills}` : "0", lbl: "冠军拍晕" },
        { num: `${Math.round(state.time)}s`, lbl: "本局时长" },
        { num: `${state.warriors.length}`, lbl: "同场萌兽" }
      ],
      msg: champ
        ? `在 <b>${b.icon} ${b.name}</b> 中，<b>${champ.name}</b>（${csp.emoji} ${csp.name}）一路笑到最后，夺得全班第 1 名！`
        : `本轮 <b>${b.icon} ${b.name}</b> 同步大乱斗已结束！`,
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
  const sp = getAnimal(state.selectedAnimalId);
  document.getElementById("ws-title").textContent = `自由驯兽工坊 · ${sp.emoji} ${state.playerName}`;
  document.getElementById("ws-skill-title").textContent = `${sp.skill.icon} 绝招「${sp.skill.name}」触发条件：`;

  const ta = document.getElementById("strategy-input");
  if (!ta.value.trim()) ta.value = state.playerStrategyText || PRESETS.reaper;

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

  const paintPills = () => {
    const wrap = document.getElementById("ws-skill-pills");
    wrap.innerHTML = ["hp_65", "enemy_close", "snack_near", "spam"].map(k => {
      const m = SKILL_TRIGGER_MODES[k], sel = state.playerSkillTrigger === k;
      return `<button class="sk-pill ${sel ? (m.isDumb ? "dumb" : "selected") : ""}" data-k="${k}">${m.icon} ${m.short}</button>`;
    }).join("");
    wrap.querySelectorAll("button").forEach(btn => {
      btn.onclick = () => { state.playerSkillTrigger = btn.dataset.k; paintPills(); saveProgress(); sfx.eat(true); };
    });
  };
  paintPills();
  if (state.playerRulesSource === "blocks" && typeof setWorkshopEditorMode === "function") {
    setWorkshopEditorMode("blocks");
  } else if (state.playerRulesSource === "ai" && state.playerRules && state.playerRules.length) {
    const wrap = document.getElementById("ws-brain-rules");
    if (wrap) {
      wrap.innerHTML = state.playerRules.map(r => `
        <div class="brain-rule"><span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span><span style="flex:1;">${escapeHtml(r.label)}</span></div>
      `).join("");
    }
  } else {
    compileWorkshopStrategy(true);
  }
}

function compileWorkshopStrategy(forceLocal = true) {
  const ta = document.getElementById("strategy-input");
  if (!ta) return;
  if (!forceLocal && state.playerRulesSource !== "local" && state.playerRules && state.playerRules.length) return;
  state.playerRulesSource = "local";
  state.playerStrategyText = ta.value;
  saveProgress();
  const { rules, guesses } = compileChineseStrategy(ta.value, { strictFuzzy: true });
  state.playerRules = rules; state.playerGuesses = guesses;

  const tip = document.getElementById("ws-guess-tip");
  if (guesses.length) { tip.style.display = "block"; tip.textContent = `⚠️ 发现模糊词！${guesses[0].guessText}`; }
  else tip.style.display = "none";

  const nonFb = rules.filter(r => !r.isFallback);
  const wrap = document.getElementById("ws-brain-rules");
  wrap.innerHTML = rules.map((r, i) => `
    <div class="brain-rule ${r.guessed ? "is-guessed" : ""}">
      <span class="prio-badge" style="font-size:13px;padding:3px 8px;">第${r.priority}条</span>
      <span style="flex:1;">${r.label}</span>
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
      compileWorkshopStrategy();
      sfx.boing();
    };
  });
}

function openAwardView() {
  compileWorkshopStrategy();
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
  const maxU = highestUnlockedLevel();
  document.getElementById("map-chapters").innerHTML = CHAPTERS.map(ch => {
    const bossDone = isLevelCompleted(ch.range[1]);
    let btns = "";
    for (let id = ch.range[0]; id <= ch.range[1]; id++) {
      const done = isLevelCompleted(id), cur = id === state.currentLevelId, locked = id > maxU;
      const lvl = getLevel(id);
      const icon = lvl.isBoss ? "🏆" : (lvl.type === "code_edit" ? "💻" : (lvl.type === "quiz_unlock" ? "❓" : ""));
      btns += `<button class="lvl-btn ${done ? "done" : ""} ${cur ? "current" : ""} ${locked ? "locked" : ""}" data-lid="${id}" ${locked ? "disabled" : ""}>${done ? "✅" : icon} L${id}</button>`;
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

  document.getElementById("map-chapters").querySelectorAll(".lvl-btn:not(.locked)").forEach(btn => {
    btn.onclick = () => openLevel(parseInt(btn.dataset.lid, 10));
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
  const top = sorted.slice(0, 8);
  const pl = state.warriors.find(w => w.isPlayer);
  if (pl && sorted.indexOf(pl) >= 8) top[7] = pl;
  list.innerHTML = top.map(w => {
    const rk = sorted.indexOf(w) + 1, sp = getAnimal(w.speciesId);
    return `<div class="lb-row ${w.isPlayer ? "is-player" : ""} ${w.alive ? "" : "dead"}">
      <span style="font-family:var(--mono);font-weight:900;color:${rk === 1 ? "#d48800" : "var(--muted)"}">${rk}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sp.emoji} ${w.name}</span>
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
  document.getElementById("btn-goto-royale").onclick = () => launchFreeArena("royale", false);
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
  document.getElementById("btn-teacher-board").onclick = openTeacherDashboard;
  document.getElementById("btn-teacher-close").onclick = () => document.getElementById("teacher-modal").classList.remove("open");
  document.getElementById("btn-teacher-refresh").onclick = openTeacherDashboard;
  document.getElementById("btn-teacher-release-class").onclick = teacherReleaseWholeClass;
  document.getElementById("btn-teacher-toggle-boss").onclick = teacherToggleBossUnlock;
  document.getElementById("btn-teacher-clear-all").onclick = teacherClearAllTestData;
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

  openLevel(state.currentLevelId);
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
    state.accum += dt * state.speedMul;
    let g = 0;
    while (state.accum >= FIXED_DT && g < 10) { stepSimulation(FIXED_DT); state.accum -= FIXED_DT; g++; }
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
