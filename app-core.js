// Общее ядро платформы: Appwrite Web SDK + локальный Демо-режим (localStorage)
import { Client, Account, Databases, Storage, Teams, Functions, ID, Query, Permission, Role } from 'https://cdn.jsdelivr.net/npm/appwrite@16/+esm';

export const DEFAULT_GROUPS = [
  '1551', '1552', '1553', '1554',
  '1661', '1662', '1663', '1664'
];

export const SUBJECTS = [
  'Аэродинамика',
  'Информатика',
  'Инженерная графика',
  'Математика',
  'Другие предметы (ДП)'
];

export const LECTURE_TOPICS = [
  { id: 1, title: '1. Уравнения аэродинамики больших скоростей', sub: 'Сжимаемость, число Маха, уравнение Бернулли, поправка УС, закон неразрывности' },
  { id: 2, title: '2. Особенности сверхзвукового потока', sub: 'Конус и угол Маха, скачки уплотнения, дробление прямых скачков, волновой кризис' },
  { id: 3, title: '3. Крыло на больших скоростях и стреловидность', sub: 'Критическое число Mкр, эффект скольжения, перетекание погранслоя, гребни' },
  { id: 4, title: '4. Аэродинамические характеристики магистральных ВС', sub: 'Интерференция, правило площадей, формы дозвуковых и сверхзвуковых ВС' },
  { id: 5, title: '5. Лётные характеристики магистральных самолётов', sub: 'Горизонтальный полёт, кривые Жуковского, I и II режимы, влияние H, M и массы' },
  { id: 6, title: '6. Продольное равновесие, устойчивость и управляемость', sub: 'Фокус самолёта, ЦТ, балансировочные кривые, затягивание в пикирование, триммер' },
  { id: 7, title: '7. Боковая устойчивость и управляемость', sub: 'Путевая и поперечная устойчивость, голландский шаг, спиральная неустойчивость' },
  { id: 8, title: '8. Взлётные характеристики и набор высоты', sub: 'Нормальный, продолженный и прерванный взлёт (V1), поляра скоростей, потолок' },
  { id: 9, title: '9. Посадочные характеристики и вираж', sub: '5 стадий посадки, ошибки, скоростное снижение, правильный вираж, перегрузка' },
  { id: 10, title: '10. Полёт с неполной и несимметричной тягой', sub: 'Отказ двигателя, разворачивающий момент, балансировка креном и РН, Vmca' },
  { id: 11, title: '11. Критические режимы и особые условия полёта', sub: 'Сваливание и вывод, обледенение, вихревой след, бафтинг, флаттер, тряска элеронов' }
];

const DEMO_STORE_KEY = 'aero_platform_demo_v2';
const DEMO_SESSION_KEY = 'aero_platform_demo_session_v2';

export function isAppwriteConfigured() {
  const cfg = window.APP_APPWRITE_CONFIG || {};
  return Boolean(cfg.endpoint && cfg.projectId && cfg.databaseId);
}

export function getAppwriteClient() {
  if (!isAppwriteConfigured()) return null;
  const cfg = window.APP_APPWRITE_CONFIG;
  const client = new Client()
    .setEndpoint(cfg.endpoint)
    .setProject(cfg.projectId);
  return {
    client,
    account: new Account(client),
    databases: new Databases(client),
    storage: new Storage(client),
    teams: new Teams(client),
    functions: new Functions(client),
    cfg,
    ID,
    Query,
    Permission,
    Role
  };
}

export function hashStringToInt(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483640 + 1;
}

export function safeJsonParse(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return fallback;
}

export function normalizeDoc(doc) {
  if (!doc) return null;
  return { ...doc, id: doc.$id || doc.id };
}

export function parseAssignmentDoc(doc) {
  if (!doc) return null;
  const base = normalizeDoc(doc);
  return { ...base, questions: safeJsonParse(base.questions, []) };
}

export function parseSubmissionDoc(doc) {
  if (!doc) return null;
  const base = normalizeDoc(doc);
  return { ...base, answers: safeJsonParse(base.answers, []) };
}

export async function dataUrlToFile(dataUrl, filename = 'photo.jpg') {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}

export async function uploadMediaToAppwrite(aw, fileOrDataUrl, filename = 'media') {
  if (!aw || !aw.storage || !aw.cfg?.bucketId) return typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '';
  const file = typeof fileOrDataUrl === 'string'
    ? await dataUrlToFile(fileOrDataUrl, filename.endsWith('.jpg') ? filename : filename + '.jpg')
    : fileOrDataUrl;
  const uploaded = await aw.storage.createFile(
    aw.cfg.bucketId,
    aw.ID.unique(),
    file,
    [aw.Permission.read(aw.Role.users())]
  );
  return aw.storage.getFileView(aw.cfg.bucketId, uploaded.$id).toString();
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function compressImageFile(file, maxWidth = 1000, quality = 0.68, targetMaxBytes = 105 * 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некорректный формат изображения'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let q = quality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length * 0.75 > targetMaxBytes && q > 0.48) {
          q = Math.max(0.48, q - 0.06);
          out = canvas.toDataURL('image/jpeg', q);
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function rotateDataUrl90(dataUrl, deg = 90) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Не удалось повернуть изображение'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const swap = Math.abs(deg) % 180 === 90;
      canvas.width = swap ? img.height : img.width;
      canvas.height = swap ? img.width : img.height;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.src = dataUrl;
  });
}

export function analyzeImageQuality(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve({ ok: true, warnings: [] });
    img.onload = () => {
      const warnings = [];
      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (Math.max(origW, origH) < 420) {
        warnings.push(`Низкое разрешение (${origW}×${origH} px)`);
      }
      const maxS = 220;
      const scale = Math.max(origW, origH) > maxS ? maxS / Math.max(origW, origH) : 1;
      const w = Math.max(8, Math.round(origW * scale));
      const h = Math.max(8, Math.round(origH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const gray = new Float32Array(w * h);
      let sum = 0;
      for (let i = 0; i < w * h; i++) {
        const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
        gray[i] = g;
        sum += g;
      }
      const brightness = sum / (w * h);
      if (brightness < 65) warnings.push('Снимок слишком тёмный — лучше переснять при хорошем свете');
      else if (brightness > 244) warnings.push('Снимок сильно пересвечен');

      // Дисперсия лапласиана: чем она ниже, тем меньше резких переходов — снимок размыт
      let lapSum = 0, lapSq = 0, count = 0;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const lap = -4 * gray[idx] + gray[idx - 1] + gray[idx + 1] + gray[idx - w] + gray[idx + w];
          lapSum += lap;
          lapSq += lap * lap;
          count++;
        }
      }
      const mean = count ? lapSum / count : 0;
      const sharpness = count ? lapSq / count - mean * mean : 999;
      if (sharpness < 70) warnings.push('Снимок может быть размытым — проверьте читаемость текста/размеров');

      resolve({
        ok: warnings.length === 0,
        warnings,
        brightness: Math.round(brightness),
        sharpness: Math.round(sharpness),
        width: origW,
        height: origH
      });
    };
    img.src = dataUrl;
  });
}

