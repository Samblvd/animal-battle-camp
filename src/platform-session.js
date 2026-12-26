// =========================================================================
// PLATFORM IDENTITY LIFECYCLE, SINGLE-SOURCE PROFILE SNAPSHOT & SERIAL SYNC
// =========================================================================
const SAVE_KEY = "animal_camp_30_v1";
const IS_HTTP_SERVER = typeof location !== "undefined" && /^https?:/.test(location.protocol);
let platformSession = { hosted: false, loggedIn: false, role: "offline", userKey: null, isTeacher: false, aiEnabled: false, student: null };
let cachedClassRoster = [];

let platformProgressState = "idle"; // "idle" | "loading" | "ready" | "error"
let platformProgressReady = false;
let platformIdentityChanging = false;
let lastIdentityKey = null;
let sessionCheckSeq = 0;
let progressLoadSeq = 0;

let syncTimer = null;
let activeSyncGen = null;
let syncPendingSnapshot = null;
let syncGeneration = 0;
let lastLocalSaveOk = true;
let syncHadError = false;

function isPlatformWriteReady() {
  return !platformSession.loggedIn || (platformProgressState === "ready" && !platformIdentityChanging);
}

function computeIdentityKey(sess) {
  if (!sess) return "none";
  return JSON.stringify([
    Boolean(sess.hosted),
    Boolean(sess.loggedIn),
    String(sess.role || ""),
    String(sess.student?.kind || ""),
    String(sess.student?.id || ""),
    String(sess.student?.classId || "")
  ]);
}

function showPlatformBoundary(message, actionBtn = null) {
  let note = document.getElementById("platform-data-boundary");
  if (!note) {
    note = document.createElement("div");
    note.id = "platform-data-boundary";
    note.setAttribute("role", "status");
    note.style.cssText =
      "padding:5px 18px;font-size:12.5px;font-weight:700;color:#7a5a30;background:#fff7e6;" +
      "border-bottom:1.5px solid #ecdcc5;text-align:center;flex-shrink:0;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;";
    const header = document.querySelector("header");
    if (header) header.insertAdjacentElement("afterend", note);
    else document.body.prepend(note);
  }
  note.innerHTML = "";
  const span = document.createElement("span");
  span.textContent = message;
  note.appendChild(span);
  if (actionBtn && actionBtn.label && typeof actionBtn.onClick === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-sm btn-warn";
    btn.style.cssText = "padding:2px 10px;font-size:12px;";
    btn.textContent = actionBtn.label;
    btn.onclick = actionBtn.onClick;
    note.appendChild(btn);
  }
}

function resetInMemoryProfile() {
  Object.assign(state, {
    currentLevelId: 1,
    completedLevels: [],
    seenChapterLessons: [],
    seenLabGuides: [],
    completedChallenges: [],
    playerName: "干饭大橘",
    selectedAnimalId: "cat",
    playerStats: { ...getAnimal("cat").stats },
    playerStrategyText: "",
    playerSkillTrigger: "hp_65",
    playerSkillRange: null,
    playerRulesSource: "local",
    playerRules: [],
    blockDraftRules: [],
    workshopRuleLimitExceeded: false,
    playerGuesses: [],
    progressRev: 0,
    bestRank: null,
    bestSurv: 0,
    lastWarmupSurv: null,
    levelFails: {},
    stageQuizScores: {},
    studentNote: "",
    levelDraftRules: [],
    levelDraftSkill: "spam",
    levelDraftEditVals: {},
    levelDraftGuess: null,
    running: false,
    paused: false,
    warriors: []
  });
  if (typeof resetBlockDraftCache === "function") resetBlockDraftCache([]);
}

