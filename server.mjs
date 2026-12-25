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

// Simple per-key write lock (ONLY wraps short local filesystem I/O, NEVER network/AI calls!)
const writeLocks = new Map();
async function withFileLock(key, fn) {
  const prev = writeLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise(r => { release = r; });
  writeLocks.set(key, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (writeLocks.get(key) === next) writeLocks.delete(key);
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

  const uid = String(req.headers["x-rdfz-user-id"] || "");
  const kind = String(req.headers["x-rdfz-user-kind"] || role);
  const name = safeDecode(req.headers["x-rdfz-user-name"]) || (isTeacher ? "老师" : "同学");
  const classId = String(req.headers["x-rdfz-class-id"] || "shared");
  const className = safeDecode(req.headers["x-rdfz-class-name"]) || "当前班级";
  const studentNumber = String(req.headers["x-rdfz-student-number"] || "");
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
        const data = await readJsonSafe(file, null);
        return sendJson(res, 200, { progress: data });
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const record = {
          userKey: session.userKey,
          studentName: session.student.name,
          className: session.student.className,
          studentNumber: session.student.studentNumber || "",
          updatedAt: new Date().toISOString(),
          currentLevelId: Number(body.currentLevelId) || 1,
          completedLevels: Array.isArray(body.completedLevels) ? body.completedLevels.slice(0, 30) : [],
          seenChapterLessons: Array.isArray(body.seenChapterLessons) ? body.seenChapterLessons.slice(0, 6) : [],
          playerName: String(body.playerName || session.student.name).slice(0, 16),
          selectedAnimalId: String(body.selectedAnimalId || "cat").slice(0, 20),
          playerStrategyText: String(body.playerStrategyText || "").slice(0, 600),
          playerSkillTrigger: String(body.playerSkillTrigger || "hp_65").slice(0, 20),
          bestRank: body.bestRank ? Number(body.bestRank) : null,
          bestSurv: Number(body.bestSurv) || 0,
          levelFails: (body.levelFails && typeof body.levelFails === "object" && !Array.isArray(body.levelFails)) ? body.levelFails : {},
          stageQuizScores: (body.stageQuizScores && typeof body.stageQuizScores === "object" && !Array.isArray(body.stageQuizScores)) ? body.stageQuizScores : {},
          studentNote: String(body.studentNote || "").slice(0, 400)
        };
        await withFileLock(session.userKey, () => atomicWriteJson(file, record));
        return sendJson(res, 200, { ok: true, updatedAt: record.updatedAt });
      }
    }

    // 4. Submit pet to class roster & read class roster for Royale
    if (pathname === "/api/submit-pet" && req.method === "POST") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录学生账号后再提交参战" });
      const body = await readJsonBody(req);
      const compiledRules = Array.isArray(body.compiledRules)
        ? body.compiledRules.slice(0, 12).map((r, i) => ({
            id: String(r.id || `cr_${i}`).slice(0, 24),
            priority: i + 1,
            condition: r.condition && typeof r.condition === "object" ? r.condition : { type: "always" },
            action: r.action && typeof r.action === "object" ? r.action : { type: "roam_center" },
            label: String(r.label || "策略规则").slice(0, 60)
          }))
        : null;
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
      await withFileLock("roster", async () => {
        const roster = await readJsonSafe(ROSTER_FILE, []);
        const idx = roster.findIndex(r => r.userKey === entry.userKey);
        if (idx >= 0) roster[idx] = entry;
        else roster.push(entry);
        await atomicWriteJson(ROSTER_FILE, roster);
      });
      return sendJson(res, 200, { ok: true, entry });
    }

    if (pathname === "/api/class-roster" && req.method === "GET") {
      if (!session.loggedIn) return sendJson(res, 401, { error: "请先登录查看班级参战名单" });
      const roster = await readJsonSafe(ROSTER_FILE, []);
      return sendJson(res, 200, { roster });
    }

    // 5. Teacher Dashboard Summary (strictly teacher/author only!)
    if (pathname === "/api/teacher/summary" && req.method === "GET") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可查看全班进度" });
      let students = [];
      try {
        const files = await fs.readdir(STUDENTS_DIR);
        for (const f of files) {
          if (!f.endsWith(".json")) continue;
          const rec = await readJsonSafe(path.join(STUDENTS_DIR, f), null);
          if (rec) students.push(rec);
        }
      } catch {}
      students.sort((a, b) => (b.completedLevels?.length || 0) - (a.completedLevels?.length || 0));
      const failDistribution = {};
      for (const s of students) {
        if (s.levelFails && typeof s.levelFails === "object") {
          for (const [lid, cnt] of Object.entries(s.levelFails)) {
            const n = Number(cnt) || 0;
            if (n > 0) failDistribution[lid] = (failDistribution[lid] || 0) + n;
          }
        }
      }
      const roster = await readJsonSafe(ROSTER_FILE, []);
      const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, classroomPaused: false, currentMatch: null });
      return sendJson(res, 200, {
        students, roster, failDistribution,
        unlockAll: Boolean(room.unlockAll),
        teacherBossUnlocked: Boolean(room.teacherBossUnlocked),
        classroomPaused: Boolean(room.classroomPaused),
        forceLevelId: room.forceLevelId || null,
        forceBiomeIdx: typeof room.forceBiomeIdx === "number" ? room.forceBiomeIdx : null,
        currentMatch: room.currentMatch
      });
    }

    // 5b. Teacher Broadcast: Start synchronized up-to-40-student lockstep match!
    if (pathname === "/api/teacher/start-match" && req.method === "POST") {
      if (!session.isTeacher) return sendJson(res, 403, { error: "仅教师可开启全班同步大乱斗" });
      const body = await readJsonBody(req);
      const biomeIdx = Math.max(0, Math.min(4, Number(body.biomeIdx) || 0));
      const match = await withFileLock("room", async () => {
        const roster = await readJsonSafe(ROSTER_FILE, []);
        const sortedRoster = [...roster].sort((a, b) => String(a.userKey).localeCompare(String(b.userKey))).slice(0, 40);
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
      return sendJson(res, 200, { ok: true, match });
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
          next.unlockAll = true; // ensure all students can access the target level!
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

    // 5d. Lightweight Classroom Sync Poll (polled every 2s by all classroom clients, including pre-login students)
    if (pathname === "/api/match/current" && req.method === "GET") {
      const room = await readJsonSafe(ROOM_FILE, { unlockAll: false, teacherBossUnlocked: false, classroomPaused: false, currentMatch: null });
      const roster = await readJsonSafe(ROSTER_FILE, []);
      return sendJson(res, 200, {
        unlockAll: Boolean(room.unlockAll),
        teacherBossUnlocked: Boolean(room.teacherBossUnlocked),
        classroomPaused: Boolean(room.classroomPaused),
        forceLevelId: room.forceLevelId || null,
        forceLevelSeq: room.forceLevelSeq || 0,
        forceBiomeIdx: typeof room.forceBiomeIdx === "number" ? room.forceBiomeIdx : null,
        forceBiomeSeq: room.forceBiomeSeq || 0,
        currentMatch: room.currentMatch || null,
        rosterCount: roster.length
      });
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