export function readFileAsDataUrl(file, maxBytes = 2.5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Для локальной загрузки используйте файл до 2.5 МБ или вставьте ссылку (URL).`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function debounce(fn, delay = 140) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function isSafeUrl(url, allowDataMedia = false) {
  const s = String(url || '').trim();
  if (!s) return false;
  if (/^(javascript|vbscript|file):/i.test(s)) return false;
  if (/^data:/i.test(s)) {
    return allowDataMedia && /^data:(image\/(?:png|jpe?g|gif|webp)|audio\/(?:mpeg|mp3|ogg|wav|webm)|video\/(?:mp4|webm|ogg));base64,[a-z0-9+/=\s]+$/i.test(s);
  }
  if (/^https?:\/\//i.test(s)) return true;
  if (/^(\.\/|\.\.\/|\/)?[a-zA-Z0-9_\-./%\u0400-\u04FF]+$/.test(s)) return true;
  return false;
}

export function sanitizeHtml(input) {
  const raw = String(input || '');
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') return escapeHtml(raw);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const ALLOWED_TAGS = new Set([
    'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SUB', 'SUP',
    'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR', 'DIV', 'SPAN',
    'A', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'PRE', 'CODE'
  ]);
  const ALLOWED_ATTRS = new Set(['style', 'href', 'target', 'rel', 'src', 'alt', 'class']);
  const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'LINK', 'META']);

  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (DROP_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          child.remove();
          continue;
        }
        for (const attr of [...child.attributes]) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
            child.removeAttribute(attr.name);
            continue;
          }
          if (name === 'href' || name === 'src') {
            if (!isSafeUrl(attr.value, name === 'src')) {
              child.removeAttribute(attr.name);
            }
          }
          if (name === 'style' && /(expression|javascript:|vbscript:|behavior\s*:|@import|url\s*\()/i.test(attr.value)) {
            child.removeAttribute('style');
          }
        }
        if (tag === 'A' && child.getAttribute('target') === '_blank') {
          child.setAttribute('rel', 'noopener noreferrer');
        }
        walk(child);
      } else if (child.nodeType === 8) {
        child.remove();
      }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export function renderMediaBlock(mediaType, mediaUrl) {
  if (!mediaUrl || mediaType === 'none') return '';
  const url = String(mediaUrl).trim();
  if (!isSafeUrl(url, true)) return '';
  const safe = escapeHtml(url);
  if (mediaType === 'photo') {
    return `<div class="media-box"><img src="${safe}" loading="lazy" alt="Материал к заданию"></div>`;
  }
  if (mediaType === 'audio') {
    return `<div class="media-box"><audio controls preload="metadata" src="${safe}"></audio></div>`;
  }
  if (mediaType === 'video') {
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) {
      return `<div class="media-box"><iframe src="https://www.youtube.com/embed/${escapeHtml(ytMatch[1])}" title="Видеоматериал" style="width:100%; aspect-ratio:16/9; border:0; border-radius:6px;" allowfullscreen loading="lazy"></iframe></div>`;
    }
    return `<div class="media-box"><video controls preload="metadata" src="${safe}"></video></div>`;
  }
  return '';
}

const THEME_KEY = 'aero_platform_theme_v1';

export function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme, btnEl = null) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#0d1420' : '#f4f6f9');
  if (btnEl) {
    btnEl.textContent = t === 'dark' ? '☀ Светлая' : '☾ Тёмная';
    btnEl.setAttribute('aria-label', t === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
  return t;
}

export function initTheme(btnEl = null) {
  const current = applyTheme(getTheme(), btnEl);
  if (btnEl) {
    btnEl.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, btnEl);
    });
  }
  return current;
}

export function showToast(message, type = 'ok') {
  let stack = document.getElementById('app-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'app-toast-stack';
    stack.className = 'toast-stack';
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  const kind = type === 'error' || type === 'warn' ? type : 'ok';
  const el = document.createElement('div');
  el.className = `toast toast--${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.textContent = message;
  stack.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-shown'));
  // Ошибки висят дольше: их обычно нужно дочитать до конца
  setTimeout(() => {
    el.classList.remove('is-shown');
    setTimeout(() => el.remove(), 260);
  }, kind === 'error' ? 6000 : 3200);
}

// Перевод ошибок Appwrite и сети в понятный русский текст.
// Свои сообщения (на русском) пропускаем как есть.
const APPWRITE_ERRORS_RU = {
  user_invalid_credentials: 'Неверный email или пароль',
  user_unauthorized: 'Недостаточно прав для этого действия',
  general_unauthorized_scope: 'Недостаточно прав для этого действия',
  user_session_already_exists: 'Вы уже вошли в систему',
  user_already_exists: 'Пользователь с таким email уже зарегистрирован',
  user_email_already_exists: 'Пользователь с таким email уже зарегистрирован',
  user_blocked: 'Аккаунт заблокирован',
  user_not_found: 'Пользователь не найден',
  user_invalid_token: 'Ссылка устарела или недействительна — запросите новую',
  user_password_mismatch: 'Пароли не совпадают',
  password_recently_used: 'Этот пароль уже использовался — придумайте новый',
  password_personal_data: 'Пароль не должен содержать имя или email',
  user_password_reset_required: 'Нужно сменить пароль через «Забыли пароль?»',
  user_email_not_verified: 'Email ещё не подтверждён — проверьте почту',
  general_rate_limit_exceeded: 'Слишком много попыток. Подождите минуту и повторите',
  document_not_found: 'Запись не найдена — возможно, её уже удалили',
  storage_file_not_found: 'Файл не найден — возможно, его уже удалили',
  document_invalid_structure: 'Некорректные данные — проверьте заполнение полей',
  document_already_exists: 'Такая запись уже существует',
  storage_file_type_unsupported: 'Этот тип файла не поддерживается',
  storage_invalid_file_size: 'Файл слишком большой',
  general_argument_invalid: 'Некорректные данные — проверьте заполнение полей',
  function_not_found: 'Серверная функция не найдена',
  general_service_disabled: 'Сервис временно отключён'
};

export function humanizeError(err, fallback = 'Не удалось выполнить действие. Повторите попытку') {
  if (!err) return fallback;
  const msg = String(err.message || err || '');
  if (/[А-Яа-яЁё]/.test(msg)) return msg;
  if (err.type && APPWRITE_ERRORS_RU[err.type]) return APPWRITE_ERRORS_RU[err.type];
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
    return 'Нет связи с сервером. Проверьте интернет';
  }
  const code = Number(err.code || 0);
  if (code === 401 || /not authorized|unauthorized|missing scope/i.test(msg)) return 'Недостаточно прав для этого действия';
  if (code === 404) return 'Запись не найдена — возможно, её уже удалили';
  if (code === 409) return 'Такая запись уже существует';
  if (code === 429) return APPWRITE_ERRORS_RU.general_rate_limit_exceeded;
  if (code >= 500) return 'Сервер временно недоступен. Повторите позже';
  return fallback;
}

