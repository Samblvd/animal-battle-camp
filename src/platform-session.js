// Platform identity lifecycle. Bundled after app.js in the same script scope.
// Deduplicates repeated rdfz:lesson-identity-changed snapshots so the first screen
// NEVER enters a reload/flicker loop, while strictly isolating anonymous drafts
// from logged-in student accounts.
let platformProgressReady = false;
let platformIdentityChanging = false;
let lastIdentityKey = null;
let sessionSeq = 0;

const origScheduleServerSync = scheduleServerSync;
const origSubmitPetToClass = submitPetToClass;
const origTranslateWithBackendAI = translateWithBackendAI;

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

function showPlatformBoundary(message) {
  let note = document.getElementById("platform-data-boundary");
  if (!note) {
    note = document.createElement("div");
    note.id = "platform-data-boundary";
    note.setAttribute("role", "status");
    note.style.cssText =
      "padding:5px 18px;font-size:12.5px;font-weight:700;color:#7a5a30;background:#fff7e6;" +
      "border-bottom:1.5px solid #ecdcc5;text-align:center;flex-shrink:0;";
    const header = document.querySelector("header");
    if (header) header.insertAdjacentElement("afterend", note);
    else document.body.prepend(note);
  }
  note.textContent = message;
}

function resetInMemoryProfile() {
  Object.assign(state, {
    currentLevelId: 1,
    completedLevels: [],
    seenChapterLessons: [],
    seenLabGuides: [],
    playerName: "干饭大橘",
    selectedAnimalId: "cat",
    playerStats: { ...getAnimal("cat").stats },
    playerStrategyText: "",
    playerSkillTrigger: "hp_65",
    playerSkillRange: null,
    playerRulesSource: "local",
    playerRules: [],
    blockDraftRules: [],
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
}

requestPlatformLogin = function () {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: "rdfz:lesson-identity" }, "*");
  }
};

scheduleServerSync = function () {
  if (!platformProgressReady || platformIdentityChanging) return;
  origScheduleServerSync();
};

loadServerProgress = async function (seq) {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn) return;
  platformProgressReady = false;
  clearTimeout(syncTimer);
  cachedClassRoster = [];
  // Always start an authenticated session from a clean slate (never claim anonymous draft).
  resetInMemoryProfile();
  if (platformSession.student?.name) {
    state.playerName = platformSession.student.name.slice(0, 12);
  }
  showPlatformBoundary("正在读取登录账号记录；匿名本地草稿单独保留，不会自动认领。");
  try {
    const response = await fetch("./api/progress", { credentials: "same-origin", cache: "no-store" });
    if (seq !== sessionSeq) return;
    if (!response.ok) throw new Error("PROGRESS_LOAD_FAILED");
    const payload = await response.json();
    if (seq !== sessionSeq) return;
    if (!payload || typeof payload !== "object" || !("progress" in payload)) throw new Error("INVALID_PROGRESS");
    const progress = payload.progress;
    if (progress !== null && (typeof progress !== "object" || Array.isArray(progress))) throw new Error("INVALID_PROGRESS");
    if (progress) {
      state.currentLevelId = clamp(Number(progress.currentLevelId) || 1, 1, 30);
      state.completedLevels = Array.isArray(progress.completedLevels)
        ? progress.completedLevels.filter(id => Number.isInteger(id) && id >= 1 && id <= 30) : [];
      state.seenChapterLessons = Array.isArray(progress.seenChapterLessons)
        ? progress.seenChapterLessons.filter(id => Number.isInteger(id) && id >= 1 && id <= 6) : [];
      state.seenLabGuides = Array.isArray(progress.seenLabGuides)
        ? progress.seenLabGuides.map(s => String(s)).slice(0, 10) : [];
      state.progressRev = Number(progress.progressRev) || 0;
      for (const [key, limit] of [["playerName", 16], ["playerStrategyText", 600], ["studentNote", 400]]) {
        if (typeof progress[key] === "string" && progress[key].trim()) state[key] = progress[key].slice(0, limit);
      }
      if (["local", "blocks", "ai"].includes(progress.playerRulesSource)) {
        state.playerRulesSource = progress.playerRulesSource;
      }
      if (Array.isArray(progress.playerRules) && progress.playerRules.length) {
        state.playerRules = progress.playerRules;
      }
      if (Array.isArray(progress.blockDraftRules) && progress.blockDraftRules.length) {
        state.blockDraftRules = progress.blockDraftRules;
      }
      if (Number.isFinite(Number(progress.playerSkillRange)) && Number(progress.playerSkillRange) >= 50) {
        state.playerSkillRange = Number(progress.playerSkillRange);
      }
      if (typeof progress.selectedAnimalId === "string" && ANIMALS.some(a => a.id === progress.selectedAnimalId)) {
        state.selectedAnimalId = progress.selectedAnimalId;
        state.playerStats = { ...getAnimal(state.selectedAnimalId).stats };
      }
      if (["hp_65", "enemy_close", "snack_near", "spam"].includes(progress.playerSkillTrigger)) {
        state.playerSkillTrigger = progress.playerSkillTrigger;
      }
      state.bestRank = Number(progress.bestRank) > 0 ? Number(progress.bestRank) : null;
      state.bestSurv = Math.max(0, Number(progress.bestSurv) || 0);
      state.levelFails = (progress.levelFails && typeof progress.levelFails === "object" && !Array.isArray(progress.levelFails)) ? progress.levelFails : {};
      state.stageQuizScores = (progress.stageQuizScores && typeof progress.stageQuizScores === "object" && !Array.isArray(progress.stageQuizScores)) ? progress.stageQuizScores : {};
    }
    platformProgressReady = true;
    updateHeaderBar();
    openLevel(state.currentLevelId, true);
    showPlatformBoundary(`已登录（${platformSession.student?.name || "同学"}）：后续操作自动保存到当前账号；匿名本地草稿单独保存，不自动认领。`);
  } catch (_) {
    if (seq !== sessionSeq) return;
    updateHeaderBar();
    openLevel(1, true);
    showPlatformBoundary("账号记录读取失败，已暂停服务端保存和参战提交。请刷新重试；匿名本地草稿仍单独保留。");
  }
};