// Single canonical persisted profile schema shared by localStorage, POST /api/progress, and restore.
function buildProfileSnapshot() {
  const completedLevels = Array.isArray(state.completedLevels)
    ? [...new Set(state.completedLevels.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 30))]
    : [];
  const seenChapterLessons = Array.isArray(state.seenChapterLessons)
    ? [...new Set(state.seenChapterLessons.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 6))]
    : [];
  const seenLabGuides = Array.isArray(state.seenLabGuides)
    ? [...new Set(state.seenLabGuides.map(s => String(s).slice(0, 20)))].slice(0, 10)
    : [];
  const completedChallenges = Array.isArray(state.completedChallenges)
    ? [...new Set(state.completedChallenges.map(s => String(s).slice(0, 32)).filter(Boolean))].slice(0, 12)
    : [];
  const skillRange = Number(state.playerSkillRange);
  return {
    currentLevelId: clamp(Number(state.currentLevelId) || 1, 1, 30),
    completedLevels,
    seenChapterLessons,
    seenLabGuides,
    completedChallenges,
    playerName: String(state.playerName || "干饭大橘").slice(0, 16),
    selectedAnimalId: ANIMALS.some(a => a.id === state.selectedAnimalId) ? state.selectedAnimalId : "cat",
    playerStrategyText: String(state.playerStrategyText || "").slice(0, 600),
    playerRulesSource: ["local", "blocks", "ai"].includes(state.playerRulesSource) ? state.playerRulesSource : "local",
    playerRules: Array.isArray(state.playerRules) ? state.playerRules.map(r => ({ ...r })) : [],
    blockDraftRules: Array.isArray(state.blockDraftRules) ? state.blockDraftRules.map(b => ({ ...b })) : [],
    playerSkillTrigger: SKILL_TRIGGER_MODES[state.playerSkillTrigger] ? state.playerSkillTrigger : "hp_65",
    playerSkillRange: Number.isFinite(skillRange) && skillRange >= 50 && skillRange <= 900 ? Math.round(skillRange) : null,
    bestRank: Number(state.bestRank) > 0 ? Number(state.bestRank) : null,
    bestSurv: Math.max(0, Number(state.bestSurv) || 0),
    levelFails: (state.levelFails && typeof state.levelFails === "object" && !Array.isArray(state.levelFails)) ? { ...state.levelFails } : {},
    stageQuizScores: (state.stageQuizScores && typeof state.stageQuizScores === "object" && !Array.isArray(state.stageQuizScores)) ? { ...state.stageQuizScores } : {},
    studentNote: String(state.studentNote || "").slice(0, 400)
  };
}

function applyProfileSnapshot(data, opts = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return;
  if (data.currentLevelId !== undefined) {
    state.currentLevelId = clamp(Number(data.currentLevelId) || 1, 1, 30);
  }
  if (Array.isArray(data.completedLevels)) {
    state.completedLevels = [...new Set(data.completedLevels.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 30))];
  }
  if (Array.isArray(data.seenChapterLessons)) {
    state.seenChapterLessons = [...new Set(data.seenChapterLessons.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 6))];
  }
  if (Array.isArray(data.seenLabGuides)) {
    state.seenLabGuides = [...new Set(data.seenLabGuides.map(s => String(s).slice(0, 20)))].slice(0, 10);
  }
  if (Array.isArray(data.completedChallenges)) {
    state.completedChallenges = [...new Set(data.completedChallenges.map(s => String(s).slice(0, 32)).filter(Boolean))].slice(0, 12);
  }
  if (opts.includeRev) {
    state.progressRev = Number(data.progressRev) || 0;
  }
  if (typeof data.playerName === "string" && data.playerName.trim()) {
    state.playerName = data.playerName.slice(0, 16);
  }
  if (typeof data.playerStrategyText === "string") {
    state.playerStrategyText = data.playerStrategyText.slice(0, 600);
  }
  if (typeof data.studentNote === "string") {
    state.studentNote = data.studentNote.slice(0, 400);
  }
  if (["local", "blocks", "ai"].includes(data.playerRulesSource)) {
    state.playerRulesSource = data.playerRulesSource;
  }
  if (Array.isArray(data.playerRules) && data.playerRules.length) {
    state.playerRules = data.playerRules.map(r => ({ ...r }));
  }
  if (Array.isArray(data.blockDraftRules)) {
    state.blockDraftRules = data.blockDraftRules.map(b => ({ ...b }));
    if (typeof resetBlockDraftCache === "function") resetBlockDraftCache(state.blockDraftRules);
  }
  const sr = Number(data.playerSkillRange);
  if (Number.isFinite(sr) && sr >= 50 && sr <= 900) {
    state.playerSkillRange = Math.round(sr);
  }
  if (typeof data.selectedAnimalId === "string" && ANIMALS.some(a => a.id === data.selectedAnimalId)) {
    state.selectedAnimalId = data.selectedAnimalId;
    state.playerStats = { ...getAnimal(state.selectedAnimalId).stats };
  }
  if (typeof data.playerSkillTrigger === "string" && SKILL_TRIGGER_MODES[data.playerSkillTrigger]) {
    state.playerSkillTrigger = data.playerSkillTrigger;
  }
  state.bestRank = Number(data.bestRank) > 0 ? Number(data.bestRank) : null;
  state.bestSurv = Math.max(0, Number(data.bestSurv) || 0);
  state.levelFails = (data.levelFails && typeof data.levelFails === "object" && !Array.isArray(data.levelFails)) ? { ...data.levelFails } : {};
  state.stageQuizScores = (data.stageQuizScores && typeof data.stageQuizScores === "object" && !Array.isArray(data.stageQuizScores)) ? { ...data.stageQuizScores } : {};
}