// Модальные окна вместо системных alert/confirm
function openDialog({ title = '', message = '', danger = false, okText = 'OK', cancelText = '' }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'dlg-overlay';
    overlay.innerHTML = `
      <div class="dlg${danger ? ' dlg--danger' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-msg">
        <div class="dlg-title" id="dlg-title"></div>
        <div class="dlg-msg" id="dlg-msg"></div>
        <div class="dlg-actions">
          ${cancelText ? '<button type="button" class="dlg-btn dlg-btn--ghost" data-act="cancel"></button>' : ''}
          <button type="button" class="dlg-btn ${danger ? 'dlg-btn--danger' : 'dlg-btn--primary'}" data-act="ok"></button>
        </div>
      </div>`;
    overlay.querySelector('.dlg-title').textContent = title;
    overlay.querySelector('.dlg-msg').textContent = message;
    overlay.querySelector('[data-act="ok"]').textContent = okText;
    const cancelBtn = overlay.querySelector('[data-act="cancel"]');
    if (cancelBtn) cancelBtn.textContent = cancelText;

    const close = (result) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.remove('is-shown');
      setTimeout(() => overlay.remove(), 180);
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      if (e.key === 'Enter' && !cancelText) { e.preventDefault(); close(true); }
    };
    overlay.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'ok') close(true);
      else if (act === 'cancel' || e.target === overlay) close(false);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-shown'));
    // На опасных действиях фокус ставим на «Отмена», чтобы случайный Enter ничего не удалил
    (danger && cancelBtn ? cancelBtn : overlay.querySelector('[data-act="ok"]')).focus();
  });
}

export function confirmDialog(message, { title = 'Подтвердите действие', okText = 'Подтвердить', cancelText = 'Отмена', danger = false } = {}) {
  return openDialog({ title, message, okText, cancelText, danger });
}

export function alertDialog(message, { title = 'Внимание', okText = 'Понятно', danger = false } = {}) {
  return openDialog({ title, message, okText, danger }).then(() => undefined);
}

// Привязка «группа → курсы» хранится JSON-строкой в записи group_registry.
// Возвращаем и карту, и признак ошибки, чтобы интерфейс мог честно сказать о сбое.
export function parseGroupCoursesMap(assignmentsList) {
  const reg = (assignmentsList || []).find(a => a && a.kind === 'group_registry');
  if (!reg) return { map: {}, error: null };
  const raw = typeof reg.description === 'string' ? reg.description.trim() : '';
  if (!raw) return { map: {}, error: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { map: {}, error: 'Неверный формат списка курсов групп' };
    }
    return { map: parsed, error: null };
  } catch {
    return { map: {}, error: 'Список курсов групп повреждён' };
  }
}

// Отметки «последний просмотр» храним в настройках аккаунта Appwrite (prefs),
// чтобы бейджи совпадали на телефоне и компьютере. localStorage — только запасной вариант.
export async function getSeenMark(aw, key) {
  let local = '';
  try { local = localStorage.getItem(key) || ''; } catch { /* приватный режим */ }
  if (!aw) return local;
  try {
    const prefs = await aw.account.getPrefs();
    const remote = typeof prefs?.[key] === 'string' ? prefs[key] : '';
    return remote > local ? remote : local;
  } catch {
    return local;
  }
}

export async function setSeenMark(aw, key, iso = new Date().toISOString()) {
  try { localStorage.setItem(key, iso); } catch { /* приватный режим */ }
  if (!aw) return;
  try {
    const prefs = await aw.account.getPrefs();
    await aw.account.updatePrefs({ ...(prefs || {}), [key]: iso });
  } catch (err) {
    console.warn('Не удалось сохранить отметку просмотра в профиле:', err);
  }
}

// Удаление файлов работы из хранилища. 404 считаем успехом (файла уже нет).
export function extractStorageFileIds(submission) {
  const rx = /\/files\/([a-zA-Z0-9_-]+)\/view/g;
  const blob = (submission?.attachment_url || '') + ' ' +
    (typeof submission?.answers === 'string' ? submission.answers : JSON.stringify(submission?.answers || []));
  const ids = new Set();
  let m;
  while ((m = rx.exec(blob)) !== null) ids.add(m[1]);
  return [...ids];
}

export async function deleteStorageFiles(aw, fileIds) {
  const failed = [];
  for (const id of fileIds) {
    try {
      await aw.storage.deleteFile(aw.cfg.bucketId, id);
    } catch (err) {
      if (Number(err?.code) !== 404) failed.push({ id, err });
    }
  }
  return failed;
}

export function emptyStateHtml(title, text = '', icon = 'inbox') {
  const icons = {
    inbox: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M5 5h14l2 8v6H3v-6z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4"/><path d="M12 17h.01"/>'
  };
  return `<div class="empty-state">
    <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[icon] || icons.inbox}</svg>
    <div class="empty-title">${escapeHtml(title)}</div>
    ${text ? `<div class="empty-text">${escapeHtml(text)}</div>` : ''}
  </div>`;
}

export function skeletonCardsHtml(count = 4) {
  return Array.from({ length: count }, () => `
    <div class="card skeleton-card" aria-hidden="true">
      <div class="sk sk-line" style="width:38%"></div>
      <div class="sk sk-line sk-lg" style="width:72%"></div>
      <div class="sk sk-line" style="width:90%"></div>
    </div>`).join('');
}

