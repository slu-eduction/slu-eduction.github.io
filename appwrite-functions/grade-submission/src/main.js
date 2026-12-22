import { Client, Databases, ID, Permission, Role } from 'node-appwrite';

const DB_ID = process.env.APPWRITE_DATABASE_ID || 'aero_db';
const TEAM_ID = process.env.APPWRITE_TEACHER_TEAM_ID || 'teachers';
const COL_ASSIGNMENTS = 'assignments';
const COL_KEYS = 'answer_keys';
const COL_SUBMISSIONS = 'submissions';

function toIntArray(val) {
  if (Array.isArray(val)) return [...new Set(val.map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
  if (val !== undefined && val !== null && val !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? [n] : [];
  }
  return [];
}

function normShortText(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
}

function parseRuNumber(val) {
  if (val === null || val === undefined) return NaN;
  const s = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function evaluateAuto(type, key, a) {
  const k = key || {};
  if (type === 'single' || type === 'multi') {
    const chosen = toIntArray(a.chosen);
    const corr = toIntArray(k.correct);
    return corr.length > 0 && chosen.length === corr.length && chosen.every((v, i) => v === corr[i]);
  }
  if (type === 'bool') {
    const chosen = Array.isArray(a.chosen) ? Number(a.chosen[0]) : NaN;
    const corr = Array.isArray(k.correct) ? Number(k.correct[0]) : NaN;
    return Number.isFinite(chosen) && Number.isFinite(corr) && chosen === corr;
  }
  if (type === 'numeric' || type === 'slider') {
    const val = parseRuNumber(a.value);
    const target = parseRuNumber(k.correct?.value);
    const tol = Math.max(0, parseRuNumber(k.correct?.tolerance) || 0);
    return Number.isFinite(val) && Number.isFinite(target) && Math.abs(val - target) <= tol + 1e-9;
  }
  if (type === 'short_text') {
    const got = normShortText(a.text);
    const acc = Array.isArray(k.correct?.accepted) ? k.correct.accepted.map(normShortText).filter(Boolean) : [];
    return Boolean(got) && acc.includes(got);
  }
  if (type === 'order') {
    const got = Array.isArray(a.order) ? a.order.map(Number) : [];
    const corr = Array.isArray(k.correct) ? k.correct.map(Number) : [];
    return corr.length > 0 && got.length === corr.length && got.every((v, i) => v === corr[i]);
  }
  if (type === 'match' || type === 'labels') {
    const got = Array.isArray(tField(type, a)) ? tField(type, a).map(Number) : [];
    const corr = Array.isArray(k.correct) ? k.correct.map(Number) : [];
    return corr.length > 0 && got.length === corr.length && got.every((v, i) => Number.isFinite(v) && v === corr[i]);
  }
  if (type === 'cloze') {
    const got = Array.isArray(a.blanks) ? a.blanks.map(normShortText) : [];
    const corrBlanks = Array.isArray(k.correct?.blanks) ? k.correct.blanks : [];
    return corrBlanks.length > 0 && got.length === corrBlanks.length && corrBlanks.every((alts, i) => {
      const okSet = (Array.isArray(alts) ? alts : [alts]).map(normShortText).filter(Boolean);
      return Boolean(got[i]) && okSet.includes(got[i]);
    });
  }
  if (type === 'hotspot') {
    const pt = a.point;
    const r = k.correct;
    if (!pt || !r) return false;
    const px = Number(pt.x), py = Number(pt.y);
    const rx = Number(r.x), ry = Number(r.y), rw = Number(r.w), rh = Number(r.h);
    return Number.isFinite(px) && Number.isFinite(py) && px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }
  return null;
}

function tField(type, a) {
  return type === 'match' ? a.pairs : a.chosen;
}

function calcGrade(autoScore, autoTotal) {
  if (autoTotal <= 0) return null;
  const pct = (autoScore / autoTotal) * 100;
  if (pct >= 85) return 5;
  if (pct >= 70) return 4;
  if (pct >= 50) return 3;
  return 2;
}

export default async ({ req, res, error }) => {
  const userId = req.headers['x-appwrite-user-id'];
  if (!userId) {
    return res.json({ ok: false, message: 'Unauthorized' }, 401);
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.json({ ok: false, message: 'Invalid JSON body' }, 400);
  }

  const assignmentId = String(body.assignment_id || '').trim();
  const clientAnswers = Array.isArray(body.answers) ? body.answers : [];
  const attachmentUrl = String(body.attachment_url || '').slice(0, 2000);
  const antiCheatViolation = String(body.anti_cheat_violation || '').trim().slice(0, 500);

  if (!assignmentId) {
    return res.json({ ok: false, message: 'Missing assignment_id' }, 400);
  }

  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers['x-appwrite-key'] || process.env.APPWRITE_API_KEY);

  const databases = new Databases(client);

  try {
    const assign = await databases.getDocument(DB_ID, COL_ASSIGNMENTS, assignmentId);
    let questions = [];
    try {
      const parsed = JSON.parse(assign.questions || '[]');
      questions = Array.isArray(parsed) ? parsed.filter(q => !q._meta) : [];
    } catch {
      questions = [];
    }

    // Ключи ответов читаются ТОЛЬКО на сервере из закрытой коллекции answer_keys
    let serverKeys = [];
    try {
      const keyDoc = await databases.getDocument(DB_ID, COL_KEYS, assignmentId);
      const parsedKeys = JSON.parse(keyDoc.keys || '[]');
      if (Array.isArray(parsedKeys)) serverKeys = parsedKeys;
    } catch {
      // Обратная совместимость со старыми тестами, пока ключи не мигрированы
      serverKeys = questions.map(q => ({ type: q.type, correct: q.correct, expected: q.expected }));
    }

    let autoScore = 0;
    let autoTotal = 0;
    let needsReview = assign.kind === 'homework';
    const verifiedAnswers = [];

    if (antiCheatViolation) {
      verifiedAnswers.push({
        question: '🛡️ Система антисписывания',
        type: 'text',
        text: antiCheatViolation
      });
    }

    if (assign.kind === 'homework') {
      for (const ans of clientAnswers) {
        verifiedAnswers.push({
          question: String(ans.question || '').slice(0, 500),
          type: String(ans.type || 'text'),
          text: String(ans.text || '').slice(0, 5000),
          photo: String(ans.photo || '').slice(0, 2000)
        });
      }
    } else {
      questions.forEach((q, idx) => {
        const key = serverKeys[idx] || {};
        const clientAns = clientAnswers.find(a => a && a.question === q.text) || clientAnswers[idx] || {};
        const t = q.type || 'single';
        if (t === 'single' || t === 'multi') {
          autoTotal++;
          const chosen = toIntArray(clientAns.chosen);
          if (evaluateAuto(t, key, { chosen })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: t, chosen });
        } else if (t === 'bool') {
          autoTotal++;
          const chosen = Array.isArray(clientAns.chosen) ? [Number(clientAns.chosen[0]) ? 1 : 0] : [];
          if (evaluateAuto('bool', key, { chosen })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'bool', chosen });
        } else if (t === 'numeric' || t === 'slider') {
          autoTotal++;
          const val = String(clientAns.value ?? '').slice(0, 60);
          if (evaluateAuto(t, key, { value: val })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: t, value: val });
        } else if (t === 'short_text') {
          autoTotal++;
          const text = String(clientAns.text || '').slice(0, 300);
          if (evaluateAuto('short_text', key, { text })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'short_text', text });
        } else if (t === 'order') {
          autoTotal++;
          const order = Array.isArray(clientAns.order) ? clientAns.order.map(Number).filter(Number.isFinite) : [];
          if (evaluateAuto('order', key, { order })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'order', order });
        } else if (t === 'match') {
          autoTotal++;
          const pairs = Array.isArray(clientAns.pairs) ? clientAns.pairs.map(Number) : [];
          if (evaluateAuto('match', key, { pairs })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'match', pairs });
        } else if (t === 'labels') {
          autoTotal++;
          const chosen = Array.isArray(clientAns.chosen) ? clientAns.chosen.map(Number) : [];
          if (evaluateAuto('labels', key, { chosen })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'labels', chosen });
        } else if (t === 'cloze') {
          autoTotal++;
          const blanks = Array.isArray(clientAns.blanks) ? clientAns.blanks.map(s => String(s ?? '').slice(0, 200)) : [];
          if (evaluateAuto('cloze', key, { blanks })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'cloze', blanks });
        } else if (t === 'hotspot') {
          autoTotal++;
          const pt = clientAns.point && Number.isFinite(Number(clientAns.point.x)) && Number.isFinite(Number(clientAns.point.y))
            ? { x: Math.max(0, Math.min(1, Number(clientAns.point.x))), y: Math.max(0, Math.min(1, Number(clientAns.point.y))) }
            : null;
          if (evaluateAuto('hotspot', key, { point: pt })) autoScore++;
          verifiedAnswers.push({ question: q.text, type: 'hotspot', point: pt });
        } else if (t === 'text') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'text',
            text: String(clientAns.text || '').slice(0, 5000)
          });
        } else if (t === 'photo') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'photo',
            text: String(clientAns.text || '').slice(0, 2000),
            photo: String(clientAns.photo || '').slice(0, 2000)
          });
        } else if (t === 'audio') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'audio',
            text: String(clientAns.text || '').slice(0, 2000),
            audio: String(clientAns.audio || '').slice(0, 2000)
          });
        } else if (t === 'file') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'file',
            text: String(clientAns.text || '').slice(0, 2000),
            file_url: String(clientAns.file_url || '').slice(0, 2000),
            file_name: String(clientAns.file_name || '').slice(0, 250)
          });
        }
      });
    }

    const grade = needsReview ? null : calcGrade(autoScore, autoTotal);
    const status = needsReview ? 'pending_review' : 'graded';
    const now = new Date().toISOString();
    const comment = antiCheatViolation
      ? antiCheatViolation
      : (needsReview ? '' : `Автопроверка (сервер): ${autoScore} из ${autoTotal}`);

    const doc = await databases.createDocument(
      DB_ID,
      COL_SUBMISSIONS,
      ID.unique(),
      {
        assignment_id: assignmentId,
        user_id: userId, // берётся из проверенного заголовка Appwrite, не от клиента!
        answers: JSON.stringify(verifiedAnswers),
        attachment_url: attachmentUrl,
        auto_score: autoScore,
        auto_total: autoTotal,
        status,
        grade,
        teacher_comment: comment,
        submitted_at: now,
        graded_at: needsReview ? '' : now
      },
      [
        Permission.read(Role.user(userId)),
        Permission.read(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ]
    );

    return res.json({
      ok: true,
      submission: {
        id: doc.$id,
        assignment_id: assignmentId,
        user_id: userId,
        answers: verifiedAnswers,
        attachment_url: attachmentUrl,
        auto_score: autoScore,
        auto_total: autoTotal,
        status,
        grade,
        teacher_comment: comment,
        submitted_at: now,
        graded_at: needsReview ? null : now
      }
    });
  } catch (err) {
    error(err?.message || String(err));
    return res.json({ ok: false, message: 'Server grading error' }, 500);
  }
};
