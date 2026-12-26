import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8089);
const HOST = process.env.HOST || "0.0.0.0";
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const APP_DATA_DIR = path.join(DATA_DIR, "animal-battle-camp");
const STUDENTS_DIR = path.join(APP_DATA_DIR, "students");
const ROSTER_FILE = path.join(APP_DATA_DIR, "class-roster.json");
const ROOM_FILE = path.join(APP_DATA_DIR, "classroom-state.json");
const LEAGUE_FILE = path.join(APP_DATA_DIR, "league-standings.json");

// Simple per-key write lock (ONLY wraps short local filesystem I/O, NEVER network/AI calls!)
const writeLocks = new Map();
async function withFileLock(key, fn) {
  const prev = writeLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise(r => { release = r; });
  const tail = prev.then(() => next);
  writeLocks.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (writeLocks.get(key) === tail) writeLocks.delete(key);
  }
}

async function atomicWriteJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function readJsonStrict(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return { ok: true, missing: false, data: JSON.parse(raw) };
  } catch (err) {
    if (err && err.code === "ENOENT") return { ok: true, missing: true, data: null };
    return { ok: false, missing: false, error: err };
  }
}

const MAX_STRATEGY_RULES = 14;

function sanitizeCompiledRules(rules) {
  if (!Array.isArray(rules)) return null;
  return rules.map((r, i) => ({
    id: String(r?.id || `cr_${i}`).slice(0, 24),
    priority: i + 1,
    condition: r?.condition && typeof r.condition === "object" ? r.condition : { type: "always" },
    action: r?.action && typeof r.action === "object" ? r.action : { type: "roam_center" },
    label: String(r?.label || "策略规则").slice(0, 80),
    isFallback: Boolean(r?.isFallback)
  }));
}

function sanitizeBlockDraft(blocks) {
  if (!Array.isArray(blocks)) return null;
  return blocks.map((b, i) => ({
    id: String(b?.id || `blk_${i}`).slice(0, 28),
    c1Type: String(b?.c1Type || "always").slice(0, 24),
    c1Val: Number.isFinite(Number(b?.c1Val)) ? Number(b.c1Val) : 35,
    useAnd: Boolean(b?.useAnd),
    c2Type: String(b?.c2Type || "enemy_near").slice(0, 24),
    c2Val: Number.isFinite(Number(b?.c2Val)) ? Number(b.c2Val) : 200,
    actType: String(b?.actType || "roam_center").slice(0, 24)
  }));
}

function buildPublicMatchForViewer(match, viewerSession) {
  if (!match) return null;
  const roster = Array.isArray(match.roster) ? match.roster : [];
  return {
    matchId: match.matchId,
    round: match.round,
    seed: match.seed,
    biomeIdx: match.biomeIdx,
    startedAt: match.startedAt,
    roster: roster.map((peer, idx) => {
      const isMe = Boolean(viewerSession?.userKey && peer.userKey === viewerSession.userKey);
      const safePet = String(peer.petName || `萌兽${idx + 1}`).slice(0, 14);
      return {
        slotId: idx,
        isMe,
        ...(viewerSession?.isTeacher ? { userKey: peer.userKey, studentName: peer.studentName || "" } : {}),
        displayName: isMe ? safePet : (viewerSession?.isTeacher ? `${peer.studentName}·${safePet}` : `${safePet}#${idx + 1}`),
        speciesId: peer.speciesId || "cat",
        compiledRules: (Array.isArray(peer.compiledRules) && peer.compiledRules.length > 0) ? peer.compiledRules : null,
        strategyText: (!Array.isArray(peer.compiledRules) || peer.compiledRules.length === 0) ? String(peer.strategyText || "").slice(0, 300) : "",
        skillTrigger: peer.skillTrigger || "hp_65",
        skillRange: peer.skillRange || null
      };
    })
  };
}

function safeDecode(val) {
  if (!val) return "";
  try { return decodeURIComponent(String(val)); } catch { return String(val); }
}