function createInitialDemoStore() {
  const now = new Date().toISOString();
  return {
    profiles: [
      {
        id: 'teacher-1',
        full_name: 'Соколов Алексей Петрович',
        course: 'Преподаватель',
        class_unit: 'Кафедра аэродинамики',
        email: 'teacher@aero.edu',
        password: 'demo',
        role: 'teacher',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-1',
        full_name: 'Иванов Иван Сергеевич',
        course: '2 курс',
        class_unit: '211',
        email: 'ivanov@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-2',
        full_name: 'Петров Дмитрий Андреевич',
        course: '2 курс',
        class_unit: '211',
        email: 'petrov@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-3',
        full_name: 'Сидорова Анна Викторовна',
        course: '2 курс',
        class_unit: '212',
        email: 'sidorova@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'pending',
        created_at: now
      }
    ],
    topic_progress: [
      { user_id: 'cadet-1', topic_id: 1, completed: true, updated_at: now },
      { user_id: 'cadet-1', topic_id: 2, completed: true, updated_at: now }
    ],
    assignments: [
      {
        id: 'test-aero-1',
        kind: 'test',
        subject: 'Аэродинамика',
        title: 'Сверхзвуковой поток и конус Маха',
        variant: 'Вариант 1',
        description: 'Базовый тест по сжимаемости воздуха, конусу Маха и волновому кризису.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равен синус угла Маха μ в сверхзвуковом потоке?',
            options: ['sin μ = 1 / M', 'sin μ = M', 'sin μ = √(1 − M²)'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'single',
            text: 'Каким становится поток непосредственно за прямым скачком уплотнения?',
            options: ['Всегда дозвуковым (M₂ < 1)', 'Сверхзвуковым', 'Не изменяется'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q3',
            type: 'text',
            text: 'Объясните своими словами, для чего на сверхзвуковых воздухозаборниках дробят прямой скачок уплотнения на систему косых скачков.',
            options: [],
            correct: [],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-inf-1',
        kind: 'test',
        subject: 'Информатика',
        title: 'Системы счисления и алгоритмы',
        variant: 'Вариант 1',
        description: 'Проверка знаний по двоичной системе и логическим операциям.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равно число 13 в двоичной системе счисления?',
            options: ['1101', '1011', '1110'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'multi',
            text: 'Выберите базовые логические операции:',
            options: ['И (AND)', 'ИЛИ (OR)', 'НЕ (NOT)', 'Деление с остатком'],
            correct: [0, 1, 2],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-graf-1',
        kind: 'test',
        subject: 'Инженерная графика',
        title: 'Ортогональные проекции и разрезы',
        variant: 'Вариант 1',
        description: 'Тест с ручным графическим заданием (прикрепить фото чертежа).',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Как обозначается на чертеже вид сверху согласно ГОСТ?',
            options: ['Располагается под главным видом', 'Располагается справа от главного вида', 'Располагается над главным видом'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'photo',
            text: 'Выполните от руки эскиз профильного разреза втулки на листе А4 и прикрепите фотографию работы.',
            options: [],
            correct: [],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-math-1',
        kind: 'test',
        subject: 'Математика',
        title: 'Производная и интеграл в динамике',
        variant: 'Вариант 1',
        description: 'Дифференциальное и интегральное исчисление.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равна производная функции f(x) = sin(2x)?',
            options: ['2·cos(2x)', 'cos(2x)', '−2·cos(2x)'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'hw-211-1',
        kind: 'homework',
        subject: 'Аэродинамика',
        title: 'Построение кривых Жуковского Pп(V) и Pрасп(V)',
        variant: 'Группа 211',
        description: 'На миллиметровой бумаге или в тетради построить кривые потребной и располагаемой тяги для B737-800 на эшелоне FL360, отметить Vнв, Vэк, Vmax, I и II режимы. Прикрепить фото работы.',
        target_type: 'class_unit',
        target_value: '211',
        due_date: '2026-12-25',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: []
      }
    ],
    submissions: [
      {
        id: 'sub-demo-1',
        assignment_id: 'test-math-1',
        user_id: 'cadet-2',
        answers: [{ question: 'Чему равна производная функции f(x) = sin(2x)?', type: 'single', chosen: [0] }],
        attachment_url: '',
        auto_score: 1,
        auto_total: 1,
        status: 'graded',
        grade: 5,
        teacher_comment: 'Отлично!',
        submitted_at: now,
        graded_at: now
      }
    ]
  };
}

export function getDemoStore() {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) {
      const init = createInitialDemoStore();
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw);
  } catch {
    const init = createInitialDemoStore();
    return init;
  }
}

export function saveDemoStore(store) {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
    return true;
  } catch (err) {
    showToast('Превышен лимит локального хранилища браузера. Удалите старые медиафайлы или используйте Appwrite Cloud.', 'error');
    return false;
  }
}

export function getDemoSessionUser() {
  try {
    const raw = localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const { id } = JSON.parse(raw);
    const store = getDemoStore();
    return store.profiles.find(p => p.id === id) || null;
  } catch {
    return null;
  }
}

export function setDemoSessionUser(userId) {
  if (!userId) {
    localStorage.removeItem(DEMO_SESSION_KEY);
  } else {
    localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ id: userId }));
  }
}

