// Platform identity lifecycle. Bundled after app.js in the same script scope.
// The initial session fetch is asynchronous, so these bindings are installed
// before its continuation reads or writes authenticated progress.
let platformProgressReady = false;
let platformIdentityChanging = false;
const scheduleProgressSync = scheduleServerSync;
const submitCurrentPet = submitPetToClass;
const translateCurrentStrategy = translateWithBackendAI;

function showPlatformBoundary(message) {
  let note = document.getElementById("platform-data-boundary");
  if (!note) {
    note = document.createElement("p");
    note.id = "platform-data-boundary";
    note.setAttribute("role", "status");
    note.style.cssText = "margin:8px 12px;font-size:14px;line-height:1.6;";
    const login = document.getElementById("btn-platform-login");
    if (login && login.parentElement) login.parentElement.insertAdjacentElement("afterend", note);
    else document.body.prepend(note);
  }
  note.textContent = message;
}

requestPlatformLogin = function () {
  window.parent.postMessage({ type: "rdfz:lesson-identity" }, "*");
};

scheduleServerSync = function () {
  if (!platformProgressReady || platformIdentityChanging) return;
  scheduleProgressSync();
};

loadServerProgress = async function () {
  if (!IS_HTTP_SERVER || !platformSession.loggedIn || platformIdentityChanging) return;
  platformProgressReady = false;
  clearTimeout(syncTimer);
  cachedClassRoster = [];
  // Start each authenticated session from an empty profile, never the
  // anonymous draft or the previous account's in-memory state.
  Object.assign(state, {
    currentLevelId: 1,
    completedLevels: [],
    seenChapterLessons: [],
    playerName: "干饭大橘",
    selectedAnimalId: "cat",
    playerStats: { ...getAnimal("cat").stats },
    playerStrategyText: "",
    playerSkillTrigger: "hp_65",
    playerRules: [],
    playerGuesses: [],
    versions: [],
    bestRank: null,
    bestSurv: 0,
    studentNote: "",
    levelDraftRules: [],
    levelDraftSkill: "spam",
    levelDraftEditVals: {},
    levelDraftGuess: null,
    running: false,
    paused: false,
    warriors: []
  });
  showPlatformBoundary("正在读取登录账号记录；匿名本地草稿单独保留，不会自动认领。");
  try {
    const response = await fetch("./api/progress", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("PROGRESS_LOAD_FAILED");
    const payload = await response.json();
    if (!payload || typeof payload !== "object" || !("progress" in payload)) throw new Error("INVALID_PROGRESS");
    if (platformIdentityChanging) return;
    const progress = payload.progress;
    if (progress !== null && (typeof progress !== "object" || Array.isArray(progress))) throw new Error("INVALID_PROGRESS");
    if (progress) {
      state.currentLevelId = clamp(Number(progress.currentLevelId) || 1, 1, 30);
      state.completedLevels = Array.isArray(progress.completedLevels)
        ? progress.completedLevels.filter(id => Number.isInteger(id) && id >= 1 && id <= 30) : [];
      state.seenChapterLessons = Array.isArray(progress.seenChapterLessons)
        ? progress.seenChapterLessons.filter(id => Number.isInteger(id) && id >= 1 && id <= 6) : [];
      for (const [key, limit] of [["playerName", 16], ["playerStrategyText", 600], ["studentNote", 400]]) {
        if (typeof progress[key] === "string") state[key] = progress[key].slice(0, limit);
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
    }
    updateHeaderBar();
    openLevel(state.currentLevelId, true);
    platformProgressReady = true;
    showPlatformBoundary("已登录：后续操作保存到当前账号的服务端记录。匿名本地草稿分开保存，不自动认领。");
  } catch (_) {
    updateHeaderBar();
    openLevel(1, true);
    showPlatformBoundary("账号记录读取失败，已暂停服务端保存和参战提交。请刷新重试；匿名本地草稿仍单独保留。");
  }
};

submitPetToClass = async function () {
  if (platformSession.loggedIn && (!platformProgressReady || platformIdentityChanging)) {
    showPlatformBoundary("账号记录尚未就绪，请等待加载完成；读取失败时请刷新重试。");
    return;
  }
  return submitCurrentPet();
};

translateWithBackendAI = async function () {
  if (platformSession.loggedIn && (!platformProgressReady || platformIdentityChanging)) {
    showPlatformBoundary("请等待账号记录加载完成后再使用 AI 翻译。");
    return;
  }
  return translateCurrentStrategy();
};

// init() assigned the original function values directly to these buttons.
document.getElementById("btn-platform-login").onclick = requestPlatformLogin;
document.getElementById("btn-ws-submit-pet").onclick = submitPetToClass;
document.getElementById("btn-ws-ai-translate").onclick = translateWithBackendAI;

window.addEventListener("message", event => {
  if (event.source !== window.parent || event.data?.type !== "rdfz:lesson-identity-changed") return;
  event.stopImmediatePropagation();
  platformIdentityChanging = true;
  platformProgressReady = false;
  clearTimeout(syncTimer);
  // A fresh document discards previous account state and outstanding UI work.
  window.location.reload();
}, true);

if (IS_HTTP_SERVER) {
  const login = document.getElementById("btn-platform-login");
  login.style.display = "inline-flex";
  showPlatformBoundary("匿名本地草稿与登录后的服务端记录分开保存，不自动认领。点击「学生登录」后可保存课堂记录。");
}