function getLocalStorageKey() {
  return (platformSession.hosted && platformSession.loggedIn && platformSession.student)
    ? `${SAVE_KEY}:user:${platformSession.student.id}`
    : `${SAVE_KEY}:anonymous`;
}

function saveProgress() {
  const snap = buildProfileSnapshot();
  lastLocalSaveOk = false;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(getLocalStorageKey(), JSON.stringify(snap));
      lastLocalSaveOk = true;
    }
  } catch (_) {
    lastLocalSaveOk = false;
  }
  scheduleServerSync(snap);
}

function loadProgress() {
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(`${SAVE_KEY}:anonymous`) || localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    applyProfileSnapshot(JSON.parse(raw), { includeRev: false });
  } catch (_) {}
}

function cancelPendingServerSync() {
  syncGeneration++;
  activeSyncGen = null; // Immediately detach any prior session's in-flight request!
  clearTimeout(syncTimer);
  syncTimer = null;
  syncPendingSnapshot = null;
  syncHadError = false;
}

function scheduleServerSync(snapshot = null, immediate = false) {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  if (!isPlatformWriteReady()) return;
  syncPendingSnapshot = snapshot || buildProfileSnapshot();
  clearTimeout(syncTimer);
  syncTimer = null;
  if (activeSyncGen === syncGeneration) return; // Only wait if CURRENT session has an in-flight POST!
  if (immediate) {
    flushServerSync();
  } else {
    syncTimer = setTimeout(() => {
      syncTimer = null;
      flushServerSync();
    }, 450);
  }
}

function retryServerSyncNow() {
  scheduleServerSync(buildProfileSnapshot(), true);
}