export function assignmentMatchesCadet(assignment, profile) {
  if (!assignment || assignment.kind === 'group_registry' || assignment.kind === 'system_config') return false;
  if (assignment.target_type === 'all') return true;
  if (assignment.target_type === 'class_unit') {
    const unit = String(profile.class_unit || '').trim().toLowerCase();
    const targets = String(assignment.target_value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    return targets.includes(unit);
  }
  if (assignment.target_type === 'cadet') {
    return assignment.target_value === profile.id;
  }
  return false;
}

export function getTestQuestions(assignment) {
  const raw = Array.isArray(assignment?.questions) ? assignment.questions : [];
  return raw.filter(q => !q._meta);
}

export function getTestSettings(assignment) {
  const raw = Array.isArray(assignment?.questions) ? assignment.questions : [];
  const meta = raw.find(q => q._meta);
  const rawMax = meta?.max_attempts;
  return {
    time_limit: Number(meta?.time_limit || 0),
    shuffle: Boolean(meta?.shuffle),
    max_attempts: rawMax === undefined || rawMax === null ? 1 : Number(rawMax)
  };
}

export function packTestQuestions(questions, settings = {}) {
  const clean = (questions || []).filter(q => !q._meta);
  const timeLimit = Number(settings.time_limit || 0);
  const shuffle = Boolean(settings.shuffle);
  const maxAttempts = settings.max_attempts === undefined ? 1 : Number(settings.max_attempts);
  if (timeLimit > 0 || shuffle || maxAttempts !== 1) {
    return [{ _meta: true, time_limit: timeLimit, shuffle, max_attempts: maxAttempts }, ...clean];
  }
  return clean;
}

export function getHomeworkSettings(hw) {
  const raw = Array.isArray(hw?.questions) ? hw.questions : [];
  const meta = raw.find(q => q._hw_meta);
  if (!meta) return { allow_photo: true };
  return { allow_photo: Boolean(meta.allow_photo) };
}

export function packHomeworkSettings(settings = {}) {
  return [{ _hw_meta: true, allow_photo: Boolean(settings.allow_photo) }];
}

export function downloadCsv(filename, rows) {
  const escapeCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + rows.map(r => r.map(escapeCell).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------- Типы вопросов (общая схема для конструктора, курсанта и проверки) ----------
export const QUESTION_TYPES = [
  { value: 'single', label: 'Тест: 1 правильный вариант', auto: true },
  { value: 'multi', label: 'Тест: несколько вариантов', auto: true },
  { value: 'bool', label: 'Верно / Неверно', auto: true },
  { value: 'numeric', label: 'Числовой ответ с допуском', auto: true },
  { value: 'short_text', label: 'Короткий ответ (автопроверка)', auto: true },
  { value: 'order', label: 'Правильный порядок (сортировка)', auto: true },
  { value: 'match', label: 'Соответствие (пары)', auto: true },
  { value: 'cloze', label: 'Пропуски в тексте / формуле', auto: true },
  { value: 'hotspot', label: 'Точка / область на картинке (Hotspot)', auto: true },
  { value: 'labels', label: 'Подписи на схеме', auto: true },
  { value: 'slider', label: 'Ползунок / шкала', auto: true },
  { value: 'text', label: 'Развёрнутый текст (проверка преподавателем)', auto: false },
  { value: 'photo', label: 'Ручное задание (прикрепить фото)', auto: false },
  { value: 'audio', label: 'Голосовой ответ (аудио с микрофона)', auto: false },
  { value: 'file', label: 'Загрузка файла / кода / чертежа', auto: false }
];

const MANUAL_Q_TYPES = new Set(['text', 'photo', 'audio', 'file']);

export function isAutoGradedType(type) {
  return !MANUAL_Q_TYPES.has(String(type || 'single'));
}

export function normShortText(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
}

export function parseRuNumber(val) {
  if (val === null || val === undefined) return NaN;
  const s = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function shuffleWithMap(arr) {
  const indexed = arr.map((item, origIdx) => ({ item, origIdx }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return {
    items: indexed.map(x => x.item),
    origToNew: indexed.reduce((acc, x, newIdx) => { acc[x.origIdx] = newIdx; return acc; }, {})
  };
}

export function parseClozeTemplate(tpl) {
  const blanks = [];
  const masked = String(tpl || '').replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
    const idx = blanks.length;
    const alts = inner.split('|').map(s => s.trim()).filter(Boolean);
    blanks.push(alts.length ? alts : ['']);
    return `[[${idx}]]`;
  });
  return { masked, blanks };
}

export function restoreClozeTemplate(masked, blanks) {
  if (!Array.isArray(blanks) || !blanks.length) return String(masked || '');
  return String(masked || '').replace(/\[\[(\d+)\]\]/g, (m, idxStr) => {
    const alts = blanks[Number(idxStr)];
    return Array.isArray(alts) && alts.length ? `[[${alts.join('|')}]]` : m;
  });
}

export function initQuestionDefaults(q) {
  const t = q.type || 'single';
  if (t === 'single' || t === 'multi') {
    if (!Array.isArray(q.options) || q.options.length < 2) q.options = ['Вариант 1', 'Вариант 2'];
    if (!Array.isArray(q.correct)) q.correct = [0];
  } else if (t === 'bool') {
    if (!Array.isArray(q.correct) || (q.correct[0] !== 0 && q.correct[0] !== 1)) q.correct = [1];
  } else if (t === 'numeric') {
    if (!q.correct || typeof q.correct !== 'object' || Array.isArray(q.correct)) q.correct = { value: 0, tolerance: 0 };
    if (typeof q.unit !== 'string') q.unit = '';
  } else if (t === 'short_text') {
    if (!q.correct || typeof q.correct !== 'object' || !Array.isArray(q.correct.accepted)) q.correct = { accepted: [''] };
  } else if (t === 'order') {
    if (!Array.isArray(q.options) || q.options.length < 2) q.options = ['Шаг 1', 'Шаг 2', 'Шаг 3'];
  } else if (t === 'match') {
    if (!Array.isArray(q.pairs) || q.pairs.length < 2) {
      q.pairs = [{ left: 'Пункт 1', right: 'Пара 1' }, { left: 'Пункт 2', right: 'Пара 2' }];
    }
  } else if (t === 'cloze') {
    if (!q.text || !/\[\[.+\]\]/.test(q.text)) q.text = 'За прямым скачком поток становится [[дозвуковым|дозвуковой]], а давление [[растёт|увеличивается]].';
  } else if (t === 'hotspot') {
    if (!q.media_type || q.media_type === 'none') q.media_type = 'photo';
    if (!q.correct || typeof q.correct !== 'object' || typeof q.correct.w !== 'number') {
      q.correct = { x: 0.35, y: 0.35, w: 0.3, h: 0.3 };
    }
  } else if (t === 'labels') {
    if (!q.media_type || q.media_type === 'none') q.media_type = 'photo';
    if (!Array.isArray(q.pinItems)) q.pinItems = [];
  } else if (t === 'slider') {
    if (typeof q.min !== 'number') q.min = 0;
    if (typeof q.max !== 'number') q.max = 100;
    if (typeof q.step !== 'number') q.step = 1;
    if (typeof q.unit !== 'string') q.unit = '';
    if (!q.correct || typeof q.correct !== 'object' || Array.isArray(q.correct)) {
      q.correct = { value: Math.round((q.min + q.max) / 2), tolerance: 5 };
    }
  } else if (t === 'file') {
    if (typeof q.accept !== 'string') q.accept = '.pdf,.doc,.docx,.txt,.py,.cpp,.js,.dwg,.cdw,.zip,.png,.jpg,.jpeg,.webp';
  }
  return q;
}

// Разделяет вопрос на публичную часть (в assignments) и секретный ключ (в answer_keys)
// Перемешивает order / match / labels прямо при сохранении, чтобы ответы нельзя было подсмотреть в DevTools.
export function splitQuestionForStorage(q) {
  const base = {
    id: q.id,
    type: q.type || 'single',
    text: q.text || '',
    media_type: q.media_type || 'none',
    media_url: q.media_url || ''
  };
  const t = base.type;

  if (t === 'single' || t === 'multi') {
    return {
      pub: { ...base, options: Array.isArray(q.options) ? q.options : [] },
      key: { type: t, correct: Array.isArray(q.correct) ? q.correct.map(Number) : [] }
    };
  }
  if (t === 'bool') {
    return {
      pub: base,
      key: { type: 'bool', correct: [Number(Array.isArray(q.correct) ? q.correct[0] : 1) ? 1 : 0] }
    };
  }
  if (t === 'numeric') {
    return {
      pub: { ...base, unit: q.unit || '' },
      key: { type: 'numeric', correct: { value: parseRuNumber(q.correct?.value), tolerance: Math.max(0, parseRuNumber(q.correct?.tolerance) || 0) } }
    };
  }
  if (t === 'short_text') {
    const accepted = Array.isArray(q.correct?.accepted)
      ? q.correct.accepted.map(s => String(s).trim()).filter(Boolean)
      : [];
    return {
      pub: base,
      key: { type: 'short_text', correct: { accepted } }
    };
  }
  if (t === 'order') {
    const orig = Array.isArray(q.options) ? q.options : [];
    const { items, origToNew } = shuffleWithMap(orig);
    const correctOrder = orig.map((_, oi) => origToNew[oi]);
    return {
      pub: { ...base, options: items },
      key: { type: 'order', correct: correctOrder }
    };
  }
  if (t === 'match') {
    const pairs = Array.isArray(q.pairs) ? q.pairs : [];
    const left = pairs.map(p => String(p.left || ''));
    const rightOrig = pairs.map(p => String(p.right || ''));
    const { items: right, origToNew } = shuffleWithMap(rightOrig);
    const correctMap = rightOrig.map((_, oi) => origToNew[oi]);
    return {
      pub: { ...base, left, right },
      key: { type: 'match', correct: correctMap }
    };
  }
  if (t === 'cloze') {
    const { masked, blanks } = parseClozeTemplate(q.text);
    return {
      pub: { ...base, text: masked, blankCount: blanks.length },
      key: { type: 'cloze', correct: { blanks } }
    };
  }
  if (t === 'hotspot') {
    const r = q.correct || { x: 0.35, y: 0.35, w: 0.3, h: 0.3 };
    return {
      pub: { ...base, media_type: 'photo' },
      key: { type: 'hotspot', correct: { x: Number(r.x), y: Number(r.y), w: Number(r.w), h: Number(r.h) } }
    };
  }
  if (t === 'labels') {
    const pinItems = Array.isArray(q.pinItems) ? q.pinItems : [];
    const pins = pinItems.map(p => ({ x: Number(p.x), y: Number(p.y) }));
    const labelOrig = pinItems.map(p => String(p.label || ''));
    const { items: labels, origToNew } = shuffleWithMap(labelOrig);
    const correctMap = labelOrig.map((_, oi) => origToNew[oi]);
    return {
      pub: { ...base, media_type: 'photo', pins, labels },
      key: { type: 'labels', correct: correctMap }
    };
  }
  if (t === 'slider') {
    return {
      pub: { ...base, min: Number(q.min ?? 0), max: Number(q.max ?? 100), step: Number(q.step ?? 1), unit: q.unit || '' },
      key: { type: 'slider', correct: { value: parseRuNumber(q.correct?.value), tolerance: Math.max(0, parseRuNumber(q.correct?.tolerance) || 0) } }
    };
  }
  if (t === 'file') {
    return {
      pub: { ...base, accept: q.accept || '.pdf,.doc,.docx,.txt,.py,.cpp,.js,.dwg,.cdw,.zip,.png,.jpg,.jpeg,.webp' },
      key: { type: 'file', expected: q.expected || '' }
    };
  }
  return {
    pub: base,
    key: { type: t, expected: q.expected || '' }
  };
}

// Восстанавливает редактируемую форму вопроса для конструктора тестов из публичной части + answer_keys
export function mergeQuestionForEditor(pub, key) {
  const q = { ...pub, ...(key || {}) };
  if (q.type === 'order' && Array.isArray(q.options) && Array.isArray(q.correct) && q.correct.length === q.options.length) {
    q.options = q.correct.map(ci => q.options[Number(ci)] ?? '');
    delete q.correct;
  } else if (q.type === 'match' && Array.isArray(q.left) && Array.isArray(q.right)) {
    const corr = Array.isArray(q.correct) ? q.correct : [];
    q.pairs = q.left.map((l, li) => ({ left: l, right: q.right[Number(corr[li] ?? li)] ?? '' }));
  } else if (q.type === 'cloze' && q.correct?.blanks) {
    q.text = restoreClozeTemplate(q.text, q.correct.blanks);
  } else if (q.type === 'labels' && Array.isArray(q.pins) && Array.isArray(q.labels)) {
    const corr = Array.isArray(q.correct) ? q.correct : [];
    q.pinItems = q.pins.map((p, pi) => ({ x: p.x, y: p.y, label: q.labels[Number(corr[pi] ?? pi)] ?? '' }));
  }
  return initQuestionDefaults(q);
}

// Единая функция автопроверки (используется и в демо-режиме, и зеркально в grade-submission)
export function evaluateQuestionAnswer(type, key, ans) {
  const t = type || 'single';
  const k = key || {};
  const a = ans || {};
  const toIntArr = (v) => Array.isArray(v) ? [...new Set(v.map(Number).filter(Number.isFinite))].sort((x, y) => x - y) : [];

  if (t === 'single' || t === 'multi') {
    const chosen = toIntArr(a.chosen);
    const corr = toIntArr(k.correct);
    return corr.length > 0 && chosen.length === corr.length && chosen.every((v, i) => v === corr[i]);
  }
  if (t === 'bool') {
    const chosen = Array.isArray(a.chosen) ? Number(a.chosen[0]) : NaN;
    const corr = Array.isArray(k.correct) ? Number(k.correct[0]) : NaN;
    return Number.isFinite(chosen) && Number.isFinite(corr) && chosen === corr;
  }
  if (t === 'numeric' || t === 'slider') {
    const val = parseRuNumber(a.value);
    const target = parseRuNumber(k.correct?.value);
    const tol = Math.max(0, parseRuNumber(k.correct?.tolerance) || 0);
    return Number.isFinite(val) && Number.isFinite(target) && Math.abs(val - target) <= tol + 1e-9;
  }
  if (t === 'short_text') {
    const got = normShortText(a.text);
    const acc = Array.isArray(k.correct?.accepted) ? k.correct.accepted.map(normShortText).filter(Boolean) : [];
    return Boolean(got) && acc.includes(got);
  }
  if (t === 'order') {
    const got = Array.isArray(a.order) ? a.order.map(Number) : [];
    const corr = Array.isArray(k.correct) ? k.correct.map(Number) : [];
    return corr.length > 0 && got.length === corr.length && got.every((v, i) => v === corr[i]);
  }
  if (t === 'match' || t === 'labels') {
    const field = t === 'match' ? a.pairs : a.chosen;
    const got = Array.isArray(field) ? field.map(Number) : [];
    const corr = Array.isArray(k.correct) ? k.correct.map(Number) : [];
    return corr.length > 0 && got.length === corr.length && got.every((v, i) => Number.isFinite(v) && v === corr[i]);
  }
  if (t === 'cloze') {
    const got = Array.isArray(a.blanks) ? a.blanks.map(normShortText) : [];
    const corrBlanks = Array.isArray(k.correct?.blanks) ? k.correct.blanks : [];
    return corrBlanks.length > 0 && got.length === corrBlanks.length && corrBlanks.every((alts, i) => {
      const okSet = (Array.isArray(alts) ? alts : [alts]).map(normShortText).filter(Boolean);
      return Boolean(got[i]) && okSet.includes(got[i]);
    });
  }
  if (t === 'hotspot') {
    const pt = a.point;
    const r = k.correct;
    if (!pt || !r) return false;
    const px = Number(pt.x), py = Number(pt.y);
    const rx = Number(r.x), ry = Number(r.y), rw = Number(r.w), rh = Number(r.h);
    return Number.isFinite(px) && Number.isFinite(py) && px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }
  return null;
}

// Универсальный рендер ответа курсанта для кабинета преподавателя (все 15 типов)
export function renderAnswerReviewHtml(a, q, i, subId) {
  const t = a.type || q.type || 'text';
  let statusBadge = '';
  let bodyHtml = '';

  const okBadge = (ok) => ok
    ? '<span class="badge ok" style="margin-left:8px;">✓ Верно</span>'
    : '<span class="badge danger" style="margin-left:8px;">✕ Неверно</span>';

  if ((t === 'single' || t === 'multi') && Array.isArray(a.chosen) && Array.isArray(q.options) && q.options.length) {
    const corrArr = Array.isArray(q.correct) ? q.correct.map(Number) : (q.correct !== undefined && q.correct !== null ? [Number(q.correct)] : []);
    const chosenSet = new Set(a.chosen.map(Number));
    const corrSet = new Set(corrArr);
    if (corrSet.size > 0) statusBadge = okBadge(chosenSet.size === corrSet.size && [...chosenSet].every(x => corrSet.has(x)));
    bodyHtml = '<div style="margin-top:6px; display:flex; flex-direction:column; gap:4px;">' + q.options.map((opt, oi) => {
      const isChosen = chosenSet.has(oi);
      const isCorr = corrSet.has(oi);
      const bg = isCorr ? 'var(--ok-soft)' : isChosen ? 'var(--danger-soft)' : 'transparent';
      const bd = isCorr ? 'var(--ok-bd)' : isChosen ? 'var(--danger-bd)' : 'var(--border)';
      const tag = isCorr ? (isChosen ? ' ✓ (выбрано верно)' : ' ✓ (правильный)') : isChosen ? ' ✕ (выбрано)' : '';
      return `<div style="padding:5px 8px; border-radius:6px; background:${bg}; border:1px solid ${bd}; font-size:12.5px;">${oi + 1}. ${escapeHtml(opt)}<span style="font-weight:600;">${tag}</span></div>`;
    }).join('') + '</div>';
  } else if (t === 'bool') {
    const hasKey = Array.isArray(q.correct) && (q.correct[0] === 0 || q.correct[0] === 1);
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('bool', q, a));
    const gotLbl = Array.isArray(a.chosen) && a.chosen.length ? (Number(a.chosen[0]) ? 'Верно' : 'Неверно') : '—';
    const expLbl = hasKey ? (Number(q.correct[0]) ? 'Верно' : 'Неверно') : '';
    bodyHtml = `<div style="margin-top:4px;">Ответ: <b>${gotLbl}</b>${expLbl ? ` <span style="color:var(--muted);">(эталон: ${expLbl})</span>` : ''}</div>`;
  } else if (t === 'numeric' || t === 'slider') {
    const hasKey = q.correct && q.correct.value !== undefined && q.correct.value !== '';
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer(t, q, a));
    const unit = q.unit ? ` ${escapeHtml(q.unit)}` : '';
    const tol = hasKey ? Number(q.correct.tolerance || 0) : 0;
    bodyHtml = `<div style="margin-top:4px;">Ответ: <b class="mono">${escapeHtml(a.value ?? '—')}${unit}</b>${hasKey ? ` <span style="color:var(--muted);">(эталон: <span class="mono">${escapeHtml(q.correct.value)}${tol ? ` ± ${tol}` : ''}${unit}</span>)</span>` : ''}</div>`;
  } else if (t === 'short_text') {
    const hasKey = Array.isArray(q.correct?.accepted) && q.correct.accepted.length > 0;
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('short_text', q, a));
    bodyHtml = `<div style="margin-top:4px;">Ответ: <b>${escapeHtml(a.text || '—')}</b>${hasKey ? ` <span style="color:var(--muted);">(эталон: ${escapeHtml(q.correct.accepted.join(' / '))})</span>` : ''}</div>`;
  } else if (t === 'order') {
    const hasKey = Array.isArray(q.correct) && q.correct.length > 0;
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('order', q, a));
    const opts = Array.isArray(q.options) ? q.options : [];
    const got = Array.isArray(a.order) ? a.order : [];
    bodyHtml = `<div style="margin-top:6px; display:flex; flex-direction:column; gap:3px;">` +
      got.map((oi, pos) => {
        const rightPos = hasKey && Number(q.correct[pos]) === Number(oi);
        return `<div style="padding:4px 8px; border-radius:6px; font-size:12.5px; border:1px solid ${hasKey ? (rightPos ? 'var(--ok-bd)' : 'var(--danger-bd)') : 'var(--border)'}; background:${hasKey ? (rightPos ? 'var(--ok-soft)' : 'var(--danger-soft)') : 'transparent'};"><b class="mono">${pos + 1}.</b> ${escapeHtml(opts[Number(oi)] ?? `#${oi}`)}</div>`;
      }).join('') + `</div>`;
  } else if (t === 'match') {
    const hasKey = Array.isArray(q.correct) && q.correct.length > 0;
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('match', q, a));
    const left = Array.isArray(q.left) ? q.left : [];
    const right = Array.isArray(q.right) ? q.right : [];
    const got = Array.isArray(a.pairs) ? a.pairs : [];
    bodyHtml = `<div style="margin-top:6px; display:flex; flex-direction:column; gap:3px;">` +
      left.map((l, li) => {
        const ok = hasKey && Number(got[li]) === Number(q.correct[li]);
        return `<div style="padding:4px 8px; border-radius:6px; font-size:12.5px; border:1px solid ${hasKey ? (ok ? 'var(--ok-bd)' : 'var(--danger-bd)') : 'var(--border)'}; background:${hasKey ? (ok ? 'var(--ok-soft)' : 'var(--danger-soft)') : 'transparent'};">${escapeHtml(l)} → <b>${escapeHtml(right[Number(got[li])] ?? '—')}</b>${hasKey && !ok ? ` <span style="color:var(--muted);">(верно: ${escapeHtml(right[Number(q.correct[li])] ?? '—')})</span>` : ''}</div>`;
      }).join('') + `</div>`;
  } else if (t === 'labels') {
    const hasKey = Array.isArray(q.correct) && q.correct.length > 0;
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('labels', q, a));
    const pins = Array.isArray(q.pins) ? q.pins : [];
    const labels = Array.isArray(q.labels) ? q.labels : [];
    const got = Array.isArray(a.chosen) ? a.chosen : [];
    bodyHtml = `<div style="margin-top:6px; display:flex; flex-direction:column; gap:3px;">` +
      pins.map((_, pi) => {
        const ok = hasKey && Number(got[pi]) === Number(q.correct[pi]);
        return `<div style="padding:4px 8px; border-radius:6px; font-size:12.5px; border:1px solid ${hasKey ? (ok ? 'var(--ok-bd)' : 'var(--danger-bd)') : 'var(--border)'}; background:${hasKey ? (ok ? 'var(--ok-soft)' : 'var(--danger-soft)') : 'transparent'};"><b class="mono">№${pi + 1}:</b> ${escapeHtml(labels[Number(got[pi])] ?? '—')}${hasKey && !ok ? ` <span style="color:var(--muted);">(верно: ${escapeHtml(labels[Number(q.correct[pi])] ?? '—')})</span>` : ''}</div>`;
      }).join('') + `</div>`;
  } else if (t === 'cloze') {
    const hasKey = Array.isArray(q.correct?.blanks) && q.correct.blanks.length > 0;
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('cloze', q, a));
    const got = Array.isArray(a.blanks) ? a.blanks : [];
    const blanks = hasKey ? q.correct.blanks : [];
    bodyHtml = `<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;">` +
      got.map((val, bi) => {
        const alts = Array.isArray(blanks[bi]) ? blanks[bi] : [];
        const ok = hasKey && Boolean(normShortText(val)) && alts.map(normShortText).includes(normShortText(val));
        return `<span class="badge ${hasKey ? (ok ? 'ok' : 'danger') : 'muted'}">#${bi + 1}: ${escapeHtml(val || '—')}${hasKey && !ok && alts.length ? ` (эталон: ${escapeHtml(alts[0])})` : ''}</span>`;
      }).join('') + `</div>`;
  } else if (t === 'hotspot') {
    const hasKey = q.correct && typeof q.correct.w === 'number';
    if (hasKey) statusBadge = okBadge(evaluateQuestionAnswer('hotspot', q, a));
    const pt = a.point;
    const r = q.correct;
    const imgUrl = q.media_url && isSafeUrl(q.media_url, true) ? escapeHtml(q.media_url) : '';
    if (imgUrl) {
      bodyHtml = `<div class="img-stage" style="margin-top:6px; max-width:460px;">
        <img src="${imgUrl}" alt="Схема">
        ${hasKey ? `<div class="hotspot-box" style="left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%;"></div>` : ''}
        ${pt ? `<div class="hotspot-dot" style="left:${pt.x * 100}%;top:${pt.y * 100}%;"></div>` : ''}
      </div>`;
    } else {
      bodyHtml = `<div style="margin-top:4px; color:var(--muted);">Точка: ${pt ? `${Math.round(pt.x * 100)}%, ${Math.round(pt.y * 100)}%` : 'не отмечена'}</div>`;
    }
  } else {
    if (a.text) bodyHtml += `<div style="margin-top:4px;">Ответ: ${escapeHtml(a.text)}</div>`;
    if (a.audio && isSafeUrl(a.audio, true)) {
      bodyHtml += `<div style="margin-top:6px;"><audio controls preload="metadata" src="${escapeHtml(a.audio)}" style="width:100%; max-width:420px;"></audio></div>`;
    }
    if (a.file_url && isSafeUrl(a.file_url, true)) {
      bodyHtml += `<div style="margin-top:6px;"><a class="file-chip" href="${escapeHtml(a.file_url)}" target="_blank" rel="noopener noreferrer" download="${escapeHtml(a.file_name || 'file')}">📎 ${escapeHtml(a.file_name || 'Скачать файл')}</a></div>`;
    }
    if (a.photo) {
      bodyHtml += `<div style="margin-top:6px; display:flex; flex-direction:column; gap:6px; align-items:flex-start;">
        <img class="thumb-img" tabindex="0" loading="lazy" src="${escapeHtml(a.photo)}" alt="Фото ответа">
        <button type="button" class="btn-flat annotate-photo-btn" data-sub="${escapeHtml(subId)}" data-idx="${i}" data-url="${escapeHtml(a.photo)}" style="padding:4px 10px; font-size:12px;">✏️ Красная ручка / Поворот</button>
      </div>`;
    }
  }

  const expectedHtml = (a.text && q.expected && t === 'text')
    ? `<div style="margin-top:4px; font-size:12px; color:var(--ok);">Эталонный ответ: <b>${escapeHtml(q.expected)}</b></div>`
    : '';

  return `
    <div style="padding:9px 11px; background:var(--subtle); border:1px solid var(--border); border-radius:8px; font-size:13px;">
      ${a.question ? `<div><b>${i + 1}. ${escapeHtml(a.question)}</b>${statusBadge}</div>` : ''}
      ${bodyHtml}
      ${expectedHtml}
    </div>`;
}