fetchPlatformSession = async function () {
  if (!IS_HTTP_SERVER || typeof fetch !== "function") return;
  const mySeq = ++sessionSeq;
  try {
    const res = await fetch("./api/session", { credentials: "same-origin", cache: "no-store" });
    if (mySeq !== sessionSeq || !res.ok) return;
    const nextSession = await res.json();
    if (mySeq !== sessionSeq) return;

    const nextKey = computeIdentityKey(nextSession);
    const isInitial = lastIdentityKey === null;
    const changed = nextKey !== lastIdentityKey;

    platformSession = nextSession;
    updatePlatformUI();
    if (typeof pollClassroomState === "function") pollClassroomState();

    // Critical anti-flicker guard: duplicate snapshots with identical identity do NOTHING!
    if (!changed) return;
    lastIdentityKey = nextKey;

    if (nextSession.loggedIn) {
      platformIdentityChanging = true;
      await loadServerProgress(mySeq);
      if (mySeq !== sessionSeq) return;
      platformIdentityChanging = false;
      await fetchClassRoster();
    } else {
      platformProgressReady = false;
      platformIdentityChanging = false;
      clearTimeout(syncTimer);
      cachedClassRoster = [];
      showPlatformBoundary("匿名本地草稿与登录后的服务端记录分开保存，不自动认领。点击「学生登录」后可保存课堂记录。");
      // Only reset UI if we actually transitioned FROM a logged-in account back to anonymous!
      if (!isInitial) {
        resetInMemoryProfile();
        loadProgress();
        updateHeaderBar();
        openLevel(state.currentLevelId, true);
      }
    }
  } catch (_) {}
};

submitPetToClass = async function () {
  if (platformSession.loggedIn && (!platformProgressReady || platformIdentityChanging)) {
    showPlatformBoundary("账号记录尚未就绪，请等待加载完成；读取失败时请刷新重试。");
    return;
  }
  return origSubmitPetToClass();
};

translateWithBackendAI = async function () {
  if (platformSession.loggedIn && (!platformProgressReady || platformIdentityChanging)) {
    showPlatformBoundary("请等待账号记录加载完成后再使用 AI 翻译。");
    return;
  }
  return origTranslateWithBackendAI();
};

// Re-bind buttons to guarded wrappers
document.getElementById("btn-platform-login").onclick = requestPlatformLogin;
document.getElementById("btn-ws-submit-pet").onclick = submitPetToClass;
document.getElementById("btn-ws-ai-translate").onclick = translateWithBackendAI;

// Listen to host identity changes cleanly without reloading the iframe.
window.addEventListener("message", event => {
  if (event.source !== window.parent || event.data?.type !== "rdfz:lesson-identity-changed") return;
  event.stopImmediatePropagation();
  fetchPlatformSession();
}, true);

if (IS_HTTP_SERVER) {
  const login = document.getElementById("btn-platform-login");
  if (login) login.style.display = "inline-flex";
  showPlatformBoundary("匿名本地草稿与登录后的服务端记录分开保存，不自动认领。点击「学生登录」后可保存课堂记录。");
  // Trigger initial deduplicated session check cleanly
  fetchPlatformSession();
}