async function flushServerSync() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn || !isPlatformWriteReady()) return;
  if (activeSyncGen === syncGeneration || !syncPendingSnapshot) return;

  const myGen = syncGeneration;
  const snap = syncPendingSnapshot;
  syncPendingSnapshot = null;
  activeSyncGen = myGen;

  try {
    const res = await fetch("./api/progress", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseRev: Number(state.progressRev) || 0,
        ...snap
      })
    });
    if (myGen !== syncGeneration) return; // Account switched while in flight; discard!

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (myGen !== syncGeneration) return;
      if (typeof data.progressRev === "number") state.progressRev = data.progressRev;
      if (syncHadError) {
        syncHadError = false;
        showPlatformBoundary(`已登录（${platformSession.student?.name || "同学"}）：进度已同步到当前账号；匿名本地草稿单独保存，不自动认领。`);
      }
    } else if (res.status === 401) {
      // Platform subdomain ticket expires after ~15 minutes: preserve in-memory progress and prompt 1-click renewal!
      syncPendingSnapshot = null;
      syncHadError = true;
      showPlatformBoundary(
        "🔑 登录凭据已到期（平台约 15 分钟自动过期），你的闯关进度仍在当前页面中，请点右侧按钮续期同步！",
        { label: "🔑 一键续期并保存", onClick: () => requestPlatformLogin() }
      );
      if (typeof showGlobalToast === "function") {
        showGlobalToast("🔑 登录凭据已过期，请点击顶部「一键续期并保存」同步你的最新关卡进度！");
      }
    } else if (res.status === 409) {
      const errData = await res.json().catch(() => ({}));
      if (myGen !== syncGeneration) return;
      const cloud = errData?.progress;
      const cloudRev = Number(cloud?.progressRev);
      const cloudDone = Array.isArray(cloud?.completedLevels) ? cloud.completedLevels.length : 0;
      const localDone = Array.isArray(snap.completedLevels) ? snap.completedLevels.length : 0;
      const cloudLvl = Number(cloud?.currentLevelId) || 1;
      const localLvl = Number(snap.currentLevelId) || 1;
      const canForwardReconcile = Boolean(
        cloud && Number.isFinite(cloudRev) &&
        localDone >= cloudDone && localLvl >= cloudLvl &&
        Number(snap._reconciledRev || 0) < cloudRev
      );
      if (canForwardReconcile) {
        // Same-device dropped response recovery: merge monotonic unions, adopt cloudRev, and retry once!
        state.progressRev = cloudRev;
        state.completedLevels = [...new Set([...(cloud.completedLevels || []), ...(state.completedLevels || [])])];
        state.seenChapterLessons = [...new Set([...(cloud.seenChapterLessons || []), ...(state.seenChapterLessons || [])])];
        state.seenLabGuides = [...new Set([...(cloud.seenLabGuides || []), ...(state.seenLabGuides || [])])].slice(0, 10);
        state.completedChallenges = [...new Set([...(cloud.completedChallenges || []), ...(state.completedChallenges || [])])].slice(0, 12);
        if (cloud.stageQuizScores && typeof cloud.stageQuizScores === "object") {
          for (const [k, v] of Object.entries(cloud.stageQuizScores)) {
            state.stageQuizScores[k] = Math.max(Number(state.stageQuizScores[k]) || 0, Number(v) || 0);
          }
        }
        if (cloud.levelFails && typeof cloud.levelFails === "object") {
          for (const [k, v] of Object.entries(cloud.levelFails)) {
            state.levelFails[k] = Math.max(Number(state.levelFails[k]) || 0, Number(v) || 0);
          }
        }
        const merged = buildProfileSnapshot();
        merged._reconciledRev = cloudRev;
        syncPendingSnapshot = merged;
      } else {
        // Cloud genuinely has newer progress than this stale tab: block overwrite and offer reload!
        syncPendingSnapshot = null;
        syncHadError = true;
        showPlatformBoundary(
          "⚠️ 云端存在更新的存档（可能在其他标签页修改过），已阻止旧快照覆盖。",
          { label: "🔄 重新读取云端进度", onClick: () => retryLoadServerProgress() }
        );
        if (typeof showGlobalToast === "function") {
          showGlobalToast("⚠️ 云端存在更新的存档，已阻止覆盖！可点击顶部提示条重新读取。");
        }
      }
    } else {
      syncPendingSnapshot = null;
      syncHadError = true;
      const localMsg = lastLocalSaveOk ? "当前修改暂仅保存在本机，不会自动补发。" : "本机存储也未写入，请暂勿关闭页面。";
      showPlatformBoundary(
        `⚠️ 云端保存失败（HTTP ${res.status}）：${localMsg}`,
        { label: "🔄 重试保存到云端", onClick: () => retryServerSyncNow() }
      );
      if (typeof showGlobalToast === "function") {
        showGlobalToast(`⚠️ 云端保存失败（HTTP ${res.status}），${localMsg}`);
      }
    }
  } catch (_) {
    if (myGen !== syncGeneration) return;
    syncPendingSnapshot = null;
    syncHadError = true;
    const localMsg = lastLocalSaveOk ? "当前修改暂仅保存在本机，不会自动补发。" : "本机存储也未写入，请暂勿关闭页面。";
    showPlatformBoundary(
      `⚠️ 网络异常导致云端保存失败：${localMsg}`,
      { label: "🔄 重试保存到云端", onClick: () => retryServerSyncNow() }
    );
    if (typeof showGlobalToast === "function") {
      showGlobalToast(`⚠️ 网络异常，云端未保存。${localMsg}`);
    }
  } finally {
    // Only the CURRENT session's request may clear activeSyncGen or trigger the next flush!
    if (activeSyncGen === myGen) {
      activeSyncGen = null;
      if (myGen === syncGeneration && syncPendingSnapshot && isPlatformWriteReady()) {
        flushServerSync();
      }
    }
  }
}

function requestPlatformLogin() {
  if (typeof window !== "undefined" && window.parent && window.parent !== window) {
    window.parent.postMessage({ type: "rdfz:lesson-identity" }, "*");
  }
}