// Parse rdfz.ai trusted subdomain headers per request (never trusts client-supplied userId)
function parseSession(req) {
  const roleHeader = req.headers["x-rdfz-user-role"];
  if (!roleHeader) {
    // Local standalone dev mode (no platform proxy headers)
    return {
      hosted: false,
      loggedIn: true,
      role: "local",
      userKey: "local_dev",
      student: { id: "local_dev", name: "本地试玩同学", kind: "local", classId: "local", className: "本地测试班" },
      isTeacher: true
    };
  }

  const role = String(roleHeader).toLowerCase();
  const mode = String(req.headers["x-rdfz-mode"] || "class");
  const isTeacher = role === "teacher" || role === "author";
  if (role === "anonymous") {
    return { hosted: true, loggedIn: false, role: "anonymous", mode, userKey: null, student: null, isTeacher: false };
  }

  const rawUid = String(req.headers["x-rdfz-user-id"] || "").trim();
  const kind = String(req.headers["x-rdfz-user-kind"] || role);
  const name = safeDecode(req.headers["x-rdfz-user-name"]) || (isTeacher ? "老师" : "同学");
  const classId = String(req.headers["x-rdfz-class-id"] || "shared");
  const className = safeDecode(req.headers["x-rdfz-class-name"]) || "当前班级";
  const studentNumber = String(req.headers["x-rdfz-student-number"] || "");
  const uid = rawUid || (isTeacher ? `${role}_${classId}` : "");
  const userKey = uid
    ? crypto.createHash("sha256").update(`${kind}:${uid}`).digest("hex").slice(0, 24)
    : null;

  return {
    hosted: true,
    loggedIn: Boolean(userKey),
    role,
    mode,
    userKey,
    isTeacher,
    student: userKey ? { id: uid, name, kind, studentNumber, classId, className } : null
  };
}

// OpenAI-compatible narrow-task AI translator (uses platform-injected env vars; zero browser keys)
async function callPlatformAI(strategyText, speciesName) {
  const baseUrl = (process.env.OPENAI_BASE_URL || process.env.DEEPSEEK_BASE_URL || process.env.AI_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = process.env.OPENAI_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.AI_API_KEY || "";
  const model = process.env.OPENAI_MODEL || process.env.DEEPSEEK_MODEL || process.env.AI_MODEL || "deepseek-chat";

  if (!baseUrl || !apiKey) {
    return { available: false, error: "AI_NOT_CONFIGURED" };
  }

  const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        max_tokens: 550,
        messages: [
          {
            role: "system",
            content:
              '你是初中AI科学营「动物大作战」的规则翻译器。把学生的中文大白话策略翻译成 JSON，格式严格为：' +
              '{"rules":[{"condition":{"type":"in_storm|hp_below|strong_enemy_near|super_orb_near|weak_enemy_near|enemy_near|orb_near|always","value":35},"action":{"type":"move_center|flee_edge|flee_enemy|collect_super|collect_orb|chase_weak|kite_enemy|attack_nearest|patrol_edge|roam_center"},"label":"简短可爱中文标签"}],"skillTrigger":"hp_65|enemy_close|snack_near|spam","coachTip":"一句15字内夸奖或建议"}。只输出纯JSON。'
          },
          { role: "user", content: `我的动物是「${speciesName || "萌兽"}」，我写的策略是：${strategyText}` }
        ]
      })
    });
    clearTimeout(timer);
    if (!res.ok) return { available: false, error: `UPSTREAM_${res.status}` };
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return { available: false, error: "INVALID_JSON" };
    return { available: true, parsed: JSON.parse(match[0]) };
  } catch (err) {
    clearTimeout(timer);
    return { available: false, error: err?.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR" };
  }
}

async function readJsonBody(req, maxBytes = 256_000) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw Object.assign(new Error("BODY_TOO_LARGE"), { status: 413 });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