async function loadServerProgress(loadSeq) {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  platformProgressState = "loading";
  platformProgressReady = false;
  platformIdentityChanging = true;
  cancelPendingServerSync();
  cachedClassRoster = [];

  // Always start an authenticated session from a clean slate (never claim anonymous draft).
  resetInMemoryProfile();
  if (platformSession.student?.name) {
    state.playerName = platformSession.student.name.slice(0, 12);
  }
  showPlatformBoundary("正在读取登录账号记录；匿名本地草稿单独保留，不会自动认领。");

  try {
    const response = await fetch("./api/progress", { credentials: "same-origin", cache: "no-store" });
    if (loadSeq !== progressLoadSeq) return;
    if (!response.ok) throw new Error(`PROGRESS_LOAD_${response.status}`);
    const payload = await response.json();
    if (loadSeq !== progressLoadSeq) return;
    if (!payload || typeof payload !== "object" || !("progress" in payload)) throw new Error("INVALID_PROGRESS");
    const progress = payload.progress;
    if (progress !== null && (typeof progress !== "object" || Array.isArray(progress))) throw new Error("INVALID_PROGRESS");

    if (progress) {
      applyProfileSnapshot(progress, { includeRev: true });
    }
    platformProgressState = "ready";
    platformProgressReady = true;
    platformIdentityChanging = false;
    if (typeof updateHeaderBar === "function") updateHeaderBar();
    if (typeof openLevel === "function") openLevel(state.currentLevelId, true, true);
    showPlatformBoundary(`已登录（${platformSession.student?.name || "同学"}）：后续操作自动保存到当前账号；匿名本地草稿单独保存，不自动认领。`);
  } catch (_) {
    if (loadSeq !== progressLoadSeq) return;
    platformProgressState = "error";
    platformProgressReady = false;
    platformIdentityChanging = false;
    if (typeof updateHeaderBar === "function") updateHeaderBar();
    if (typeof openLevel === "function") openLevel(1, true, true);
    showPlatformBoundary(
      "账号记录读取失败，已暂停服务端保存和参战提交；匿名本地草稿仍单独保留。",
      { label: "🔄 重试读取账号记录", onClick: () => retryLoadServerProgress() }
    );
  }
}

function retryLoadServerProgress() {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  loadServerProgress(++progressLoadSeq);
}

async function fetchPlatformSession() {
  if (!IS_HTTP_SERVER || typeof fetch !== "function") return;
  const myCheckSeq = ++sessionCheckSeq;
  try {
    const res = await fetch("./api/session", { credentials: "same-origin", cache: "no-store" });
    if (myCheckSeq !== sessionCheckSeq || !res.ok) return;
    const nextSession = await res.json();
    if (myCheckSeq !== sessionCheckSeq) return;

    const nextKey = computeIdentityKey(nextSession);
    const isInitial = lastIdentityKey === null;
    const changed = nextKey !== lastIdentityKey;

    platformSession = nextSession;
    if (typeof updatePlatformUI === "function") updatePlatformUI();

    // Critical anti-flicker & race guard: duplicate snapshots with identical identity
    // NEVER cancel an in-flight loadServerProgress() or reset state!
    // If prior save failed (e.g. after 15-min cookie renewal), immediately flush in-memory progress!
    if (!changed) {
      if (nextSession.loggedIn && syncHadError && isPlatformWriteReady()) {
        retryServerSyncNow();
      }
      if (nextSession.loggedIn && typeof pendingSubmitPetAfterReauth !== "undefined" && pendingSubmitPetAfterReauth && isPlatformWriteReady() && typeof submitPetToClass === "function") {
        pendingSubmitPetAfterReauth = false;
        submitPetToClass();
      }
      if (nextSession.loggedIn && typeof matchJoinNeedsReauth !== "undefined" && matchJoinNeedsReauth && typeof pollClassroomState === "function") {
        matchJoinNeedsReauth = false;
        pollClassroomState();
      }
      return;
    }
    lastIdentityKey = nextKey;

    if (nextSession.loggedIn) {
      await loadServerProgress(++progressLoadSeq);
    } else {
      progressLoadSeq++; // Cancel any in-flight progress load from previous account
      cancelPendingServerSync();
      platformProgressState = "idle";
      platformProgressReady = false;
      platformIdentityChanging = false;
      cachedClassRoster = [];
      showPlatformBoundary("匿名本地草稿与登录后的服务端记录分开保存，不自动认领。点击「学生登录」后可保存课堂记录。");
      // Only reset UI if transitioning FROM a logged-in account back to anonymous
      if (!isInitial) {
        resetInMemoryProfile();
        loadProgress();
        if (typeof updateHeaderBar === "function") updateHeaderBar();
        if (typeof openLevel === "function") openLevel(state.currentLevelId, true, true);
      }
    }
  } catch (_) {}
}

function initPlatformSession() {
  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.data?.type !== "rdfz:lesson-identity-changed") return;
    fetchPlatformSession();
  });

  if (IS_HTTP_SERVER) {
    const login = document.getElementById("btn-platform-login");
    if (login) login.style.display = "inline-flex";
    showPlatformBoundary("匿名本地草稿与登录后的服务端记录分开保存，不自动认领。点击「学生登录」后可保存课堂记录。");
    fetchPlatformSession();
  }
}