async function loadIndexHtml() {
  for (const candidate of [path.join(ROOT, "dist", "index.html"), path.join(ROOT, "index.html")]) {
    try { return await fs.readFile(candidate); } catch {}
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const pathname = url.pathname;

  try {
    // 1. Health check (no identity required)
    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, app: "animal-battle-camp" });
    }

    // 2. Session inspection (always returns 200)
    const session = parseSession(req);
    if (req.method === "GET" && pathname === "/api/session") {
      const aiEnabled = Boolean(
        (process.env.OPENAI_BASE_URL || process.env.DEEPSEEK_BASE_URL || process.env.AI_BASE_URL) &&
        (process.env.OPENAI_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.AI_API_KEY)
      );
      return sendJson(res, 200, {
        hosted: session.hosted,
        loggedIn: session.loggedIn,
        role: session.role,
        userKey: session.userKey,
        isTeacher: session.isTeacher,
        aiEnabled,
        student: session.student
      });
    }

    // 3. Student Progress Sync (requires logged-in session)
    if (pathname === "/api/progress") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录学生账号" });
      const file = path.join(STUDENTS_DIR, `${session.userKey}.json`);
      if (req.method === "GET") {
        const resRead = await readJsonStrict(file);
        if (!resRead.ok) {
          return sendJson(res, 500, { error: "学生档案读取异常（文件损坏或暂时不可读），已暂停覆盖保护本地数据" });
        }
        return sendJson(res, 200, { progress: resRead.missing ? null : resRead.data });
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        if (
          (Array.isArray(body.playerRules) && body.playerRules.length > MAX_STRATEGY_RULES) ||
          (Array.isArray(body.blockDraftRules) && body.blockDraftRules.length > MAX_STRATEGY_RULES)
        ) {
          return sendJson(res, 400, { error: `规则总数最多 ${MAX_STRATEGY_RULES} 条（含兜底规则），请删减后再保存` });
        }
        const result = await withFileLock(session.userKey, async () => {
          const prevRead = await readJsonStrict(file);
          if (!prevRead.ok) {
            return { status: 500, payload: { error: "服务端档案读取异常，为防止覆盖已拒绝写入" } };
          }
          const prev = prevRead.data;
          const prevRev = Number(prev?.progressRev) || 0;
          const baseRev = Number(body.baseRev);
          if (prev && Number.isFinite(baseRev) && baseRev < prevRev) {
            return { status: 409, payload: { error: "云端已有更新的进度记录，已阻止旧快照覆盖", progress: prev } };
          }
          const nextRev = prevRev + 1;
          const completedLevels = Array.isArray(body.completedLevels)
            ? [...new Set(body.completedLevels.map(Number).filter(n => n >= 1 && n <= 30))]
            : [];
          const skillRange = Number(body.playerSkillRange);
          const record = {
            userKey: session.userKey,
            studentName: session.student.name,
            className: session.student.className,
            studentNumber: session.student.studentNumber || "",
            progressRev: nextRev,
            updatedAt: new Date().toISOString(),
            currentLevelId: Math.min(30, Math.max(1, Number(body.currentLevelId) || 1)),
            completedLevels,
            seenChapterLessons: Array.isArray(body.seenChapterLessons) ? body.seenChapterLessons.slice(0, 6) : [],
            seenLabGuides: Array.isArray(body.seenLabGuides) ? body.seenLabGuides.slice(0, 10).map(s => String(s).slice(0, 20)) : [],
            completedChallenges: Array.isArray(body.completedChallenges)
              ? [...new Set(body.completedChallenges.map(s => String(s).slice(0, 32)).filter(Boolean))].slice(0, 12)
              : [],
            playerName: String(body.playerName || session.student.name).slice(0, 16),
            selectedAnimalId: String(body.selectedAnimalId || "cat").slice(0, 20),
            playerStrategyText: String(body.playerStrategyText || "").slice(0, 600),
            playerRulesSource: ["local", "blocks", "ai"].includes(body.playerRulesSource) ? body.playerRulesSource : "local",
            playerRules: sanitizeCompiledRules(body.playerRules),
            blockDraftRules: sanitizeBlockDraft(body.blockDraftRules),
            playerSkillTrigger: String(body.playerSkillTrigger || "hp_65").slice(0, 20),
            playerSkillRange: Number.isFinite(skillRange) && skillRange >= 50 && skillRange <= 900 ? Math.round(skillRange) : null,
            bestRank: body.bestRank ? Number(body.bestRank) : null,
            bestSurv: Number(body.bestSurv) || 0,
            levelFails: (body.levelFails && typeof body.levelFails === "object" && !Array.isArray(body.levelFails)) ? body.levelFails : {},
            stageQuizScores: (body.stageQuizScores && typeof body.stageQuizScores === "object" && !Array.isArray(body.stageQuizScores)) ? body.stageQuizScores : {},
            studentNote: String(body.studentNote || "").slice(0, 400)
          };
          await atomicWriteJson(file, record);
          return { status: 200, payload: { ok: true, progressRev: nextRev, updatedAt: record.updatedAt } };
        });
        return sendJson(res, result.status, result.payload);
      }
    }

    // 4. Submit pet to class roster & read class roster for Royale
    if (pathname === "/api/submit-pet" && req.method === "POST") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录学生账号后再提交参战" });
      const body = await readJsonBody(req);
      if (Array.isArray(body.compiledRules) && body.compiledRules.length > MAX_STRATEGY_RULES) {
        return sendJson(res, 400, { error: `参战规则总数最多 ${MAX_STRATEGY_RULES} 条（含兜底规则），请删减后再提交` });
      }
      const compiledRules = sanitizeCompiledRules(body.compiledRules);
      const skillRange = Number(body.skillRange);
      const entry = {
        userKey: session.userKey,
        studentName: session.student.name,
        petName: String(body.petName || session.student.name).slice(0, 14),
        speciesId: String(body.speciesId || "cat").slice(0, 20),
        strategyText: String(body.strategyText || "").slice(0, 500),
        compiledRules,
        skillTrigger: String(body.skillTrigger || "hp_65").slice(0, 20),
        skillRange: Number.isFinite(skillRange) && skillRange >= 50 && skillRange <= 900 ? Math.round(skillRange) : null,
        completedCount: Number(body.completedCount) || 0,
        submittedAt: new Date().toISOString()
      };
      const rosterCount = await withFileLock("roster", async () => {
        const roster = await readJsonSafe(ROSTER_FILE, []);
        const idx = roster.findIndex(r => r.userKey === entry.userKey);
        if (idx >= 0) roster[idx] = entry;
        else roster.push(entry);
        await atomicWriteJson(ROSTER_FILE, roster);
        return roster.length;
      });
      const participants = await loadClassParticipants();
      return sendJson(res, 200, {
        ok: true,
        entry,
        rosterCount,
        participantCount: participants.length,
        studentName: session.student.name,
        className: session.student.className
      });
    }

    async function loadClassParticipants() {
      const roster = await readJsonSafe(ROSTER_FILE, []);
      const mergedByKey = new Map();
      for (const r of (Array.isArray(roster) ? roster : [])) {
        if (r && r.userKey) mergedByKey.set(r.userKey, r);
      }
      try {
        const files = await fs.readdir(STUDENTS_DIR);
        for (const f of files) {
          if (!f.endsWith(".json")) continue;
          const s = await readJsonSafe(path.join(STUDENTS_DIR, f), null);
          if (!s || !s.userKey) continue;
          const existing = mergedByKey.get(s.userKey);
          const sRules = sanitizeCompiledRules(s.playerRules);
          const sStrat = String(s.playerStrategyText || "").slice(0, 500);
          const sUpdatedMs = Date.parse(s.updatedAt || "") || 0;
          const rSubMs = existing ? (Date.parse(existing.submittedAt || "") || 0) : 0;
          const hasNewerProgress = Boolean(existing && sUpdatedMs > rSubMs + 1000 && ((sRules && sRules.length > 0) || sStrat.trim()));
          if (!existing || hasNewerProgress) {
            mergedByKey.set(s.userKey, {
              userKey: s.userKey,
              studentName: String(s.studentName || existing?.studentName || "同学").slice(0, 24),
              petName: String(s.playerName || existing?.petName || s.studentName || "萌兽").slice(0, 14),
              speciesId: String(s.selectedAnimalId || existing?.speciesId || "cat").slice(0, 20),
              strategyText: sStrat || existing?.strategyText || "",
              compiledRules: (sRules && sRules.length > 0) ? sRules : (existing?.compiledRules || null),
              skillTrigger: String(s.playerSkillTrigger || existing?.skillTrigger || "hp_65").slice(0, 20),
              skillRange: Number.isFinite(Number(s.playerSkillRange)) ? Math.round(Number(s.playerSkillRange)) : (existing?.skillRange ?? null),
              completedCount: Array.isArray(s.completedLevels) ? s.completedLevels.length : (existing?.completedCount || 0),
              submittedAt: existing?.submittedAt || null,
              autoIncluded: !existing
            });
          }
        }
      } catch {}
      return [...mergedByKey.values()]
        .sort((a, b) => String(a.userKey).localeCompare(String(b.userKey)))
        .slice(0, 40);
    }

    if (pathname === "/api/class-roster" && req.method === "GET") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录查看班级参战名单" });
      const participants = await loadClassParticipants();
      const safeRoster = participants.map((r, idx) => {
        const isMe = Boolean(session.userKey && r.userKey === session.userKey);
        const safePet = String(r.petName || `萌兽${idx + 1}`).slice(0, 14);
        const hasCompiled = Array.isArray(r.compiledRules) && r.compiledRules.length > 0;
        return {
          slotId: idx,
          isMe,
          displayName: isMe ? safePet : (session.isTeacher ? `${r.studentName}·${safePet}` : `${safePet}#${idx + 1}`),
          petName: safePet,
          speciesId: r.speciesId || "cat",
          compiledRules: hasCompiled ? r.compiledRules : null,
          strategyText: hasCompiled ? "" : String(r.strategyText || "").slice(0, 300),
          skillTrigger: r.skillTrigger || "hp_65",
          skillRange: r.skillRange || null
        };
      });
      return sendJson(res, 200, { roster: safeRoster });
    }

    // 5. Teacher Dashboard Summary (strictly teacher/author only; merged lightweight summaries)
    if (pathname === "/api/teacher/summary" && req.method === "GET") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可查看全班进度" });
      const rawStudents = [];
      try {
        const files = await fs.readdir(STUDENTS_DIR);
        for (const f of files) {
          if (!f.endsWith(".json")) continue;
          const rec = await readJsonSafe(path.join(STUDENTS_DIR, f), null);
          if (rec && rec.userKey) rawStudents.push(rec);
        }
      } catch {}
      const roster = await readJsonSafe(ROSTER_FILE, []);
      const rosterByKey = new Map();
      for (const r of (Array.isArray(roster) ? roster : [])) {
        if (r && r.userKey) rosterByKey.set(r.userKey, r);
      }

      const failDistribution = {};
      const mergedMap = new Map();
      for (const s of rawStudents) {
        if (s.levelFails && typeof s.levelFails === "object") {
          for (const [lid, cnt] of Object.entries(s.levelFails)) {
            const n = Number(cnt) || 0;
            if (n > 0) failDistribution[lid] = (failDistribution[lid] || 0) + n;
          }
        }
        const rEntry = rosterByKey.get(s.userKey);
        const rawStrat = String(s.playerStrategyText || rEntry?.strategyText || "").trim();
        const strategySummary = rawStrat
          ? rawStrat.slice(0, 60)
          : (s.playerRulesSource === "blocks" && Array.isArray(s.playerRules) && s.playerRules.length
            ? `积木策略（${s.playerRules.length}条规则）`
            : "闯关中…");
        mergedMap.set(s.userKey, {
          userKey: s.userKey,
          studentName: String(s.studentName || rEntry?.studentName || "同学").slice(0, 24),
          className: String(s.className || "").slice(0, 32),
          playerName: String(s.playerName || rEntry?.petName || "萌兽").slice(0, 16),
          selectedAnimalId: String(s.selectedAnimalId || rEntry?.speciesId || "cat").slice(0, 20),
          strategySummary,
          completedCount: Array.isArray(s.completedLevels) ? s.completedLevels.length : 0,
          challengeCount: Array.isArray(s.completedChallenges) ? s.completedChallenges.length : 0,
          currentLevelId: Math.min(30, Math.max(1, Number(s.currentLevelId) || 1)),
          stageQuizScores: (s.stageQuizScores && typeof s.stageQuizScores === "object" && !Array.isArray(s.stageQuizScores)) ? s.stageQuizScores : {},
          submittedToRoster: Boolean(rEntry)
        });
      }
      // Include roster-only accounts (submitted pet without progress file)
      for (const [uk, r] of rosterByKey.entries()) {
        if (mergedMap.has(uk)) continue;
        mergedMap.set(uk, {
          userKey: uk,
          studentName: String(r.studentName || "已提交参战账号").slice(0, 24),
          className: "",
          playerName: String(r.petName || "萌兽").slice(0, 16),
          selectedAnimalId: String(r.speciesId || "cat").slice(0, 20),
          strategySummary: String(r.strategyText || "仅提交了参战作品").slice(0, 60),
          completedCount: 0,
          challengeCount: 0,
          currentLevelId: 1,
          stageQuizScores: {},
          submittedToRoster: true
        });
      }
      const students = [...mergedMap.values()].sort((a, b) =>
        (b.completedCount - a.completedCount) || (Number(b.submittedToRoster) - Number(a.submittedToRoster))
      );
      const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, classroomPaused: false, currentMatch: null });
      return sendJson(res, 200, {
        students,
        rosterCount: rosterByKey.size,
        failDistribution,
        unlockAll: Boolean(room.unlockAll),
        teacherBossUnlocked: Boolean(room.teacherBossUnlocked),
        classroomPaused: Boolean(room.classroomPaused),
        forceLevelId: room.forceLevelId || null,
        forceBiomeIdx: typeof room.forceBiomeIdx === "number" ? room.forceBiomeIdx : null,
        activeMatchRound: room.currentMatch ? (Number(room.currentMatch.round) || 0) : 0
      });
    }

    // 5b. Teacher Broadcast: Start synchronized class-only lockstep match!
    // Strictly includes ONLY recorded students of this class (ROSTER_FILE + STUDENTS_DIR), ZERO stranger bots!
    if (pathname === "/api/teacher/start-match" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可开启全班同步大乱斗" });
      const body = await readJsonBody(req);
      const biomeIdx = Math.max(0, Math.min(4, Number(body.biomeIdx) || 0));
      const sortedRoster = await loadClassParticipants();
      if (sortedRoster.length < 2) {
        return sendJson(res, 400, { error: `当前本班已录入数据的学生仅 ${sortedRoster.length} 人（至少需要 2 人，不添加陌生人 AI）` });
      }
      const match = await withFileLock("room", async () => {
        const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, currentMatch: null, round: 0 });
        const nextRound = (Number(room.round) || 0) + 1;
        const nextMatch = {
          matchId: `m_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          round: nextRound,
          seed: Math.floor(100000 + Math.random() * 899999),
          biomeIdx,
          startedAt: Date.now(),
          roster: sortedRoster
        };
        await atomicWriteJson(ROOM_FILE, { ...room, round: nextRound, currentMatch: nextMatch });
        return nextMatch;
      });
      return sendJson(res, 200, { ok: true, match: buildPublicMatchForViewer(match, session) });
    }

    // 5c. Teacher Broadcast: Toggle unlock-all so whole class can enter Free Workshop together
    if (pathname === "/api/teacher/unlock-all" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可操作全班放行" });
      const body = await readJsonBody(req);
      const unlockAll = body.unlockAll !== false;
      await withFileLock("room", async () => {
        const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, round: 0, currentMatch: null });
        await atomicWriteJson(ROOM_FILE, { ...room, unlockAll });
      });
      return sendJson(res, 200, { ok: true, unlockAll });
    }

    // 5c2. Teacher Broadcast: Manually unlock/lock Secret Teacher Bosses (李老师 & 孙老师)
    if (pathname === "/api/teacher/toggle-boss" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可手动解锁老师彩蛋角色" });
      const body = await readJsonBody(req);
      const teacherBossUnlocked = Boolean(body.unlocked);
      await withFileLock("room", async () => {
        const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, round: 0, currentMatch: null });
        await atomicWriteJson(ROOM_FILE, { ...room, teacherBossUnlocked });
      });
      return sendJson(res, 200, { ok: true, teacherBossUnlocked });
    }

    // 5c3. Teacher Classroom Control: Pause/Resume class, Jump all students to a level, or Sync Biome
    if (pathname === "/api/teacher/control" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可执行课堂总控" });
      const body = await readJsonBody(req);
      const updated = await withFileLock("room", async () => {
        const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, classroomPaused: false, round: 0, currentMatch: null });
        const next = { ...room };
        if (typeof body.classroomPaused === "boolean") next.classroomPaused = body.classroomPaused;
        if (body.forceLevelId !== undefined && body.forceLevelId !== null) {
          const lid = Math.max(1, Math.min(30, Number(body.forceLevelId) || 1));
          next.forceLevelId = lid;
          next.forceLevelSeq = Date.now();
          // Level jump does NOT auto-enable unlockAll!
        }
        if (body.forceBiomeIdx !== undefined && body.forceBiomeIdx !== null) {
          next.forceBiomeIdx = Math.max(0, Math.min(4, Number(body.forceBiomeIdx) || 0));
          next.forceBiomeSeq = Date.now();
        }
        await atomicWriteJson(ROOM_FILE, next);
        return next;
      });
      return sendJson(res, 200, { ok: true, room: updated });
    }

    // 5c4. Teacher Cleanup: Delete a single student/test account (progress + roster entry)
    if (pathname === "/api/teacher/delete-student" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可删除学生测试记录" });
      const body = await readJsonBody(req);
      const targetKey = String(body.userKey || "").trim();
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(targetKey)) {
        return sendJson(res, 400, { error: "无效的学生标识" });
      }
      await withFileLock(targetKey, async () => {
        const file = path.join(STUDENTS_DIR, `${targetKey}.json`);
        try { await fs.unlink(file); } catch (err) { if (err?.code !== "ENOENT") throw err; }
      });
      await withFileLock("roster", async () => {
        const rRead = await readJsonStrict(ROSTER_FILE);
        if (!rRead.ok) throw rRead.error;
        const roster = Array.isArray(rRead.data) ? rRead.data : [];
        const filtered = roster.filter(r => r && r.userKey !== targetKey);
        await atomicWriteJson(ROSTER_FILE, filtered);
      });
      return sendJson(res, 200, { ok: true, deleted: targetKey });
    }

    // 5d. Ultra-Lightweight Classroom Sync Poll (~220 bytes; NEVER returns roster or student PII!)
    if (pathname === "/api/match/current" && req.method === "GET") {
      const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, classroomPaused: false, currentMatch: null });
      const cm = room.currentMatch;
      const matchMeta = cm ? {
        matchId: cm.matchId,
        round: cm.round,
        biomeIdx: cm.biomeIdx,
        startedAt: cm.startedAt,
        rosterCount: Array.isArray(cm.roster) ? cm.roster.length : 0
      } : null;
      return sendJson(res, 200, {
        unlockAll: Boolean(room.unlockAll),
        teacherBossUnlocked: Boolean(room.teacherBossUnlocked),
        classroomPaused: Boolean(room.classroomPaused),
        forceLevelId: room.forceLevelId || null,
        forceLevelSeq: room.forceLevelSeq || 0,
        forceBiomeIdx: typeof room.forceBiomeIdx === "number" ? room.forceBiomeIdx : null,
        forceBiomeSeq: room.forceBiomeSeq || 0,
        matchMeta
      });
    }

    // 5e. Authenticated One-Shot Match Payload Fetch (strictly requires login; strips PII!)
    if (pathname === "/api/match/data" && req.method === "GET") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录学生账号后再加入全班同步比赛" });
      const room = await readJsonSafe(ROOM_FILE, { currentMatch: null });
      const cm = room.currentMatch;
      const reqId = url.searchParams.get("matchId");
      if (!cm || (reqId && cm.matchId !== reqId)) {
        return sendJson(res, 404, { error: "未找到对应比赛记录" });
      }
      return sendJson(res, 200, { match: buildPublicMatchForViewer(cm, session) });
    }

    // 5f. Five-Biome League Standings (Read: any logged-in viewer, PII-stripped for students; Write: teacher only)
    if (pathname === "/api/league" && req.method === "GET") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录查看五境联赛总积分榜" });
      const league = await readJsonSafe(LEAGUE_FILE, { rounds: [], totals: {} });
      const rounds = Array.isArray(league.rounds) ? league.rounds : [];
      const totalsObj = (league.totals && typeof league.totals === "object") ? league.totals : {};
      const board = Object.values(totalsObj)
        .sort((a, b) => (b.totalPoints - a.totalPoints) || (b.wins - a.wins) || (b.totalKills - a.totalKills))
        .slice(0, 40)
        .map((row, idx) => {
          const isMe = Boolean(session.userKey && row.userKey === session.userKey);
          const safePet = String(row.petName || `萌兽${idx + 1}`).slice(0, 14);
          return {
            rank: idx + 1,
            isMe,
            displayName: isMe ? safePet : (session.isTeacher ? `${row.studentName || "同学"}·${safePet}` : `${safePet}#${idx + 1}`),
            speciesId: row.speciesId || "cat",
            totalPoints: Number(row.totalPoints) || 0,
            wins: Number(row.wins) || 0,
            roundsPlayed: Number(row.roundsPlayed) || 0,
            totalKills: Number(row.totalKills) || 0,
            bestRank: Number(row.bestRank) || 99
          };
        });
      const safeRounds = rounds.map(r => ({
        matchId: r.matchId,
        round: r.round,
        biomeIdx: r.biomeIdx,
        recordedAt: r.recordedAt,
        championName: session.isTeacher ? (r.championTeacherLabel || r.championPet || "") : (r.championPet || ""),
        championSpecies: r.championSpecies || "cat",
        participantCount: Number(r.participantCount) || 0
      }));
      return sendJson(res, 200, { rounds: safeRounds, standings: board });
    }

    if (pathname === "/api/teacher/record-match-result" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可记录联赛积分" });
      const body = await readJsonBody(req);
      const matchId = String(body.matchId || "").trim().slice(0, 64);
      const results = Array.isArray(body.results) ? body.results.slice(0, 40) : [];
      if (!matchId || !results.length) return sendJson(res, 400, { error: "缺少有效比赛结果" });

      const POINT_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 2];
      const out = await withFileLock("league", async () => {
        const league = await readJsonSafe(LEAGUE_FILE, { rounds: [], totals: {} });
        if (!Array.isArray(league.rounds)) league.rounds = [];
        if (!league.totals || typeof league.totals !== "object") league.totals = {};
        if (league.rounds.some(r => r.matchId === matchId)) {
          return { duplicated: true, roundCount: league.rounds.length };
        }
        const biomeIdx = Math.max(0, Math.min(4, Number(body.biomeIdx) || 0));
        const roundNum = Number(body.round) || (league.rounds.length + 1);
        const sorted = [...results].sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99));
        for (const item of sorted) {
          const uk = String(item.userKey || "").trim();
          if (!uk || !/^[a-zA-Z0-9_-]{1,64}$/.test(uk)) continue;
          const rk = Math.max(1, Number(item.rank) || 30);
          const kills = Math.max(0, Math.min(30, Number(item.kills) || 0));
          const pts = (rk <= POINT_TABLE.length ? POINT_TABLE[rk - 1] : 1) + Math.min(5, kills);
          const prev = league.totals[uk] || {
            userKey: uk,
            studentName: String(item.studentName || "同学").slice(0, 24),
            petName: String(item.petName || "萌兽").slice(0, 14),
            speciesId: String(item.speciesId || "cat").slice(0, 20),
            totalPoints: 0,
            wins: 0,
            roundsPlayed: 0,
            totalKills: 0,
            bestRank: 99
          };
          prev.studentName = String(item.studentName || prev.studentName).slice(0, 24);
          prev.petName = String(item.petName || prev.petName).slice(0, 14);
          prev.speciesId = String(item.speciesId || prev.speciesId).slice(0, 20);
          prev.totalPoints += pts;
          if (rk === 1) prev.wins += 1;
          prev.roundsPlayed += 1;
          prev.totalKills += kills;
          if (rk < prev.bestRank) prev.bestRank = rk;
          league.totals[uk] = prev;
        }
        const champ = sorted[0] || {};
        league.rounds.push({
          matchId,
          round: roundNum,
          biomeIdx,
          recordedAt: new Date().toISOString(),
          championPet: String(champ.petName || "冠军").slice(0, 14),
          championTeacherLabel: String(champ.studentName ? `${champ.studentName}·${champ.petName || ""}` : (champ.petName || "冠军")).slice(0, 32),
          championSpecies: String(champ.speciesId || "cat").slice(0, 20),
          participantCount: sorted.length
        });
        await atomicWriteJson(LEAGUE_FILE, league);
        return { duplicated: false, roundCount: league.rounds.length };
      });
      return sendJson(res, 200, { ok: true, ...out });
    }

    if (pathname === "/api/teacher/reset-league" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可重置联赛积分榜" });
      await withFileLock("league", async () => {
        await atomicWriteJson(LEAGUE_FILE, { rounds: [], totals: {} });
      });
      return sendJson(res, 200, { ok: true });
    }

    // 6. Narrow-task Backend AI Translator (called outside any file lock; requires login in hosted mode)
    if (pathname === "/api/ai/translate" && req.method === "POST") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录学生账号再使用 AI 翻译" });
      const body = await readJsonBody(req);
      const strategyText = String(body.strategyText || "").trim().slice(0, 500);
      if (!strategyText) return sendJson(res, 400, { error: "请先输入中文策略" });
      const result = await callPlatformAI(strategyText, String(body.speciesName || ""));
      if (!result.available) {
        return sendJson(res, 503, { error: "平台 AI 暂未开启或超时，已自动使用本地确定性解析", code: result.error });
      }
      return sendJson(res, 200, { ok: true, ...result.parsed });
    }

    // 7. Static entry page (GET / or /index.html)
    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const html = await loadIndexHtml();
      if (!html) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Missing built index.html. Run `node build.mjs` first.");
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(html);
    }

    // Unknown paths return strict 404 (never fallback HTML)
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  } catch (err) {
    if (err?.status === 413) return sendJson(res, 413, { error: "提交内容过大" });
    if (err instanceof SyntaxError) return sendJson(res, 400, { error: "JSON 格式不正确" });
    console.error("[server]", pathname, err);
    return sendJson(res, 500, { error: "服务器开小差了，请重试" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`🐾 动物大作战科学营已启动: http://localhost:${PORT}/ (DATA_DIR=${DATA_DIR})`);
});
